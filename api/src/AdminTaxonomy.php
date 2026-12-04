<?php

declare(strict_types=1);

namespace App;

final class AdminTaxonomy
{
    private const NO_STORE = ['Cache-Control' => 'no-store'];
    private const MIN_SORT = -99999;
    private const MAX_SORT = 99999;

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function publicGrades(\PDO $pdo): array
    {
        $stmt = $pdo->prepare(
            'SELECT id, name, short_name, stage, sort_order
             FROM grade_levels
             WHERE is_active = :active
             ORDER BY sort_order ASC, id ASC'
        );
        $stmt->execute([':active' => 1]);
        $rows = $stmt->fetchAll();

        return array_map(static fn (array $row): array => [
            'id' => (int) $row['id'],
            'name' => (string) $row['name'],
            'short_name' => (string) $row['short_name'],
            'stage' => (string) $row['stage'],
            'sort_order' => (int) $row['sort_order'],
        ], $rows);
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function listSubjects(\PDO $pdo): array
    {
        $stmt = $pdo->prepare(
            'SELECT s.id, s.name, s.description, s.sort_order, s.is_active, COUNT(m.id) AS media_count
             FROM subjects s
             LEFT JOIN media m ON m.subject_id = s.id
             GROUP BY s.id, s.name, s.description, s.sort_order, s.is_active
             ORDER BY s.sort_order ASC, s.id ASC'
        );
        $stmt->execute();

        return array_map([self::class, 'formatSubject'], $stmt->fetchAll());
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public static function createSubject(\PDO $pdo, array $body): array
    {
        $name = self::validateRequiredText($body['name'] ?? null, 150, 'กรุณากรอกชื่อกลุ่มสาระ (1–150 ตัวอักษร)');
        $description = self::validateOptionalDescription($body['description'] ?? null);
        $sortOrder = self::resolveSortOrder($pdo, 'subjects', $body, false);
        $isActive = self::validateBool($body['is_active'] ?? true, 'สถานะต้องเป็น true หรือ false');

        self::assertUnique($pdo, 'subjects', 'name', $name, null, 'มีชื่อกลุ่มสาระนี้อยู่ในระบบแล้ว');

        try {
            $stmt = $pdo->prepare(
                'INSERT INTO subjects (name, description, sort_order, is_active)
                 VALUES (:name, :description, :sort_order, :is_active)'
            );
            $stmt->execute([
                ':name' => $name,
                ':description' => $description,
                ':sort_order' => $sortOrder,
                ':is_active' => $isActive ? 1 : 0,
            ]);
        } catch (\PDOException $e) {
            if ($e->getCode() === '23000') {
                Response::json(['error' => 'มีชื่อกลุ่มสาระนี้อยู่ในระบบแล้ว'], 409, self::NO_STORE);
            }
            throw $e;
        }

        $id = (int) $pdo->lastInsertId();
        $item = self::findSubject($pdo, $id);
        if ($item === null) {
            throw new \RuntimeException('Failed to reload created subject.');
        }
        return $item;
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public static function updateSubject(\PDO $pdo, int $id, array $body): array
    {
        if (self::findSubject($pdo, $id) === null) {
            Response::json(['error' => 'ไม่พบกลุ่มสาระที่ต้องการแก้ไข'], 404, self::NO_STORE);
        }

        $sets = [];
        $params = [':id' => $id];

        if (array_key_exists('name', $body)) {
            $name = self::validateRequiredText($body['name'], 150, 'กรุณากรอกชื่อกลุ่มสาระ (1–150 ตัวอักษร)');
            self::assertUnique($pdo, 'subjects', 'name', $name, $id, 'มีชื่อกลุ่มสาระนี้อยู่ในระบบแล้ว');
            $sets[] = 'name = :name';
            $params[':name'] = $name;
        }
        if (array_key_exists('description', $body)) {
            $sets[] = 'description = :description';
            $params[':description'] = self::validateOptionalDescription($body['description']);
        }
        if (array_key_exists('sort_order', $body)) {
            $sets[] = 'sort_order = :sort_order';
            $params[':sort_order'] = self::resolveSortOrder($pdo, 'subjects', $body, true);
        }
        if (array_key_exists('is_active', $body)) {
            $sets[] = 'is_active = :is_active';
            $params[':is_active'] = self::validateBool($body['is_active'], 'สถานะต้องเป็น true หรือ false') ? 1 : 0;
        }

        if ($sets === []) {
            Response::json(['error' => 'ไม่มีข้อมูลที่ต้องการแก้ไข'], 400, self::NO_STORE);
        }

        try {
            $stmt = $pdo->prepare('UPDATE subjects SET ' . implode(', ', $sets) . ' WHERE id = :id');
            $stmt->execute($params);
        } catch (\PDOException $e) {
            if ($e->getCode() === '23000') {
                Response::json(['error' => 'มีชื่อกลุ่มสาระนี้อยู่ในระบบแล้ว'], 409, self::NO_STORE);
            }
            throw $e;
        }

        $updated = self::findSubject($pdo, $id);
        if ($updated === null) {
            throw new \RuntimeException('Failed to reload updated subject.');
        }
        return $updated;
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function listGrades(\PDO $pdo): array
    {
        $stmt = $pdo->prepare(
            'SELECT g.id, g.name, g.short_name, g.stage, g.sort_order, g.is_active, COUNT(mg.media_id) AS media_count
             FROM grade_levels g
             LEFT JOIN media_grades mg ON mg.grade_level_id = g.id
             GROUP BY g.id, g.name, g.short_name, g.stage, g.sort_order, g.is_active
             ORDER BY g.sort_order ASC, g.id ASC'
        );
        $stmt->execute();

        return array_map([self::class, 'formatGrade'], $stmt->fetchAll());
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public static function createGrade(\PDO $pdo, array $body): array
    {
        $name = self::validateRequiredText($body['name'] ?? null, 100, 'กรุณากรอกชื่อระดับชั้น (1–100 ตัวอักษร)');
        $shortName = self::validateRequiredText($body['short_name'] ?? null, 20, 'กรุณากรอกชื่อย่อระดับชั้น (1–20 ตัวอักษร)');
        $stage = self::validateStage($body['stage'] ?? 'primary');
        $sortOrder = self::resolveSortOrder($pdo, 'grade_levels', $body, false);
        $isActive = self::validateBool($body['is_active'] ?? true, 'สถานะต้องเป็น true หรือ false');

        self::assertUnique($pdo, 'grade_levels', 'name', $name, null, 'มีชื่อระดับชั้นนี้อยู่ในระบบแล้ว');
        self::assertUnique($pdo, 'grade_levels', 'short_name', $shortName, null, 'มีชื่อย่อระดับชั้นนี้อยู่ในระบบแล้ว');

        try {
            $stmt = $pdo->prepare(
                'INSERT INTO grade_levels (name, short_name, stage, sort_order, is_active)
                 VALUES (:name, :short_name, :stage, :sort_order, :is_active)'
            );
            $stmt->execute([
                ':name' => $name,
                ':short_name' => $shortName,
                ':stage' => $stage,
                ':sort_order' => $sortOrder,
                ':is_active' => $isActive ? 1 : 0,
            ]);
        } catch (\PDOException $e) {
            if ($e->getCode() === '23000') {
                Response::json(['error' => 'มีชื่อหรือชื่อย่อระดับชั้นนี้อยู่ในระบบแล้ว'], 409, self::NO_STORE);
            }
            throw $e;
        }

        $id = (int) $pdo->lastInsertId();
        $item = self::findGrade($pdo, $id);
        if ($item === null) {
            throw new \RuntimeException('Failed to reload created grade.');
        }
        return $item;
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public static function updateGrade(\PDO $pdo, int $id, array $body): array
    {
        if (self::findGrade($pdo, $id) === null) {
            Response::json(['error' => 'ไม่พบระดับชั้นที่ต้องการแก้ไข'], 404, self::NO_STORE);
        }

        $sets = [];
        $params = [':id' => $id];

        if (array_key_exists('name', $body)) {
            $name = self::validateRequiredText($body['name'], 100, 'กรุณากรอกชื่อระดับชั้น (1–100 ตัวอักษร)');
            self::assertUnique($pdo, 'grade_levels', 'name', $name, $id, 'มีชื่อระดับชั้นนี้อยู่ในระบบแล้ว');
            $sets[] = 'name = :name';
            $params[':name'] = $name;
        }
        if (array_key_exists('short_name', $body)) {
            $shortName = self::validateRequiredText($body['short_name'], 20, 'กรุณากรอกชื่อย่อระดับชั้น (1–20 ตัวอักษร)');
            self::assertUnique($pdo, 'grade_levels', 'short_name', $shortName, $id, 'มีชื่อย่อระดับชั้นนี้อยู่ในระบบแล้ว');
            $sets[] = 'short_name = :short_name';
            $params[':short_name'] = $shortName;
        }
        if (array_key_exists('stage', $body)) {
            $sets[] = 'stage = :stage';
            $params[':stage'] = self::validateStage($body['stage']);
        }
        if (array_key_exists('sort_order', $body)) {
            $sets[] = 'sort_order = :sort_order';
            $params[':sort_order'] = self::resolveSortOrder($pdo, 'grade_levels', $body, true);
        }
        if (array_key_exists('is_active', $body)) {
            $sets[] = 'is_active = :is_active';
            $params[':is_active'] = self::validateBool($body['is_active'], 'สถานะต้องเป็น true หรือ false') ? 1 : 0;
        }

        if ($sets === []) {
            Response::json(['error' => 'ไม่มีข้อมูลที่ต้องการแก้ไข'], 400, self::NO_STORE);
        }

        try {
            $stmt = $pdo->prepare('UPDATE grade_levels SET ' . implode(', ', $sets) . ' WHERE id = :id');
            $stmt->execute($params);
        } catch (\PDOException $e) {
            if ($e->getCode() === '23000') {
                Response::json(['error' => 'มีชื่อหรือชื่อย่อระดับชั้นนี้อยู่ในระบบแล้ว'], 409, self::NO_STORE);
            }
            throw $e;
        }

        $updated = self::findGrade($pdo, $id);
        if ($updated === null) {
            throw new \RuntimeException('Failed to reload updated grade.');
        }
        return $updated;
    }

    /**
     * @return array<string, mixed>|null
     */
    private static function findSubject(\PDO $pdo, int $id): ?array
    {
        $stmt = $pdo->prepare(
            'SELECT s.id, s.name, s.description, s.sort_order, s.is_active, COUNT(m.id) AS media_count
             FROM subjects s
             LEFT JOIN media m ON m.subject_id = s.id
             WHERE s.id = :id
             GROUP BY s.id, s.name, s.description, s.sort_order, s.is_active
             LIMIT 1'
        );
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch();

        return $row !== false ? self::formatSubject($row) : null;
    }

    /**
     * @return array<string, mixed>|null
     */
    private static function findGrade(\PDO $pdo, int $id): ?array
    {
        $stmt = $pdo->prepare(
            'SELECT g.id, g.name, g.short_name, g.stage, g.sort_order, g.is_active, COUNT(mg.media_id) AS media_count
             FROM grade_levels g
             LEFT JOIN media_grades mg ON mg.grade_level_id = g.id
             WHERE g.id = :id
             GROUP BY g.id, g.name, g.short_name, g.stage, g.sort_order, g.is_active
             LIMIT 1'
        );
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch();

        return $row !== false ? self::formatGrade($row) : null;
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private static function formatSubject(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'name' => (string) $row['name'],
            'description' => $row['description'] !== null ? (string) $row['description'] : null,
            'sort_order' => (int) $row['sort_order'],
            'is_active' => (int) $row['is_active'] === 1,
            'media_count' => (int) $row['media_count'],
        ];
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private static function formatGrade(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'name' => (string) $row['name'],
            'short_name' => (string) $row['short_name'],
            'stage' => (string) $row['stage'],
            'sort_order' => (int) $row['sort_order'],
            'is_active' => (int) $row['is_active'] === 1,
            'media_count' => (int) $row['media_count'],
        ];
    }

    private static function validateRequiredText(mixed $value, int $maxLength, string $errorMessage): string
    {
        if (!is_string($value)) {
            Response::json(['error' => $errorMessage], 400, self::NO_STORE);
        }
        $trimmed = trim($value);
        $len = mb_strlen($trimmed, 'UTF-8');
        if ($len < 1 || $len > $maxLength) {
            Response::json(['error' => $errorMessage], 400, self::NO_STORE);
        }
        return $trimmed;
    }

    private static function validateOptionalDescription(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }
        if (!is_string($value)) {
            Response::json(['error' => 'คำอธิบายต้องเป็นข้อความ'], 400, self::NO_STORE);
        }
        $trimmed = trim($value);
        if ($trimmed === '') {
            return null;
        }
        if (mb_strlen($trimmed, 'UTF-8') > 2000) {
            Response::json(['error' => 'คำอธิบายต้องยาวไม่เกิน 2,000 ตัวอักษร'], 400, self::NO_STORE);
        }
        return $trimmed;
    }

    private static function validateStage(mixed $value): string
    {
        if (!is_string($value) || !in_array($value, ['primary', 'secondary'], true)) {
            Response::json(['error' => 'ช่วงชั้นไม่ถูกต้อง'], 400, self::NO_STORE);
        }
        return $value;
    }

    private static function validateBool(mixed $value, string $errorMessage): bool
    {
        if (!is_bool($value)) {
            Response::json(['error' => $errorMessage], 400, self::NO_STORE);
        }
        return $value;
    }

    /**
     * @param array<string, mixed> $body
     */
    private static function resolveSortOrder(\PDO $pdo, string $table, array $body, bool $required): int
    {
        $hasKey = array_key_exists('sort_order', $body);
        if (!$hasKey || (!$required && $body['sort_order'] === null)) {
            $safeTable = $table === 'grade_levels' ? 'grade_levels' : 'subjects';
            $stmt = $pdo->prepare("SELECT COALESCE(MAX(sort_order), 0) + 1 FROM {$safeTable}");
            $stmt->execute();
            return (int) $stmt->fetchColumn();
        }
        $val = $body['sort_order'];
        if (!is_int($val) || $val < self::MIN_SORT || $val > self::MAX_SORT) {
            Response::json(['error' => 'ลำดับการแสดงผลต้องเป็นจำนวนเต็มระหว่าง -99999 ถึง 99999'], 400, self::NO_STORE);
        }
        return $val;
    }

    private static function assertUnique(
        \PDO $pdo,
        string $table,
        string $column,
        string $value,
        ?int $excludeId,
        string $errorMessage
    ): void {
        $safeTable = $table === 'grade_levels' ? 'grade_levels' : 'subjects';
        $safeColumn = $column === 'short_name' ? 'short_name' : 'name';

        if ($excludeId === null) {
            $stmt = $pdo->prepare("SELECT id FROM {$safeTable} WHERE {$safeColumn} = :value LIMIT 1");
            $stmt->execute([':value' => $value]);
        } else {
            $stmt = $pdo->prepare("SELECT id FROM {$safeTable} WHERE {$safeColumn} = :value AND id <> :id LIMIT 1");
            $stmt->execute([':value' => $value, ':id' => $excludeId]);
        }

        if ($stmt->fetch() !== false) {
            Response::json(['error' => $errorMessage], 409, self::NO_STORE);
        }
    }
}
