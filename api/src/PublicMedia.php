<?php

declare(strict_types=1);

namespace App;

final class PublicMedia
{
    private const DEFAULT_PER_PAGE = 12;
    private const MAX_PER_PAGE = 24;
    private const MAX_QUERY_LENGTH = 200;

    /**
     * @param array<string, mixed> $query
     * @return array{items: array<int, array<string, mixed>>, pagination: array<string, int>}
     */
    public static function listMedia(\PDO $pdo, array $query = []): array
    {
        $where = ["m.status = 'published'", 's.is_active = 1'];
        /** @var array<string, array{0: mixed, 1: int}> $bindings */
        $bindings = [];

        if (isset($query['q']) && is_string($query['q'])) {
            $trimmed = trim($query['q']);
            if ($trimmed !== '') {
                if (mb_strlen($trimmed, 'UTF-8') > self::MAX_QUERY_LENGTH) {
                    $trimmed = mb_substr($trimmed, 0, self::MAX_QUERY_LENGTH, 'UTF-8');
                }
                $escaped = str_replace(['\\', '%', '_'], ['\\\\', '\\%', '\\_'], $trimmed);
                $like = '%' . $escaped . '%';
                $where[] = "(m.title LIKE :q_title OR COALESCE(m.summary, '') LIKE :q_summary)";
                $bindings[':q_title'] = [$like, \PDO::PARAM_STR];
                $bindings[':q_summary'] = [$like, \PDO::PARAM_STR];
            }
        }

        if (isset($query['subject']) && is_string($query['subject'])) {
            $rawSubject = trim($query['subject']);
            if ($rawSubject !== '') {
                if (!ctype_digit($rawSubject) || (int) $rawSubject <= 0) {
                    Response::json(['error' => 'รหัสกลุ่มสาระไม่ถูกต้อง'], 400);
                }
                $where[] = 'm.subject_id = :subject_id';
                $bindings[':subject_id'] = [(int) $rawSubject, \PDO::PARAM_INT];
            }
        }

        if (isset($query['grade']) && is_string($query['grade'])) {
            $rawGrade = trim($query['grade']);
            if ($rawGrade !== '') {
                if (!ctype_digit($rawGrade) || (int) $rawGrade <= 0) {
                    Response::json(['error' => 'รหัสระดับชั้นไม่ถูกต้อง'], 400);
                }
                $where[] = 'EXISTS (
                    SELECT 1
                    FROM media_grades mg
                    INNER JOIN grade_levels g ON g.id = mg.grade_level_id
                    WHERE mg.media_id = m.id
                      AND mg.grade_level_id = :grade_id
                      AND g.is_active = 1
                )';
                $bindings[':grade_id'] = [(int) $rawGrade, \PDO::PARAM_INT];
            }
        }

        $page = 1;
        if (isset($query['page']) && is_string($query['page'])) {
            $rawPage = trim($query['page']);
            if ($rawPage !== '') {
                if (!ctype_digit($rawPage) || (int) $rawPage < 1) {
                    Response::json(['error' => 'หมายเลขหน้าไม่ถูกต้อง'], 400);
                }
                $page = (int) $rawPage;
            }
        }

        $perPage = self::DEFAULT_PER_PAGE;
        if (isset($query['per_page']) && is_string($query['per_page'])) {
            $rawPerPage = trim($query['per_page']);
            if ($rawPerPage !== '') {
                if (!ctype_digit($rawPerPage) || (int) $rawPerPage < 1 || (int) $rawPerPage > self::MAX_PER_PAGE) {
                    Response::json(['error' => 'จำนวนรายการต่อหน้าไม่ถูกต้อง'], 400);
                }
                $perPage = (int) $rawPerPage;
            }
        }

        $whereSql = implode(' AND ', $where);

        $countStmt = $pdo->prepare(
            "SELECT COUNT(*)
             FROM media m
             INNER JOIN subjects s ON s.id = m.subject_id
             WHERE {$whereSql}"
        );
        foreach ($bindings as $key => [$value, $type]) {
            $countStmt->bindValue($key, $value, $type);
        }
        $countStmt->execute();
        $total = (int) $countStmt->fetchColumn();
        $totalPages = $total === 0 ? 0 : (int) ceil($total / $perPage);
        $offset = ($page - 1) * $perPage;

