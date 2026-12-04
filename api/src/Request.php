<?php

declare(strict_types=1);

namespace App;

final class Request
{
    /**
     * @return array<string, mixed>
     */
    public static function jsonBody(int $maxBytes = 65536): array
    {
        $raw = (string) file_get_contents('php://input', false, null, 0, $maxBytes + 1);
        if (strlen($raw) > $maxBytes) {
            Response::json(['error' => 'ข้อมูลที่ส่งมาใหญ่เกินไป'], 413);
        }
        try {
            $decoded = json_decode($raw, true, 16, JSON_THROW_ON_ERROR);
        } catch (\JsonException) {
            Response::json(['error' => 'รูปแบบข้อมูลไม่ถูกต้อง'], 400);
        }
        if (!is_array($decoded)) {
            Response::json(['error' => 'รูปแบบข้อมูลไม่ถูกต้อง'], 400);
        }
        return $decoded;
    }

    public static function header(string $name): ?string
    {
        $key = 'HTTP_' . strtoupper(str_replace('-', '_', $name));
        if (isset($_SERVER[$key]) && is_string($_SERVER[$key])) {
            return $_SERVER[$key];
        }
        if (function_exists('getallheaders')) {
            foreach (getallheaders() as $k => $v) {
                if (strcasecmp((string) $k, $name) === 0) {
                    return (string) $v;
                }
            }
        }
        return null;
    }

    public static function clientIp(): string
    {
        return (string) ($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0');
    }

    public static function isHttps(): bool
    {
        $https = $_SERVER['HTTPS'] ?? '';
        if (is_string($https) && $https !== '' && strtolower($https) !== 'off') {
            return true;
        }
        return (string) ($_SERVER['SERVER_PORT'] ?? '') === '443';
    }
}
