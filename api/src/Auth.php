<?php

declare(strict_types=1);

namespace App;

final class Auth
{
    public const SESSION_NAME = 'tm_sid';
    public const MAX_LOGIN_ATTEMPTS = 5;
    public const LOCKOUT_MINUTES = 15;
    private const DUMMY_PASSWORD_HASH = '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi';

    private const NO_STORE = ['Cache-Control' => 'no-store'];

    private static function cookiePath(): string
    {
        $base = Config::basePath();
        return $base === '' ? '/' : $base . '/';
    }

    public static function startSession(): void
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            return;
        }
        ini_set('session.use_strict_mode', '1');
        ini_set('session.use_only_cookies', '1');
        ini_set('session.cookie_httponly', '1');
        session_name(self::SESSION_NAME);
        session_set_cookie_params([
            'lifetime' => 0,
            'path' => self::cookiePath(),
            'domain' => '',
            'secure' => Request::isHttps(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        session_start();
    }

    public static function destroySession(): void
    {
        if (session_status() !== PHP_SESSION_ACTIVE && isset($_COOKIE[self::SESSION_NAME])) {
            self::startSession();
        }
        $_SESSION = [];
        setcookie(self::SESSION_NAME, '', [
            'expires' => time() - 3600,
            'path' => self::cookiePath(),
            'domain' => '',
            'secure' => Request::isHttps(),
            'httponly' => true,
            'samesite' => 'Lax',
        ]);
        if (session_status() === PHP_SESSION_ACTIVE) {
            session_destroy();
        }
    }

    public static function ipHash(string $ip): string
    {
        return hash_hmac('sha256', $ip, Config::hmacSecret());
    }

    private static function limitFor(\PDO $pdo, string $column, string $value): ?int
    {
        $column = $column === 'ip_hash' ? 'ip_hash' : 'username';
        $windowSeconds = self::LOCKOUT_MINUTES * 60;
        $lookbackMinutes = self::LOCKOUT_MINUTES * 2;
        $stmt = $pdo->prepare(
            "SELECT UNIX_TIMESTAMP(attempted_at) AS ts, UNIX_TIMESTAMP(NOW()) AS now_ts
             FROM login_attempts
             WHERE {$column} = :v AND attempted_at >= DATE_SUB(NOW(), INTERVAL {$lookbackMinutes} MINUTE)
             ORDER BY attempted_at DESC, id DESC LIMIT " . self::MAX_LOGIN_ATTEMPTS
        );
        $stmt->execute([':v' => $value]);
        $rows = $stmt->fetchAll();
        if (count($rows) < self::MAX_LOGIN_ATTEMPTS) {
            return null;
        }
        $latestTs = (int) $rows[0]['ts'];
        $oldestOfFiveTs = (int) $rows[self::MAX_LOGIN_ATTEMPTS - 1]['ts'];
        $nowTs = (int) $rows[0]['now_ts'];

        if (($latestTs - $oldestOfFiveTs) > $windowSeconds) {
            return null;
        }

        $remaining = ($latestTs + $windowSeconds) - $nowTs;
        if ($remaining <= 0) {
            return null;
        }

        return min($windowSeconds, $remaining);
    }

    public static function checkRateLimit(\PDO $pdo, string $normalizedUser, string $ipHash): ?int
    {
        $a = self::limitFor($pdo, 'username', $normalizedUser);
        $b = self::limitFor($pdo, 'ip_hash', $ipHash);
        if ($a === null && $b === null) {
            return null;
        }
        return max($a ?? 0, $b ?? 0);
    }

    /**
     * @return array{user: array<string, mixed>, csrf_token: string}
     */
    public static function login(\PDO $pdo, string $username, string $password): array
    {
        $username = trim($username);
        if ($username === '' || $password === '') {
            Response::json(['error' => 'กรุณากรอกชื่อผู้ใช้และรหัสผ่าน'], 400, self::NO_STORE);
        }
        $normalized = mb_substr(mb_strtolower($username, 'UTF-8'), 0, 100, 'UTF-8');
        $ipHash = self::ipHash(Request::clientIp());

        $retry = self::checkRateLimit($pdo, $normalized, $ipHash);
        if ($retry !== null) {
            Response::json(
                ['error' => 'ลองเข้าสู่ระบบผิดเกินกำหนด กรุณารอ 15 นาทีแล้วลองใหม่อีกครั้ง'],
                429,
                ['Retry-After' => (string) $retry, 'Cache-Control' => 'no-store']
            );
        }

        $stmt = $pdo->prepare(
            'SELECT id, username, full_name, password_hash, role, is_active
             FROM admins WHERE username = :username LIMIT 1'
        );
        $stmt->execute([':username' => $username]);
        $admin = $stmt->fetch();

        $hash = $admin !== false ? (string) $admin['password_hash'] : self::DUMMY_PASSWORD_HASH;
        $ok = password_verify($password, $hash) && $admin !== false && (int) $admin['is_active'] === 1;

        if (!$ok) {
            $ins = $pdo->prepare(
                'INSERT INTO login_attempts (username, ip_hash, attempted_at) VALUES (:u, :ip, NOW())'
            );
            $ins->execute([':u' => $normalized, ':ip' => $ipHash]);
            Response::json(['error' => 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง'], 401, self::NO_STORE);
        }

        $upd = $pdo->prepare('UPDATE admins SET last_login_at = NOW() WHERE id = :id');
        $upd->execute([':id' => (int) $admin['id']]);
        $del = $pdo->prepare('DELETE FROM login_attempts WHERE username = :u AND ip_hash = :ip');
        $del->execute([':u' => $normalized, ':ip' => $ipHash]);

        self::startSession();
        session_regenerate_id(true);
        $_SESSION['admin_id'] = (int) $admin['id'];
        $_SESSION['csrf_token'] = bin2hex(random_bytes(32));

        return [
            'user' => self::userArray($admin),
            'csrf_token' => $_SESSION['csrf_token'],
        ];
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private static function userArray(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'username' => (string) $row['username'],
            'full_name' => (string) $row['full_name'],
            'role' => (string) $row['role'],
        ];
    }

    /**
     * @return array<string, mixed>|null
     */
    public static function currentAdmin(\PDO $pdo): ?array
    {
        if (session_status() !== PHP_SESSION_ACTIVE && !isset($_COOKIE[self::SESSION_NAME])) {
            return null;
        }
        self::startSession();
        if (!isset($_SESSION['admin_id']) || !is_int($_SESSION['admin_id'])) {
            return null;
        }
        $stmt = $pdo->prepare(
            'SELECT id, username, full_name, role, is_active FROM admins WHERE id = :id LIMIT 1'
        );
        $stmt->execute([':id' => $_SESSION['admin_id']]);
        $admin = $stmt->fetch();
        if ($admin === false || (int) $admin['is_active'] !== 1) {
            self::destroySession();
            return null;
        }
        if (!isset($_SESSION['csrf_token']) || !is_string($_SESSION['csrf_token']) || strlen($_SESSION['csrf_token']) !== 64) {
            $_SESSION['csrf_token'] = bin2hex(random_bytes(32));
        }
        return self::userArray($admin);
    }

    /**
     * @param array<int, string> $allowedRoles
     * @return array<string, mixed>
     */
    public static function requireAdmin(\PDO $pdo, array $allowedRoles = ['admin', 'super_admin']): array
    {
        $admin = self::currentAdmin($pdo);
        if ($admin === null) {
            Response::json(['error' => 'กรุณาเข้าสู่ระบบ'], 401, self::NO_STORE);
        }
        if (!in_array($admin['role'], $allowedRoles, true)) {
            Response::json(['error' => 'ไม่มีสิทธิ์เข้าถึงส่วนนี้'], 403, self::NO_STORE);
        }
        return $admin;
    }

    public static function csrfToken(): string
    {
        return (string) ($_SESSION['csrf_token'] ?? '');
    }

    public static function requireCsrf(): void
    {
        $sent = Request::header('X-CSRF-Token');
        $expected = self::csrfToken();
        if ($sent === null || $expected === '' || !hash_equals($expected, $sent)) {
            Response::json(['error' => 'โทเคนความปลอดภัยไม่ถูกต้อง กรุณารีเฟรชหน้าแล้วลองใหม่'], 403, self::NO_STORE);
        }
    }

    public static function logout(): void
    {
        self::destroySession();
    }
}