        $rows = [];
        if ($total > 0 && $offset < $total) {
            $stmt = $pdo->prepare(
                "SELECT m.id, m.slug, m.title, m.summary, m.subject_id, s.name AS subject_name,
                        m.webapp_url, m.created_at, m.updated_at
                 FROM media m
                 INNER JOIN subjects s ON s.id = m.subject_id
                 WHERE {$whereSql}
                 ORDER BY m.created_at DESC, m.id DESC
                 LIMIT :limit OFFSET :offset"
            );
            foreach ($bindings as $key => [$value, $type]) {
                $stmt->bindValue($key, $value, $type);
            }
            $stmt->bindValue(':limit', $perPage, \PDO::PARAM_INT);
            $stmt->bindValue(':offset', $offset, \PDO::PARAM_INT);
            $stmt->execute();
            $rows = $stmt->fetchAll();
        }

        $mediaIds = array_map(static fn (array $r): int => (int) $r['id'], $rows);
        $gradesByMedia = self::loadActiveGradesByMediaIds($pdo, $mediaIds);
        $coversByMedia = self::loadCoverImageIds($pdo, $mediaIds);

        $items = array_map(static function (array $row) use ($gradesByMedia, $coversByMedia): array {
            $id = (int) $row['id'];
            return [
                'id' => $id,
                'slug' => (string) $row['slug'],
                'title' => (string) $row['title'],
                'summary' => $row['summary'] !== null ? (string) $row['summary'] : null,
                'subject_id' => (int) $row['subject_id'],
                'subject_name' => (string) $row['subject_name'],
                'grades' => $gradesByMedia[$id] ?? [],
                'cover_image_id' => $coversByMedia[$id] ?? null,
                'has_webapp' => AdminMedia::sanitizePublicWebappUrl(
                    $row['webapp_url'] !== null ? (string) $row['webapp_url'] : null
                ) !== null,
                'created_at' => (string) $row['created_at'],
                'updated_at' => (string) $row['updated_at'],
            ];
        }, $rows);

