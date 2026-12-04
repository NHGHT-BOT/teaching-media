<?php

declare(strict_types=1);

namespace App;

final class AdminUsers
{
    private const NO_STORE = ['Cache-Control' => 'no-store'];
    private const ALLOWED_ROLES = ['admin', 'super_admin'];
    private const MIN_PASSWORD_LENGTH = 10;
    private const MAX_PASSWORD_LENGTH = 200;

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function listUsers(\PDO $pdo): array
    {
        $stmt = $pdo->prepare(
            'SELECT id, username, full_name, role, is_active, last_login_at, created_at
             FROM admins
             ORDER BY id ASC'
        );
        $stmt->execute();

        return array_map([self::class, 'formatUser'], $stmt->fetchAll());
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public static function createUser(\PDO $pdo, array $body): array
    {
        $username = $body['username'] ?? null;
        $username = is_string($username) ? trim($username) : '';
        if (preg_match('/^[a-zA-Z0-9._-]{3,100}$/', $username) !== 1) {
            Response::json(
                ['error' => 'ชื่อผู้ใช้ต้องยาว 3–100 ตัวอักษร และใช้ได้เฉพาะ a-z, A-Z, 0-9, . _ -'],
                400,
                self::NO_STORE
            );
        }
        $fullName = self::validateFullName($body['full_name'] ?? null);
        $passwordHash = self::validatePasswordHash($body['password'] ?? null);
        $role = array_key_exists('role', $body) ? self::validateRole($body['role']) : 'admin';
        $isActive = array_key_exists('is_active', $body) ? self::validateBool($body['is_active']) : true;

        $check = $pdo->prepare('SELECT id FROM admins WHERE username = :username LIMIT 1');
        $check->execute([':username' => $username]);
        if ($check->fetch() !== false) {
            Response::json(['error' => 'มีชื่อผู้ใช้นี้อยู่ในระบบแล้ว'], 409, self::NO_STORE);
        }

        try {
            $stmt = $pdo->prepare(
                'INSERT INTO admins (username, full_name, password_hash, role, is_active)
                 VALUES (:username, :full_name, :password_hash, :role, :is_active)'
            );
            $stmt->execute([
                ':username' => $username,
                ':full_name' => $fullName,
                ':password_hash' => $passwordHash,
                ':role' => $role,
                ':is_active' => $isActive ? 1 : 0,
            ]);
        } catch (\PDOException $e) {
            if ($e->getCode() === '23000') {
                Response::json(['error' => 'มีชื่อผู้ใช้นี้อยู่ในระบบแล้ว'], 409, self::NO_STORE);
            }
            throw $e;
        }

        $item = self::findUser($pdo, (int) $pdo->lastInsertId());
        if ($item === null) {
            throw new \RuntimeException('Failed to reload created admin user.');
        }
        return $item;
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public static function updateUser(\PDO $pdo, int $id, array $body): array
    {
        if (array_key_exists('username', $body) && !is_string($body['username'])) {
            Response::json(['error' => 'ไม่สามารถเปลี่ยนชื่อผู้ใช้ได้'], 400, self::NO_STORE);
        }

        $sets = [];
        $params = [':id' => $id];
        $newRole = null;
        $newActive = null;

        if (array_key_exists('full_name', $body)) {
            $sets[] = 'full_name = :full_name';
            $params[':full_name'] = self::validateFullName($body['full_name']);
        }
        if (array_key_exists('role', $body)) {
            $newRole = self::validateRole($body['role']);
            $sets[] = 'role = :role';
            $params[':role'] = $newRole;
        }
        if (array_key_exists('is_active', $body)) {
            $newActive = self::validateBool($body['is_active']);
            $sets[] = 'is_active = :is_active';
            $params[':is_active'] = $newActive ? 1 : 0;
        }
        if (array_key_exists('password', $body)) {
            $sets[] = 'password_hash = :password_hash';
            $params[':password_hash'] = self::validatePasswordHash($body['password']);
        }

        if ($sets === []) {
            Response::json(['error' => 'ไม่มีข้อมูลที่ต้องการแก้ไข'], 400, self::NO_STORE);
        }

        $ownTx = !$pdo->inTransaction();
        if ($ownTx) {
            $pdo->beginTransaction();
        }
        try {
            $stmt = $pdo->prepare(
                'SELECT id, username, full_name, role, is_active, last_login_at, created_at
                 FROM admins WHERE id = :id LIMIT 1 FOR UPDATE'
            );
            $stmt->execute([':id' => $id]);
            $existing = $stmt->fetch();
            if ($existing === false) {
                if ($ownTx && $pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                Response::json(['error' => 'ไม่พบผู้ดูแลที่ต้องการแก้ไข'], 404, self::NO_STORE);
            }

            if (
                array_key_exists('username', $body)
                && trim((string) $body['username']) !== (string) $existing['username']
            ) {
                if ($ownTx && $pdo->inTransaction()) {
                    $pdo->rollBack();
                }
                Response::json(['error' => 'ไม่สามารถเปลี่ยนชื่อผู้ใช้ได้'], 400, self::NO_STORE);
            }

            $wasActiveSuper = ((string) $existing['role'] === 'super_admin') && ((int) $existing['is_active'] === 1);
            $effectiveRole = $newRole ?? (string) $existing['role'];
            $effectiveActive = $newActive ?? ((int) $existing['is_active'] === 1);
            $willBeActiveSuper = ($effectiveRole === 'super_admin') && $effectiveActive;

            if ($wasActiveSuper && !$willBeActiveSuper) {
                $check = $pdo->prepare(
                    'SELECT id FROM admins WHERE role = :role AND is_active = :active AND id <> :id FOR UPDATE'
                );
                $check->execute([
                    ':role' => 'super_admin',
                    ':active' => 1,
                    ':id' => $id,
                ]);
                if ($check->fetch() === false) {
                    if ($ownTx && $pdo->inTransaction()) {
                        $pdo->rollBack();
                    }
                    Response::json(
                        ['error' => 'ต้องเหลือผู้ดูแลสูงสุด (super_admin) ที่เปิดใช้งานอย่างน้อย 1 คนเสมอ'],
                        409,
                        self::NO_STORE
                    );
                }
            }

            $upd = $pdo->prepare('UPDATE admins SET ' . implode(', ', $sets) . ' WHERE id = :id');
            $upd->execute($params);

            $updated = self::findUser($pdo, $id);
            if ($updated === null) {
                throw new \RuntimeException('Failed to reload updated admin user.');
            }
            if ($ownTx) {
                $pdo->commit();
            }
            return $updated;
        } catch (\Throwable $e) {
            if ($ownTx && $pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }
    }

    /**
     * @return array<string, mixed>|null
     */
    private static function findUser(\PDO $pdo, int $id): ?array
    {
        $stmt = $pdo->prepare(
            'SELECT id, username, full_name, role, is_active, last_login_at, created_at
             FROM admins WHERE id = :id LIMIT 1'
        );
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch();

        return $row !== false ? self::formatUser($row) : null;
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private static function formatUser(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'username' => (string) $row['username'],
            'full_name' => (string) $row['full_name'],
            'role' => (string) $row['role'],
            'is_active' => (int) $row['is_active'] === 1,
            'last_login_at' => $row['last_login_at'] !== null ? (string) $row['last_login_at'] : null,
            'created_at' => (string) $row['created_at'],
        ];
    }

    private static function validateFullName(mixed $value): string
    {
        $message = 'กรุณากรอกชื่อ-นามสกุล (1–150 ตัวอักษร)';
        if (!is_string($value)) {
            Response::json(['error' => $message], 400, self::NO_STORE);
        }
        $trimmed = trim($value);
        $len = mb_strlen($trimmed, 'UTF-8');
        if ($len < 1 || $len > 150) {
            Response::json(['error' => $message], 400, self::NO_STORE);
        }
        return $trimmed;
    }

    private static function validatePasswordHash(mixed $value): string
    {
        if (!is_string($value) || trim($value) === '' || mb_strlen($value, 'UTF-8') < self::MIN_PASSWORD_LENGTH) {
            Response::json(['error' => 'รหัสผ่านต้องยาวอย่างน้อย 10 ตัวอักษร'], 400, self::NO_STORE);
        }
        if (mb_strlen($value, 'UTF-8') > self::MAX_PASSWORD_LENGTH) {
            Response::json(['error' => 'รหัสผ่านต้องยาวไม่เกิน 200 ตัวอักษร'], 400, self::NO_STORE);
        }
        return password_hash($value, PASSWORD_DEFAULT);
    }

    private static function validateRole(mixed $value): string
    {
        if (!is_string($value) || !in_array($value, self::ALLOWED_ROLES, true)) {
            Response::json(['error' => 'บทบาทผู้ดูแลไม่ถูกต้อง'], 400, self::NO_STORE);
        }
        return $value;
    }

    private static function validateBool(mixed $value): bool
    {
        if (!is_bool($value)) {
            Response::json(['error' => 'สถานะต้องเป็น true หรือ false'], 400, self::NO_STORE);
        }
        return $value;
    }
}
