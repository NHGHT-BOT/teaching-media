<?php

declare(strict_types=1);

namespace App;

final class AdminMedia
{
    private const NO_STORE = ['Cache-Control' => 'no-store'];
    private const ALLOWED_STATUSES = ['draft', 'published', 'hidden'];
    private const MAX_TEXT_LENGTH = 20000;

    /**
     * @param array<string, mixed> $query
     * @return array<int, array<string, mixed>>
     */
    public static function listMedia(\PDO $pdo, array $query = []): array
    {
        $where = [];
        $params = [];

        if (isset($query['status']) && is_string($query['status']) && trim($query['status']) !== '') {
            $status = trim($query['status']);
            if (!in_array($status, self::ALLOWED_STATUSES, true)) {
                Response::json(['error' => 'สถานะที่ต้องการกรองไม่ถูกต้อง'], 400, self::NO_STORE);
            }
            $where[] = 'm.status = :status';
            $params[':status'] = $status;
        }

        if (isset($query['subject_id']) && is_string($query['subject_id']) && trim($query['subject_id']) !== '') {
            $rawSubject = trim($query['subject_id']);
            if (!ctype_digit($rawSubject) || (int) $rawSubject <= 0) {
                Response::json(['error' => 'รหัสกลุ่มสาระไม่ถูกต้อง'], 400, self::NO_STORE);
            }
            $where[] = 'm.subject_id = :subject_id';
            $params[':subject_id'] = (int) $rawSubject;
        }

        if (isset($query['q']) && is_string($query['q']) && trim($query['q']) !== '') {
            $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], trim($query['q']));
            $like = '%' . $escaped . '%';
            $where[] = '(m.title LIKE :q_title OR m.slug LIKE :q_slug)';
            $params[':q_title'] = $like;
            $params[':q_slug'] = $like;
        }

        $sql = 'SELECT m.id, m.subject_id, s.name AS subject_name, m.title, m.slug,
                       m.summary, m.precautions, m.how_to_use, m.youtube_url, m.webapp_url,
                       m.status, m.created_by, m.created_at, m.updated_at
                FROM media m
                INNER JOIN subjects s ON s.id = m.subject_id';
        if ($where !== []) {
            $sql .= ' WHERE ' . implode(' AND ', $where);
        }
        $sql .= ' ORDER BY m.updated_at DESC, m.id DESC';

        $stmt = $pdo->prepare($sql);
        $stmt->execute($params);
        $rows = $stmt->fetchAll();

        $gradesByMedia = self::loadGradesByMediaIds(
            $pdo,
            array_map(static fn (array $r): int => (int) $r['id'], $rows)
        );

        $fileCounts = self::loadFileCounts(
            $pdo,
            array_map(static fn (array $r): int => (int) $r['id'], $rows)
        );

        return array_map(
            static fn (array $row): array => self::formatMedia(
                $row,
                $gradesByMedia[(int) $row['id']] ?? [],
                $fileCounts[(int) $row['id']] ?? 0
            ),
            $rows
        );
    }

    /**
     * @return array<string, mixed>
     */
    public static function getMedia(\PDO $pdo, int $id): array
    {
        $item = self::findMedia($pdo, $id);
        if ($item === null) {
            Response::json(['error' => 'ไม่พบสื่อที่ต้องการ'], 404, self::NO_STORE);
        }
        return $item;
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public static function createMedia(\PDO $pdo, array $body, int $adminId): array
    {
        $title = self::validateRequiredText($body['title'] ?? null, 255, 'กรุณากรอกชื่อสื่อ (1–255 ตัวอักษร)');
        $subjectId = self::validatePositiveInt($body['subject_id'] ?? null, 'กรุณาเลือกกลุ่มสาระการเรียนรู้');
        self::assertSubjectExists($pdo, $subjectId, true);

        $slug = self::resolveSlugForCreate($pdo, $body['slug'] ?? null, $title);
        $summary = self::validateOptionalText($body['summary'] ?? null, 'สาระสำคัญ');
        $precautions = self::validateOptionalText($body['precautions'] ?? null, 'คำแนะนำก่อนใช้');
        $howToUse = self::validateOptionalText($body['how_to_use'] ?? null, 'วิธีใช้');
        $youtubeUrl = self::validateYoutubeUrl($body['youtube_url'] ?? null);
        $webappUrl = self::validateWebappUrl($body['webapp_url'] ?? null);
        $status = array_key_exists('status', $body)
            ? self::validateStatus($body['status'])
            : 'draft';
        $gradeIds = array_key_exists('grade_ids', $body)
            ? self::validateGradeIds($pdo, $body['grade_ids'], true)
            : [];

        $pdo->beginTransaction();
        try {
            $stmt = $pdo->prepare(
                'INSERT INTO media
                 (subject_id, title, slug, summary, precautions, how_to_use, youtube_url, webapp_url, status, created_by)
                 VALUES
                 (:subject_id, :title, :slug, :summary, :precautions, :how_to_use, :youtube_url, :webapp_url, :status, :created_by)'
            );
            $stmt->execute([
                ':subject_id' => $subjectId,
                ':title' => $title,
                ':slug' => $slug,
                ':summary' => $summary,
                ':precautions' => $precautions,
                ':how_to_use' => $howToUse,
                ':youtube_url' => $youtubeUrl,
                ':webapp_url' => $webappUrl,
                ':status' => $status,
                ':created_by' => $adminId,
            ]);

            $mediaId = (int) $pdo->lastInsertId();
            self::syncMediaGrades($pdo, $mediaId, $gradeIds);
            $pdo->commit();
        } catch (\PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            if ($e->getCode() === '23000') {
                Response::json(['error' => 'Slug นี้ถูกใช้งานแล้ว กรุณาใช้ค่าอื่น'], 409, self::NO_STORE);
            }
            throw $e;
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        $created = self::findMedia($pdo, $mediaId);
        if ($created === null) {
            throw new \RuntimeException('Failed to reload created media.');
        }
        return $created;
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public static function updateMedia(\PDO $pdo, int $id, array $body): array
    {
        $existing = self::findMedia($pdo, $id);
        if ($existing === null) {
            Response::json(['error' => 'ไม่พบสื่อที่ต้องการแก้ไข'], 404, self::NO_STORE);
        }

        $sets = [];
        $params = [':id' => $id];

        if (array_key_exists('title', $body)) {
            $sets[] = 'title = :title';
            $params[':title'] = self::validateRequiredText($body['title'], 255, 'กรุณากรอกชื่อสื่อ (1–255 ตัวอักษร)');
        }
        if (array_key_exists('subject_id', $body)) {
            $subjectId = self::validatePositiveInt($body['subject_id'], 'กรุณาเลือกกลุ่มสาระการเรียนรู้');
            $requireActive = $subjectId !== (int) $existing['subject_id'];
            self::assertSubjectExists($pdo, $subjectId, $requireActive);
            $sets[] = 'subject_id = :subject_id';
            $params[':subject_id'] = $subjectId;
        }
        if (array_key_exists('slug', $body)) {
            $slug = self::validateExplicitSlug($pdo, $body['slug'], $id);
            $sets[] = 'slug = :slug';
            $params[':slug'] = $slug;
        }
        if (array_key_exists('summary', $body)) {
            $sets[] = 'summary = :summary';
            $params[':summary'] = self::validateOptionalText($body['summary'], 'สาระสำคัญ');
        }
        if (array_key_exists('precautions', $body)) {
            $sets[] = 'precautions = :precautions';
            $params[':precautions'] = self::validateOptionalText($body['precautions'], 'คำแนะนำก่อนใช้');
        }
        if (array_key_exists('how_to_use', $body)) {
            $sets[] = 'how_to_use = :how_to_use';
            $params[':how_to_use'] = self::validateOptionalText($body['how_to_use'], 'วิธีใช้');
        }
        if (array_key_exists('youtube_url', $body)) {
            $sets[] = 'youtube_url = :youtube_url';
            $params[':youtube_url'] = self::validateYoutubeUrl($body['youtube_url']);
        }
        if (array_key_exists('webapp_url', $body)) {
            $sets[] = 'webapp_url = :webapp_url';
            $params[':webapp_url'] = self::validateWebappUrl($body['webapp_url']);
        }
        if (array_key_exists('status', $body)) {
            $sets[] = 'status = :status';
            $params[':status'] = self::validateStatus($body['status']);
        }

        $hasGrades = array_key_exists('grade_ids', $body);
        $gradeIds = $hasGrades ? self::validateGradeIds($pdo, $body['grade_ids'], false) : null;

        if ($sets === [] && !$hasGrades) {
            Response::json(['error' => 'ไม่มีข้อมูลที่ต้องการแก้ไข'], 400, self::NO_STORE);
        }

        $pdo->beginTransaction();
        try {
            if ($sets !== []) {
                $stmt = $pdo->prepare('UPDATE media SET ' . implode(', ', $sets) . ' WHERE id = :id');
                $stmt->execute($params);
            }
            if ($hasGrades && $gradeIds !== null) {
                $del = $pdo->prepare('DELETE FROM media_grades WHERE media_id = :media_id');
                $del->execute([':media_id' => $id]);
                self::syncMediaGrades($pdo, $id, $gradeIds);
            }
            $pdo->commit();
        } catch (\PDOException $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            if ($e->getCode() === '23000') {
                Response::json(['error' => 'Slug นี้ถูกใช้งานแล้ว กรุณาใช้ค่าอื่น'], 409, self::NO_STORE);
            }
            throw $e;
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        $updated = self::findMedia($pdo, $id);
        if ($updated === null) {
            throw new \RuntimeException('Failed to reload updated media.');
        }
        return $updated;
    }

    /**
     * @return array<string, mixed>|null
     */
    private static function findMedia(\PDO $pdo, int $id): ?array
    {
        $stmt = $pdo->prepare(
            'SELECT m.id, m.subject_id, s.name AS subject_name, m.title, m.slug,
                    m.summary, m.precautions, m.how_to_use, m.youtube_url, m.webapp_url,
                    m.status, m.created_by, m.created_at, m.updated_at
             FROM media m
             INNER JOIN subjects s ON s.id = m.subject_id
             WHERE m.id = :id
             LIMIT 1'
        );
        $stmt->execute([':id' => $id]);
        $row = $stmt->fetch();
        if ($row === false) {
            return null;
        }
        $gradesByMedia = self::loadGradesByMediaIds($pdo, [$id]);
        $fileCounts = self::loadFileCounts($pdo, [$id]);
        return self::formatMedia($row, $gradesByMedia[$id] ?? [], $fileCounts[$id] ?? 0);
    }

    /**
     * @param array<int, int> $mediaIds
     * @return array<int, int>
     */
    private static function loadFileCounts(\PDO $pdo, array $mediaIds): array
    {
        if ($mediaIds === []) {
            return [];
        }
        $placeholders = [];
        $params = [];
        foreach (array_values($mediaIds) as $idx => $mediaId) {
            $placeholders[] = ':f' . $idx;
            $params[':f' . $idx] = $mediaId;
        }
        $stmt = $pdo->prepare(
            'SELECT media_id, COUNT(*) AS cnt FROM media_files
             WHERE is_active = 1 AND media_id IN (' . implode(', ', $placeholders) . ')
             GROUP BY media_id'
        );
        $stmt->execute($params);
        $out = [];
        foreach ($stmt->fetchAll() as $r) {
            $out[(int) $r['media_id']] = (int) $r['cnt'];
        }
        return $out;
    }

    /**
     * @param array<int, int> $mediaIds
     * @return array<int, array<int, array<string, mixed>>>
     */
    private static function loadGradesByMediaIds(\PDO $pdo, array $mediaIds): array
    {
        if ($mediaIds === []) {
            return [];
        }
        $placeholders = [];
        $params = [];
        foreach (array_values($mediaIds) as $idx => $mediaId) {
            $key = ':m' . $idx;
            $placeholders[] = $key;
            $params[$key] = $mediaId;
        }
        $stmt = $pdo->prepare(
            'SELECT mg.media_id, g.id, g.name, g.short_name, g.stage
             FROM media_grades mg
             INNER JOIN grade_levels g ON g.id = mg.grade_level_id
             WHERE mg.media_id IN (' . implode(', ', $placeholders) . ')
             ORDER BY g.sort_order ASC, g.id ASC'
        );
        $stmt->execute($params);

        $grouped = [];
        foreach ($stmt->fetchAll() as $row) {
            $mid = (int) $row['media_id'];
            $grouped[$mid][] = [
                'id' => (int) $row['id'],
                'name' => (string) $row['name'],
                'short_name' => (string) $row['short_name'],
                'stage' => (string) $row['stage'],
            ];
        }
        return $grouped;
    }

    /**
     * @param array<int, int> $gradeIds
     */
    private static function syncMediaGrades(\PDO $pdo, int $mediaId, array $gradeIds): void
    {
        if ($gradeIds === []) {
            return;
        }
        $stmt = $pdo->prepare(
            'INSERT INTO media_grades (media_id, grade_level_id) VALUES (:media_id, :grade_level_id)'
        );
        foreach ($gradeIds as $gradeId) {
            $stmt->execute([
                ':media_id' => $mediaId,
                ':grade_level_id' => $gradeId,
            ]);
        }
    }

    /**
     * @param array<string, mixed> $row
     * @param array<int, array<string, mixed>> $grades
     * @return array<string, mixed>
     */
    private static function formatMedia(array $row, array $grades, int $fileCount = 0): array
    {
        return [
            'id' => (int) $row['id'],
            'subject_id' => (int) $row['subject_id'],
            'subject_name' => (string) $row['subject_name'],
            'title' => (string) $row['title'],
            'slug' => (string) $row['slug'],
            'summary' => $row['summary'] !== null ? (string) $row['summary'] : null,
            'precautions' => $row['precautions'] !== null ? (string) $row['precautions'] : null,
            'how_to_use' => $row['how_to_use'] !== null ? (string) $row['how_to_use'] : null,
            'youtube_url' => $row['youtube_url'] !== null ? (string) $row['youtube_url'] : null,
            'webapp_url' => $row['webapp_url'] !== null ? (string) $row['webapp_url'] : null,
            'status' => (string) $row['status'],
            'grade_ids' => array_map(static fn (array $g): int => (int) $g['id'], $grades),
            'grades' => $grades,
            'file_count' => $fileCount,
            'created_by' => $row['created_by'] !== null ? (int) $row['created_by'] : null,
            'created_at' => (string) $row['created_at'],
            'updated_at' => (string) $row['updated_at'],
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

    private static function validateOptionalText(mixed $value, string $fieldLabel): ?string
    {
        if ($value === null) {
            return null;
        }
        if (!is_string($value)) {
            Response::json(['error' => $fieldLabel . 'ต้องเป็นข้อความ'], 400, self::NO_STORE);
        }
        $trimmed = trim($value);
        if ($trimmed === '') {
            return null;
        }
        if (mb_strlen($trimmed, 'UTF-8') > self::MAX_TEXT_LENGTH) {
            Response::json(['error' => $fieldLabel . 'ต้องยาวไม่เกิน 20,000 ตัวอักษร'], 400, self::NO_STORE);
        }
        return $trimmed;
    }

    private static function validatePositiveInt(mixed $value, string $errorMessage): int
    {
        if (!is_int($value) || $value <= 0) {
            Response::json(['error' => $errorMessage], 400, self::NO_STORE);
        }
        return $value;
    }

    private static function validateStatus(mixed $value): string
    {
        if (!is_string($value) || !in_array($value, self::ALLOWED_STATUSES, true)) {
            Response::json(['error' => 'สถานะสื่อไม่ถูกต้อง (ต้องเป็น draft, published หรือ hidden)'], 400, self::NO_STORE);
        }
        return $value;
    }

    private static function assertSubjectExists(\PDO $pdo, int $subjectId, bool $requireActive): void
    {
        $stmt = $pdo->prepare('SELECT id, is_active FROM subjects WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $subjectId]);
        $row = $stmt->fetch();
        if ($row === false) {
            Response::json(['error' => 'ไม่พบกลุ่มสาระการเรียนรู้ที่เลือก'], 400, self::NO_STORE);
        }
        if ($requireActive && (int) $row['is_active'] !== 1) {
            Response::json(['error' => 'กลุ่มสาระการเรียนรู้ที่เลือกถูกปิดใช้งานอยู่'], 400, self::NO_STORE);
        }
    }

    /**
     * @return array<int, int>
     */
    private static function validateGradeIds(\PDO $pdo, mixed $value, bool $requireActive): array
    {
        if (!is_array($value)) {
            Response::json(['error' => 'รายการระดับชั้นไม่ถูกต้อง'], 400, self::NO_STORE);
        }

        $ids = [];
        foreach ($value as $item) {
            if (!is_int($item) || $item <= 0) {
                Response::json(['error' => 'รหัสระดับชั้นไม่ถูกต้อง'], 400, self::NO_STORE);
            }
            $ids[$item] = $item;
        }
        $uniqueIds = array_values($ids);
        if ($uniqueIds === []) {
            return [];
        }

        $placeholders = [];
        $params = [];
        foreach ($uniqueIds as $idx => $gid) {
            $key = ':g' . $idx;
            $placeholders[] = $key;
            $params[$key] = $gid;
        }
        $stmt = $pdo->prepare(
            'SELECT id, is_active FROM grade_levels WHERE id IN (' . implode(', ', $placeholders) . ')'
        );
        $stmt->execute($params);
        $found = [];
        foreach ($stmt->fetchAll() as $row) {
            $found[(int) $row['id']] = (int) $row['is_active'] === 1;
        }

        foreach ($uniqueIds as $gid) {
            if (!array_key_exists($gid, $found)) {
                Response::json(['error' => 'ไม่พบระดับชั้นที่เลือกบางรายการ'], 400, self::NO_STORE);
            }
            if ($requireActive && !$found[$gid]) {
                Response::json(['error' => 'ระดับชั้นที่เลือกบางรายการถูกปิดใช้งานอยู่'], 400, self::NO_STORE);
            }
        }

        return $uniqueIds;
    }

    private static function resolveSlugForCreate(\PDO $pdo, mixed $rawSlug, string $title): string
    {
        if ($rawSlug === null || (is_string($rawSlug) && trim($rawSlug) === '')) {
            $base = strtolower($title);
            $base = preg_replace('/[^a-z0-9]+/', '-', $base) ?? '';
            $base = trim($base, '-');
            if ($base === '') {
                $base = 'media-' . bin2hex(random_bytes(4));
            }
            $base = substr($base, 0, 175);
            $base = rtrim($base, '-');
            if ($base === '') {
                $base = 'media-' . bin2hex(random_bytes(4));
            }

            $candidate = $base;
            $suffix = 2;
            while (self::slugExists($pdo, $candidate, null)) {
                $candidate = substr($base, 0, 175) . '-' . $suffix;
                $suffix++;
            }
            return $candidate;
        }

        return self::validateExplicitSlug($pdo, $rawSlug, null);
    }

    private static function validateExplicitSlug(\PDO $pdo, mixed $value, ?int $excludeId): string
    {
        if (!is_string($value)) {
            Response::json(['error' => 'Slug ต้องเป็นข้อความ'], 400, self::NO_STORE);
        }
        $slug = strtolower(trim($value));
        if ($slug === '' || strlen($slug) > 191 || preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $slug) !== 1) {
            Response::json(
                ['error' => 'Slug ต้องใช้ตัวอักษรภาษาอังกฤษพิมพ์เล็ก ตัวเลข หรือขีดกลาง (-) เท่านั้น'],
                400,
                self::NO_STORE
            );
        }
        if (self::slugExists($pdo, $slug, $excludeId)) {
            Response::json(['error' => 'Slug นี้ถูกใช้งานแล้ว กรุณาใช้ค่าอื่น'], 409, self::NO_STORE);
        }
        return $slug;
    }

    private static function slugExists(\PDO $pdo, string $slug, ?int $excludeId): bool
    {
        if ($excludeId === null) {
            $stmt = $pdo->prepare('SELECT id FROM media WHERE slug = :slug LIMIT 1');
            $stmt->execute([':slug' => $slug]);
        } else {
            $stmt = $pdo->prepare('SELECT id FROM media WHERE slug = :slug AND id <> :id LIMIT 1');
            $stmt->execute([':slug' => $slug, ':id' => $excludeId]);
        }
        return $stmt->fetch() !== false;
    }

    public static function extractYoutubeVideoId(?string $url): ?string
    {
        if ($url === null) {
            return null;
        }
        $trimmed = trim($url);
        if ($trimmed === '' || strlen($trimmed) > 500 || str_contains($trimmed, '\\') || preg_match('/[\s\x00-\x1F\x7F]/', $trimmed) === 1) {
            return null;
        }

        $parts = parse_url($trimmed);
        if (!is_array($parts)) {
            return null;
        }
        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        if (!in_array($scheme, ['https', 'http'], true) || isset($parts['user']) || isset($parts['pass'])) {
            return null;
        }

        $host = strtolower((string) ($parts['host'] ?? ''));
        $path = trim((string) ($parts['path'] ?? ''), '/');
        $videoId = null;

        if ($host === 'youtu.be') {
            $segments = $path === '' ? [] : explode('/', $path);
            $videoId = $segments[0] ?? null;
        } elseif (in_array($host, ['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtube-nocookie.com', 'www.youtube-nocookie.com'], true)) {
            $segments = $path === '' ? [] : explode('/', $path);
            if (($segments[0] ?? '') === 'watch' || $path === '') {
                parse_str((string) ($parts['query'] ?? ''), $queryParams);
                $v = $queryParams['v'] ?? null;
                $videoId = is_string($v) ? $v : null;
            } elseif (in_array($segments[0] ?? '', ['embed', 'shorts', 'live', 'v'], true)) {
                $videoId = $segments[1] ?? null;
            }
        }

        if (!is_string($videoId) || preg_match('/^[A-Za-z0-9_-]{11}$/', $videoId) !== 1) {
            return null;
        }

        return $videoId;
    }

    public static function sanitizePublicWebappUrl(?string $url): ?string
    {
        if ($url === null) {
            return null;
        }
        $trimmed = trim($url);
        if ($trimmed === '' || strlen($trimmed) > 500 || str_contains($trimmed, '\\') || preg_match('/[\s\x00-\x1F\x7F]/', $trimmed) === 1) {
            return null;
        }

        $parts = parse_url($trimmed);
        if (!is_array($parts)) {
            return null;
        }

        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        if ($scheme !== 'https' || isset($parts['user']) || isset($parts['pass'])) {
            return null;
        }

        $host = strtolower((string) ($parts['host'] ?? ''));
        if ($host === '' || !self::isAllowedWebappHost($host, Config::allowedWebappHosts())) {
            return null;
        }

        return $trimmed;
    }

    private static function validateYoutubeUrl(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }
        if (!is_string($value)) {
            Response::json(['error' => 'ลิงก์ YouTube ต้องเป็นข้อความ'], 400, self::NO_STORE);
        }
        $trimmed = trim($value);
        if ($trimmed === '') {
            return null;
        }
        if (strlen($trimmed) > 500 || preg_match('/[\s\x00-\x1F\x7F]/', $trimmed) === 1) {
            Response::json(['error' => 'ลิงก์ YouTube ไม่ถูกต้องหรือยาวเกิน 500 ตัวอักษร'], 400, self::NO_STORE);
        }

        $parts = parse_url($trimmed);
        if (!is_array($parts)) {
            Response::json(['error' => 'ลิงก์ YouTube ไม่ถูกต้อง'], 400, self::NO_STORE);
        }
        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        if (!in_array($scheme, ['https', 'http'], true) || isset($parts['user']) || isset($parts['pass'])) {
            Response::json(['error' => 'ลิงก์ YouTube ต้องเป็น URL http/https ที่ถูกต้อง'], 400, self::NO_STORE);
        }

        if (self::extractYoutubeVideoId($trimmed) === null) {
            Response::json(['error' => 'ลิงก์ YouTube ไม่ถูกต้อง ไม่สามารถแยก Video ID ได้'], 400, self::NO_STORE);
        }

        return $trimmed;
    }

    private static function validateWebappUrl(mixed $value): ?string
    {
        if ($value === null) {
            return null;
        }
        if (!is_string($value)) {
            Response::json(['error' => 'ลิงก์เว็บแอปต้องเป็นข้อความ'], 400, self::NO_STORE);
        }
        $trimmed = trim($value);
        if ($trimmed === '') {
            return null;
        }
        if (strlen($trimmed) > 500 || str_contains($trimmed, '\\') || preg_match('/[\s\x00-\x1F\x7F]/', $trimmed) === 1) {
            Response::json(['error' => 'ลิงก์เว็บแอปไม่ถูกต้องหรือยาวเกิน 500 ตัวอักษร'], 400, self::NO_STORE);
        }

        $parts = parse_url($trimmed);
        if (!is_array($parts)) {
            Response::json(['error' => 'รูปแบบลิงก์เว็บแอปไม่ถูกต้อง'], 400, self::NO_STORE);
        }

        $scheme = strtolower((string) ($parts['scheme'] ?? ''));
        if ($scheme !== 'https') {
            Response::json(['error' => 'ลิงก์เว็บแอปต้องขึ้นต้นด้วย https:// เท่านั้น'], 400, self::NO_STORE);
        }
        if (isset($parts['user']) || isset($parts['pass'])) {
            Response::json(['error' => 'ลิงก์เว็บแอปไม่อนุญาตให้มีข้อมูลผู้ใช้ใน URL'], 400, self::NO_STORE);
        }

        $host = strtolower((string) ($parts['host'] ?? ''));
        if ($host === '' || !self::isAllowedWebappHost($host, Config::allowedWebappHosts())) {
            Response::json(
                ['error' => 'โดเมนของลิงก์เว็บแอปไม่อยู่ในรายการที่อนุญาต (' . implode(', ', Config::allowedWebappHosts()) . ')'],
                400,
                self::NO_STORE
            );
        }

        return $trimmed;
    }

    /**
     * @param array<int, string> $allowedPatterns
     */
    private static function isAllowedWebappHost(string $host, array $allowedPatterns): bool
    {
        if (
            strlen($host) > 253
            || preg_match('/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/', $host) !== 1
        ) {
            return false;
        }
        foreach ($allowedPatterns as $pattern) {
            $pattern = strtolower(trim($pattern));
            if ($pattern === '') {
                continue;
            }
            if (str_starts_with($pattern, '*.')) {
                $suffix = substr($pattern, 1); // e.g. ".github.io"
                if (strlen($host) > strlen($suffix) && str_ends_with($host, $suffix)) {
                    return true;
                }
            } elseif ($host === $pattern) {
                return true;
            }
        }
        return false;
    }
}
