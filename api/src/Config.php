<?php

declare(strict_types=1);

namespace App;

final class Config
{
    /** @var array<string, mixed>|null */
    private static ?array $cached = null;

    private static ?string $loadedPath = null;

    private static function env(string $name): ?string
    {
        $candidates = [
            getenv($name),
            $_ENV[$name] ?? null,
            $_SERVER[$name] ?? null,
            $_SERVER['REDIRECT_' . $name] ?? null,
        ];
        foreach ($candidates as $val) {
            if (is_string($val)) {
                $trimmed = trim($val);
                if ($trimmed !== '') {
                    return $trimmed;
                }
            }
        }
        return null;
    }

    /**
     * @return array<string, mixed>
     */
    public static function load(): array
    {
        if (self::$cached !== null) {
            return self::$cached;
        }

        $path = null;
        $env = self::env('TEACHING_MEDIA_CONFIG');
        if ($env !== null) {
            if (!is_file($env)) {
                throw new \RuntimeException('Configured config file not found.');
            }
            $path = $env;
        } else {
            foreach ([dirname(__DIR__, 2) . '/config.php', dirname(__DIR__, 3) . '/config.php'] as $candidate) {
                if (is_file($candidate)) {
                    $path = $candidate;
                    break;
                }
            }
        }

        if ($path === null) {
            throw new \RuntimeException('config.php not found.');
        }

        $config = require $path;
        if (!is_array($config) || !isset($config['db']) || !is_array($config['db'])) {
            throw new \RuntimeException('Invalid config structure.');
        }
        foreach (['host', 'name', 'user'] as $key) {
            if (!isset($config['db'][$key]) || !is_string($config['db'][$key])) {
                throw new \RuntimeException('Invalid config structure.');
            }
        }
        if (!array_key_exists('pass', $config['db']) || !is_string($config['db']['pass'])) {
            throw new \RuntimeException('Invalid config structure.');
        }

        $secret = $config['security']['hmac_secret'] ?? null;
        if (!is_string($secret) || $secret === '') {
            throw new \RuntimeException('Invalid config structure.');
        }
        $env = is_array($config['app'] ?? null) ? ($config['app']['env'] ?? 'production') : 'production';
        if ($env === 'production' && (strlen($secret) < 32 || $secret === 'change-this-to-a-random-64-char-hex-secret')) {
            throw new \RuntimeException('Insecure hmac_secret in production.');
        }

        self::$cached = $config;
        self::$loadedPath = $path;
        return $config;
    }

    public static function hmacSecret(): string
    {
        return (string) self::load()['security']['hmac_secret'];
    }

    /**
     * @return array<int, string>
     */
    public static function allowedWebappHosts(): array
    {
        $security = self::load()['security'] ?? [];
        $hosts = is_array($security) ? ($security['allowed_webapp_hosts'] ?? null) : null;
        if (!is_array($hosts) || $hosts === []) {
            return ['*.github.io', 'sites.google.com'];
        }
        $normalized = [];
        foreach ($hosts as $host) {
            if (is_string($host)) {
                $trimmed = strtolower(trim($host));
                if ($trimmed !== '') {
                    $normalized[] = $trimmed;
                }
            }
        }
        return $normalized !== [] ? $normalized : ['*.github.io', 'sites.google.com'];
    }

    public static function consentVersion(): string
    {
        $config = self::load();
        $security = $config['security'] ?? null;
        $app = $config['app'] ?? null;

        $raw = null;
        if (is_array($security) && isset($security['consent_version'])) {
            $raw = $security['consent_version'];
        } elseif (is_array($app) && isset($app['consent_version'])) {
            $raw = $app['consent_version'];
        }

        if (is_string($raw)) {
            $trimmed = trim($raw);
            if ($trimmed !== '' && mb_strlen($trimmed, 'UTF-8') <= 20) {
                return $trimmed;
            }
        }
        return '1.0';
    }

    public static function storageDir(): string
    {
        $config = self::load();
        $dir = null;
        $env = self::env('TEACHING_MEDIA_STORAGE');
        if ($env !== null) {
            $dir = $env;
        } else {
            $upload = $config['upload'] ?? null;
            if (is_array($upload) && isset($upload['storage_dir']) && is_string($upload['storage_dir']) && $upload['storage_dir'] !== '') {
                $dir = $upload['storage_dir'];
            }
        }
        if ($dir === null) {
            $base = self::$loadedPath ?? (dirname(__DIR__, 2) . '/config.php');
            $dir = dirname($base) . '/storage';
        }
        $dir = rtrim($dir, "/\\");

        if (self::isProduction()) {
            $docRoot = $_SERVER['DOCUMENT_ROOT'] ?? '';
            $docReal = is_string($docRoot) && $docRoot !== '' ? realpath($docRoot) : false;
            if ($docReal !== false) {
                $probe = $dir;
                while ($probe !== '' && !file_exists($probe) && dirname($probe) !== $probe) {
                    $probe = dirname($probe);
                }
                $probeReal = realpath($probe);
                if ($probeReal !== false) {
                    $a = rtrim(str_replace('\\', '/', strtolower($probeReal)), '/');
                    $b = rtrim(str_replace('\\', '/', strtolower($docReal)), '/');
                    if ($a === $b || str_starts_with($a . '/', $b . '/')) {
                        throw new \RuntimeException('Storage directory must be outside web root in production.');
                    }
                }
            }
        }
        return $dir;
    }

    public static function maxImageBytes(): int
    {
        return self::uploadLimit('max_image_bytes', 5 * 1024 * 1024);
    }

    public static function maxFileBytes(): int
    {
        return self::uploadLimit('max_file_bytes', 25 * 1024 * 1024);
    }

    private static function uploadLimit(string $key, int $default): int
    {
        $upload = self::load()['upload'] ?? null;
        $val = is_array($upload) ? ($upload[$key] ?? null) : null;
        return is_int($val) && $val > 0 ? $val : $default;
    }

    public static function isProduction(): bool
    {
        $app = self::load()['app'] ?? [];
        return (is_array($app) ? ($app['env'] ?? 'production') : 'production') === 'production';
    }

    public static function basePath(): string
    {
        $envBase = self::env('APP_BASE_PATH');
        if ($envBase !== null) {
            $trimmed = trim($envBase, '/ ');
            return $trimmed === '' ? '' : '/' . $trimmed;
        }
        try {
            $app = self::load()['app'] ?? [];
            $cfgBase = is_array($app) ? (string) ($app['base_path'] ?? '') : '';
        } catch (\Throwable) {
            $cfgBase = '';
        }
        $trimmed = trim($cfgBase, '/ ');
        return $trimmed === '' ? '' : '/' . $trimmed;
    }
}