        return [
            'items' => $items,
            'pagination' => [
                'page' => $page,
                'per_page' => $perPage,
                'total' => $total,
                'total_pages' => $totalPages,
            ],
        ];
    }

    /**
     * ดึงรายละเอียดสื่อที่เผยแพร่ตาม slug และนับยอดเปิดดูรายวัน
     *
     * @return array{item: array<string, mixed>}
     */
    public static function getMediaBySlug(\PDO $pdo, string $rawSlug): array
    {
        $noStore = ['Cache-Control' => 'no-store'];
        $slug = strtolower(trim($rawSlug));
        if ($slug === '' || strlen($slug) > 191 || preg_match('/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $slug) !== 1) {
            Response::json(['error' => 'ไม่พบสื่อที่ต้องการ'], 404, $noStore);
        }

        $stmt = $pdo->prepare(
            "SELECT m.id, m.slug, m.title, m.summary, m.precautions, m.how_to_use,
                    m.youtube_url, m.webapp_url, m.subject_id, s.name AS subject_name,
                    m.created_at, m.updated_at
             FROM media m
             INNER JOIN subjects s ON s.id = m.subject_id
             WHERE m.slug = :slug
               AND m.status = 'published'
               AND s.is_active = 1
             LIMIT 1"
        );
        $stmt->execute([':slug' => $slug]);
        $row = $stmt->fetch();
        if ($row === false) {
            Response::json(['error' => 'ไม่พบสื่อที่ต้องการ'], 404, $noStore);
        }

        $mediaId = (int) $row['id'];

        $viewStmt = $pdo->prepare(
            'INSERT INTO media_views (media_id, view_date, view_count)
             VALUES (:media_id, :view_date, 1)
             ON DUPLICATE KEY UPDATE view_count = view_count + 1'
        );
        $viewStmt->execute([
            ':media_id' => $mediaId,
            ':view_date' => date('Y-m-d'),
        ]);

        $gradesByMedia = self::loadActiveGradesByMediaIds($pdo, [$mediaId]);

        $fileStmt = $pdo->prepare(
            'SELECT id, kind, original_name, mime_type, size_bytes, sort_order
             FROM media_files
             WHERE media_id = :media_id
               AND is_active = 1
             ORDER BY sort_order ASC, id ASC'
        );
        $fileStmt->execute([':media_id' => $mediaId]);

        $images = [];
        $files = [];
        foreach ($fileStmt->fetchAll() as $fileRow) {
            $kind = (string) $fileRow['kind'];
            if ($kind === 'image') {
                $images[] = [
                    'id' => (int) $fileRow['id'],
                    'original_name' => (string) $fileRow['original_name'],
                    'mime_type' => (string) $fileRow['mime_type'],
                    'size_bytes' => (int) $fileRow['size_bytes'],
                    'sort_order' => (int) $fileRow['sort_order'],
                ];
            } elseif (in_array($kind, ['manual', 'lesson_plan', 'material'], true)) {
                $files[] = [
                    'id' => (int) $fileRow['id'],
                    'kind' => $kind,
                    'original_name' => (string) $fileRow['original_name'],
                    'mime_type' => (string) $fileRow['mime_type'],
                    'size_bytes' => (int) $fileRow['size_bytes'],
                    'sort_order' => (int) $fileRow['sort_order'],
                ];
            }
        }

        $rawYoutubeUrl = $row['youtube_url'] !== null ? (string) $row['youtube_url'] : null;
        $youtubeVideoId = AdminMedia::extractYoutubeVideoId($rawYoutubeUrl);
        $youtubeUrl = $youtubeVideoId !== null && $rawYoutubeUrl !== null ? trim($rawYoutubeUrl) : null;
        $webappUrl = AdminMedia::sanitizePublicWebappUrl(
            $row['webapp_url'] !== null ? (string) $row['webapp_url'] : null
        );

        return [
            'item' => [
                'id' => $mediaId,
                'slug' => (string) $row['slug'],
                'title' => (string) $row['title'],
                'summary' => $row['summary'] !== null ? (string) $row['summary'] : null,
                'precautions' => $row['precautions'] !== null ? (string) $row['precautions'] : null,
                'how_to_use' => $row['how_to_use'] !== null ? (string) $row['how_to_use'] : null,
                'youtube_url' => $youtubeUrl,
                'youtube_video_id' => $youtubeVideoId,
                'webapp_url' => $webappUrl,
                'subject_id' => (int) $row['subject_id'],
                'subject_name' => (string) $row['subject_name'],
                'grades' => $gradesByMedia[$mediaId] ?? [],
                'images' => $images,
                'files' => $files,
                'created_at' => (string) $row['created_at'],
                'updated_at' => (string) $row['updated_at'],
            ],
        ];
    }

    /**
     * บันทึกผู้เข้าชมเว็บไซต์ไม่ซ้ำรายวัน (เก็บเฉพาะค่า HMAC-SHA256)
     *
     * @return array{ok: bool}
     */
    public static function recordSiteVisit(\PDO $pdo): array
    {
        $visitDate = date('Y-m-d');
        $ua = substr(trim((string) ($_SERVER['HTTP_USER_AGENT'] ?? '')), 0, 300);
        $visitorHash = hash_hmac('sha256', Request::clientIp() . '|' . $ua, Config::hmacSecret());

        $stmt = $pdo->prepare(
            'INSERT IGNORE INTO site_visits (visit_date, visitor_hash)
             VALUES (:visit_date, :visitor_hash)'
        );
        $stmt->execute([
            ':visit_date' => $visitDate,
            ':visitor_hash' => $visitorHash,
        ]);

        return ['ok' => true];
    }

    /**
     * @param array<int, int> $mediaIds
     * @return array<int, array<int, array<string, mixed>>>
     */
    private static function loadActiveGradesByMediaIds(\PDO $pdo, array $mediaIds): array
    {
        if ($mediaIds === []) {
            return [];
        }
        $placeholders = [];
        foreach (array_values($mediaIds) as $idx => $_) {
            $placeholders[] = ':mg' . $idx;
        }
        $stmt = $pdo->prepare(
            'SELECT mg.media_id, g.id, g.name, g.short_name, g.stage
             FROM media_grades mg
             INNER JOIN grade_levels g ON g.id = mg.grade_level_id
             WHERE g.is_active = 1
               AND mg.media_id IN (' . implode(', ', $placeholders) . ')
             ORDER BY g.sort_order ASC, g.id ASC'
        );
        foreach (array_values($mediaIds) as $idx => $mediaId) {
            $stmt->bindValue(':mg' . $idx, $mediaId, \PDO::PARAM_INT);
        }
        $stmt->execute();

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
     * @param array<int, int> $mediaIds
     * @return array<int, int>
     */
    private static function loadCoverImageIds(\PDO $pdo, array $mediaIds): array
    {
        if ($mediaIds === []) {
            return [];
        }
        $placeholders = [];
        foreach (array_values($mediaIds) as $idx => $_) {
            $placeholders[] = ':ci' . $idx;
        }
        $stmt = $pdo->prepare(
            "SELECT id, media_id
             FROM media_files
             WHERE kind = 'image'
               AND is_active = 1
               AND media_id IN (" . implode(', ', $placeholders) . ')
             ORDER BY sort_order ASC, id ASC'
        );
        foreach (array_values($mediaIds) as $idx => $mediaId) {
            $stmt->bindValue(':ci' . $idx, $mediaId, \PDO::PARAM_INT);
        }
        $stmt->execute();

        $covers = [];
        foreach ($stmt->fetchAll() as $row) {
            $mid = (int) $row['media_id'];
            if (!array_key_exists($mid, $covers)) {
                $covers[$mid] = (int) $row['id'];
            }
        }
        return $covers;
    }
}
