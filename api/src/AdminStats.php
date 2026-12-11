<?php

declare(strict_types=1);

namespace App;

final class AdminStats
{
    private const NO_STORE = ['Cache-Control' => 'no-store'];
    private const DEFAULT_PER_PAGE = 20;
    private const MAX_PER_PAGE = 100;
    private const CSV_BATCH_SIZE = 500;
    private const KIND_LABELS = [
        'material' => 'ไฟล์สื่อ',
        'manual' => 'คู่มือ',
        'lesson_plan' => 'แผนการสอน',
    ];

    /**
     * ตรวจสอบและแปลงช่วงวันที่ from/to จาก query string
     *
     * @param array<string, mixed> $query
     * @return array{from: ?string, to: ?string, from_dt: ?string, to_exclusive_dt: ?string}
     */
    public static function parseDateRange(array $query): array
    {
        $from = self::parseSingleDate($query, 'from', 'รูปแบบวันที่เริ่มต้นไม่ถูกต้อง');
        $to = self::parseSingleDate($query, 'to', 'รูปแบบวันที่สิ้นสุดไม่ถูกต้อง');

        if ($from !== null && $to !== null && $from > $to) {
            Response::json(['error' => 'วันที่เริ่มต้นต้องไม่มากกว่าวันที่สิ้นสุด'], 400, self::NO_STORE);
        }

        $fromDt = $from !== null ? $from . ' 00:00:00' : null;
        $toExclusiveDt = $to !== null
            ? (new \DateTimeImmutable($to))->modify('+1 day')->format('Y-m-d') . ' 00:00:00'
            : null;

        return [
            'from' => $from,
            'to' => $to,
            'from_dt' => $fromDt,
            'to_exclusive_dt' => $toExclusiveDt,
        ];
    }

    /**
     * @param array<string, mixed> $query
     */
    private static function parseSingleDate(array $query, string $key, string $errorMessage): ?string
    {
        if (!array_key_exists($key, $query) || $query[$key] === null) {
            return null;
        }
        if (!is_string($query[$key])) {
            Response::json(['error' => $errorMessage], 400, self::NO_STORE);
        }
        $trimmed = trim($query[$key]);
        if ($trimmed === '') {
            return null;
        }
        if (
            preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $trimmed, $m) !== 1
            || !checkdate((int) $m[2], (int) $m[3], (int) $m[1])
        ) {
            Response::json(['error' => $errorMessage], 400, self::NO_STORE);
        }
        return $trimmed;
    }

    /**
     * สร้างเงื่อนไข WHERE สำหรับคอลัมน์ชนิด DATE (visit_date / view_date)
     *
     * @param array{from: ?string, to: ?string, from_dt: ?string, to_exclusive_dt: ?string} $range
     * @return array{0: string, 1: array<string, string>}
     */
    private static function dateColumnWhere(string $column, array $range, string $prefix): array
    {
        $clauses = [];
        $params = [];
        if ($range['from'] !== null) {
            $clauses[] = "{$column} >= :{$prefix}_from";
            $params[":{$prefix}_from"] = $range['from'];
        }
        if ($range['to'] !== null) {
            $clauses[] = "{$column} <= :{$prefix}_to";
            $params[":{$prefix}_to"] = $range['to'];
        }
        $whereSql = $clauses === [] ? '' : 'WHERE ' . implode(' AND ', $clauses);
        return [$whereSql, $params];
    }

    /**
     * สร้างเงื่อนไข WHERE สำหรับคอลัมน์ชนิด DATETIME (created_at) โดยใช้ช่วง index-friendly
     *
     * @param array{from: ?string, to: ?string, from_dt: ?string, to_exclusive_dt: ?string} $range
     * @return array{0: string, 1: array<string, string>}
     */
    private static function dateTimeColumnWhere(string $column, array $range, string $prefix): array
    {
        $clauses = [];
        $params = [];
        if ($range['from_dt'] !== null) {
            $clauses[] = "{$column} >= :{$prefix}_from";
            $params[":{$prefix}_from"] = $range['from_dt'];
        }
        if ($range['to_exclusive_dt'] !== null) {
            $clauses[] = "{$column} < :{$prefix}_to";
            $params[":{$prefix}_to"] = $range['to_exclusive_dt'];
        }
        $whereSql = $clauses === [] ? '' : 'WHERE ' . implode(' AND ', $clauses);
        return [$whereSql, $params];
    }

    /**
     * ดึงข้อมูลสถิติทั้งหมดสำหรับ Dashboard ผู้ดูแล
     *
     * @param array<string, mixed> $query
     * @return array<string, mixed>
     */
    public static function getStats(\PDO $pdo, array $query = []): array
    {
        $range = self::parseDateRange($query);

        // 1. สรุปผู้เข้าชมเว็บไซต์ไม่ซ้ำรายวันในช่วงที่เลือก
        [$svWhere, $svParams] = self::dateColumnWhere('visit_date', $range, 'sv');
        $svSummaryStmt = $pdo->prepare(
            "SELECT COUNT(*) AS total_daily_unique_visits,
                    COUNT(DISTINCT visitor_hash) AS unique_visitors_in_range
             FROM site_visits
             {$svWhere}"
        );
        $svSummaryStmt->execute($svParams);
        $svSummaryRow = $svSummaryStmt->fetch() ?: [];
        $totalDailyUniqueVisits = (int) ($svSummaryRow['total_daily_unique_visits'] ?? 0);
        $uniqueVisitorsInRange = (int) ($svSummaryRow['unique_visitors_in_range'] ?? 0);

        // 2. ผู้เข้าชมไม่ซ้ำวันนี้ (Asia/Bangkok)
        $todayStmt = $pdo->prepare('SELECT COUNT(*) FROM site_visits WHERE visit_date = :today');
        $todayStmt->execute([':today' => date('Y-m-d')]);
        $todayUniqueVisitors = (int) $todayStmt->fetchColumn();

        // 3. ผู้เข้าชมไม่ซ้ำรายวันแยกตามวันที่
        [$dvWhere, $dvParams] = self::dateColumnWhere('visit_date', $range, 'dv');
        $dailyStmt = $pdo->prepare(
            "SELECT visit_date, COUNT(*) AS unique_visitors
             FROM site_visits
             {$dvWhere}
             GROUP BY visit_date
             ORDER BY visit_date ASC"
        );
        $dailyStmt->execute($dvParams);
        /** @var array<string, int> $visitMap */
        $visitMap = [];
        foreach ($dailyStmt->fetchAll() as $row) {
            $visitMap[(string) $row['visit_date']] = (int) $row['unique_visitors'];
        }
        $dailyVisits = self::buildDailyVisitsSeries($visitMap, $range['from'], $range['to']);

        // 4. ยอดเปิดดูสื่อรวมในช่วงที่เลือก
        [$mvWhere, $mvParams] = self::dateColumnWhere('view_date', $range, 'mv');
        $viewsStmt = $pdo->prepare(
            "SELECT COALESCE(SUM(view_count), 0)
             FROM media_views
             {$mvWhere}"
        );
        $viewsStmt->execute($mvParams);
        $totalViews = (int) $viewsStmt->fetchColumn();

        // 5. ยอดดาวน์โหลดและจำนวนสถานศึกษาไม่ซ้ำในช่วงที่เลือก
        [$dlWhere, $dlParams] = self::dateTimeColumnWhere('created_at', $range, 'dl');
        $dlSummaryStmt = $pdo->prepare(
            "SELECT COUNT(*) AS total_downloads,
                    COUNT(DISTINCT school_name) AS total_schools
             FROM download_logs
             {$dlWhere}"
        );
        $dlSummaryStmt->execute($dlParams);
        $dlSummaryRow = $dlSummaryStmt->fetch() ?: [];
        $totalDownloads = (int) ($dlSummaryRow['total_downloads'] ?? 0);
        $totalSchools = (int) ($dlSummaryRow['total_schools'] ?? 0);

        // 6. จำนวนสื่อทั้งหมดและที่เผยแพร่ในคลัง
        $mediaCountStmt = $pdo->prepare(
            "SELECT COUNT(*) AS total_media,
                    COALESCE(SUM(CASE WHEN m.status = 'published' AND s.is_active = 1 THEN 1 ELSE 0 END), 0) AS published_media
             FROM media m
             INNER JOIN subjects s ON s.id = m.subject_id"
        );
        $mediaCountStmt->execute();
        $mediaCountRow = $mediaCountStmt->fetch() ?: [];
        $totalMedia = (int) ($mediaCountRow['total_media'] ?? 0);
        $publishedMedia = (int) ($mediaCountRow['published_media'] ?? 0);

        // 7. ยอดเปิดดูและยอดดาวน์โหลดแยกตามสื่อ (ใช้ derived table แยกเพื่อป้องกันการคูณไขว้)
        [$vWhere, $vParams] = self::dateColumnWhere('view_date', $range, 'v');
        [$dWhere, $dParams] = self::dateTimeColumnWhere('created_at', $range, 'd');
        $mediaStatsStmt = $pdo->prepare(
            "SELECT m.id,
                    m.title,
                    m.slug,
                    m.status,
                    m.subject_id,
                    s.name AS subject_name,
                    COALESCE(v.view_count, 0) AS view_count,
                    COALESCE(d.download_count, 0) AS download_count
             FROM media m
             INNER JOIN subjects s ON s.id = m.subject_id
             LEFT JOIN (
                 SELECT media_id, SUM(view_count) AS view_count
                 FROM media_views
                 {$vWhere}
                 GROUP BY media_id
             ) v ON v.media_id = m.id
             LEFT JOIN (
                 SELECT media_id, COUNT(*) AS download_count
                 FROM download_logs
                 {$dWhere}
                 GROUP BY media_id
             ) d ON d.media_id = m.id
             ORDER BY download_count DESC, view_count DESC, m.id DESC"
        );
        $mediaStatsStmt->execute($vParams + $dParams);
        $mediaStats = array_map(static fn (array $row): array => [
            'id' => (int) $row['id'],
            'title' => (string) $row['title'],
            'slug' => (string) $row['slug'],
            'status' => (string) $row['status'],
            'subject_id' => (int) $row['subject_id'],
            'subject_name' => (string) $row['subject_name'],
            'view_count' => (int) $row['view_count'],
            'download_count' => (int) $row['download_count'],
        ], $mediaStatsStmt->fetchAll());

        // 8. สรุปตามสถานศึกษา (โรงเรียน) สูงสุด 50 อันดับแรก
        [$scWhere, $scParams] = self::dateTimeColumnWhere('created_at', $range, 'sc');
        $schoolStmt = $pdo->prepare(
            "SELECT school_name, COUNT(*) AS download_count
             FROM download_logs
             {$scWhere}
             GROUP BY school_name
             ORDER BY download_count DESC, school_name ASC
             LIMIT 50"
        );
        $schoolStmt->execute($scParams);
        $bySchool = array_map(static fn (array $row): array => [
            'school_name' => (string) $row['school_name'],
            'download_count' => (int) $row['download_count'],
        ], $schoolStmt->fetchAll());

        // 9. สรุปตามช่วงชั้นที่สอน (รวมระดับชั้นที่เปิดใช้ทั้งหมดและที่ถูกซ่อนแต่มีประวัติ)
        [$gWhere, $gParams] = self::dateTimeColumnWhere('dl.created_at', $range, 'g');
        $gradeStmt = $pdo->prepare(
            "SELECT g.id,
                    g.name,
                    g.short_name,
                    g.stage,
                    COALESCE(cnt.download_count, 0) AS download_count
             FROM grade_levels g
             LEFT JOIN (
                 SELECT dlg.grade_level_id, COUNT(*) AS download_count
                 FROM download_log_grades dlg
                 INNER JOIN download_logs dl ON dl.id = dlg.download_log_id
                 {$gWhere}
                 GROUP BY dlg.grade_level_id
             ) cnt ON cnt.grade_level_id = g.id
             WHERE g.is_active = 1 OR COALESCE(cnt.download_count, 0) > 0
             ORDER BY g.sort_order ASC, g.id ASC"
        );
        $gradeStmt->execute($gParams);
        $byGrade = array_map(static fn (array $row): array => [
            'id' => (int) $row['id'],
            'name' => (string) $row['name'],
            'short_name' => (string) $row['short_name'],
            'stage' => (string) $row['stage'],
            'download_count' => (int) $row['download_count'],
        ], $gradeStmt->fetchAll());

        // 10. สรุปตามวิชาที่สนใจ (รวมวิชาที่เปิดใช้ทั้งหมดและที่ถูกซ่อนแต่มีประวัติ)
        [$sWhere, $sParams] = self::dateTimeColumnWhere('created_at', $range, 's');
        $subjectStmt = $pdo->prepare(
            "SELECT s.id,
                    s.name,
                    COALESCE(cnt.download_count, 0) AS download_count
             FROM subjects s
             LEFT JOIN (
                 SELECT interested_subject_id, COUNT(*) AS download_count
                 FROM download_logs
                 {$sWhere}
                 GROUP BY interested_subject_id
             ) cnt ON cnt.interested_subject_id = s.id
             WHERE s.is_active = 1 OR COALESCE(cnt.download_count, 0) > 0
             ORDER BY download_count DESC, s.sort_order ASC, s.id ASC"
        );
        $subjectStmt->execute($sParams);
        $bySubject = array_map(static fn (array $row): array => [
            'id' => (int) $row['id'],
            'name' => (string) $row['name'],
            'download_count' => (int) $row['download_count'],
        ], $subjectStmt->fetchAll());

        return [
            'filters' => [
                'from' => $range['from'],
                'to' => $range['to'],
            ],
            'summary' => [
                'total_daily_unique_visits' => $totalDailyUniqueVisits,
                'unique_visitors_in_range' => $uniqueVisitorsInRange,
                'today_unique_visitors' => $todayUniqueVisitors,
                'total_views' => $totalViews,
                'total_downloads' => $totalDownloads,
                'total_schools' => $totalSchools,
                'total_media' => $totalMedia,
                'published_media' => $publishedMedia,
            ],
            'daily_visits' => $dailyVisits,
            'media_stats' => $mediaStats,
            'by_school' => $bySchool,
            'by_grade' => $byGrade,
            'by_subject' => $bySubject,
        ];
    }

    /**
     * สร้างชุดข้อมูลผู้เข้าชมรายวัน โดยเติมวันที่มียอดเป็น 0 เมื่อช่วงวันที่เหมาะสม
     *
     * @param array<string, int> $visitMap
     * @return array<int, array{date: string, unique_visitors: int}>
     */
    private static function buildDailyVisitsSeries(array $visitMap, ?string $from, ?string $to): array
    {
        if ($from !== null && $to !== null) {
            $startObj = new \DateTimeImmutable($from);
            $endObj = new \DateTimeImmutable($to);
            $spanDays = (int) $startObj->diff($endObj)->days;
            if ($spanDays <= 90) {
                $series = [];
                $cur = $startObj;
                while ($cur <= $endObj) {
                    $d = $cur->format('Y-m-d');
                    $series[] = [
                        'date' => $d,
                        'unique_visitors' => $visitMap[$d] ?? 0,
                    ];
                    $cur = $cur->modify('+1 day');
                }
                return $series;
            }
            $series = [];
            foreach ($visitMap as $date => $count) {
                $series[] = [
                    'date' => $date,
                    'unique_visitors' => $count,
                ];
            }
            return $series;
        }

        if ($visitMap === []) {
            return [];
        }

        $firstKey = (string) array_key_first($visitMap);
        $lastKey = (string) array_key_last($visitMap);
        $startStr = $from ?? $firstKey;
        $endStr = $to ?? $lastKey;

        if ($startStr <= $endStr) {
            $startObj = new \DateTimeImmutable($startStr);
            $endObj = new \DateTimeImmutable($endStr);
            $spanDays = (int) $startObj->diff($endObj)->days;
            if ($spanDays <= 60) {
                $series = [];
                $cur = $startObj;
                while ($cur <= $endObj) {
                    $d = $cur->format('Y-m-d');
                    $series[] = [
                        'date' => $d,
                        'unique_visitors' => $visitMap[$d] ?? 0,
                    ];
                    $cur = $cur->modify('+1 day');
                }
                return $series;
            }
        }

        $series = [];
        foreach ($visitMap as $date => $count) {
            $series[] = [
                'date' => $date,
                'unique_visitors' => $count,
            ];
        }
        if (count($series) > 366) {
            $series = array_slice($series, -366);
        }
        return $series;
    }

    /**
     * ดึงรายการผู้ดาวน์โหลดพร้อมการแบ่งหน้าและกรองช่วงวันที่
     *
     * @param array<string, mixed> $query
     * @return array{items: array<int, array<string, mixed>>, pagination: array<string, int>}
     */
    public static function listDownloads(\PDO $pdo, array $query = []): array
    {
        $range = self::parseDateRange($query);

        $page = 1;
        if (array_key_exists('page', $query) && $query['page'] !== null) {
            if (!is_string($query['page'])) {
                Response::json(['error' => 'หมายเลขหน้าไม่ถูกต้อง'], 400, self::NO_STORE);
            }
            $rawPage = trim($query['page']);
            if ($rawPage !== '') {
                if (!ctype_digit($rawPage) || (int) $rawPage < 1) {
                    Response::json(['error' => 'หมายเลขหน้าไม่ถูกต้อง'], 400, self::NO_STORE);
                }
                $page = (int) $rawPage;
            }
        }

        $perPage = self::DEFAULT_PER_PAGE;
        if (array_key_exists('per_page', $query) && $query['per_page'] !== null) {
            if (!is_string($query['per_page'])) {
                Response::json(['error' => 'จำนวนรายการต่อหน้าไม่ถูกต้อง'], 400, self::NO_STORE);
            }
            $rawPerPage = trim($query['per_page']);
            if ($rawPerPage !== '') {
                if (!ctype_digit($rawPerPage) || (int) $rawPerPage < 1 || (int) $rawPerPage > self::MAX_PER_PAGE) {
                    Response::json(['error' => 'จำนวนรายการต่อหน้าไม่ถูกต้อง'], 400, self::NO_STORE);
                }
                $perPage = (int) $rawPerPage;
            }
        }

        [$countWhere, $countParams] = self::dateTimeColumnWhere('dl.created_at', $range, 'dlc');
        $countStmt = $pdo->prepare(
            "SELECT COUNT(*)
             FROM download_logs dl
             {$countWhere}"
        );
        $countStmt->execute($countParams);
        $total = (int) $countStmt->fetchColumn();
        $totalPages = $total === 0 ? 0 : (int) ceil($total / $perPage);
        $offset = ($page - 1) * $perPage;

        $rows = [];
        if ($total > 0 && $offset < $total) {
            [$listWhere, $listParams] = self::dateTimeColumnWhere('dl.created_at', $range, 'dl');
            $stmt = $pdo->prepare(
                "SELECT dl.id,
                        dl.media_id,
                        m.title AS media_title,
                        m.slug AS media_slug,
                        ms.name AS media_subject_name,
                        dl.file_id,
                        mf.original_name AS file_name,
                        mf.kind AS file_kind,
                        dl.downloader_name,
                        dl.school_name,
                        dl.interested_subject_id,
                        s.name AS interested_subject_name,
                        dl.consent_version,
                        dl.created_at
                 FROM download_logs dl
                 INNER JOIN media m ON m.id = dl.media_id
                 INNER JOIN subjects ms ON ms.id = m.subject_id
                 INNER JOIN media_files mf ON mf.id = dl.file_id
                 INNER JOIN subjects s ON s.id = dl.interested_subject_id
                 {$listWhere}
                 ORDER BY dl.created_at DESC, dl.id DESC
                 LIMIT :limit OFFSET :offset"
            );
            foreach ($listParams as $key => $val) {
                $stmt->bindValue($key, $val, \PDO::PARAM_STR);
            }
            $stmt->bindValue(':limit', $perPage, \PDO::PARAM_INT);
            $stmt->bindValue(':offset', $offset, \PDO::PARAM_INT);
            $stmt->execute();
            $rows = $stmt->fetchAll();
        }

        $logIds = array_map(static fn (array $r): int => (int) $r['id'], $rows);
        $gradesByLog = self::loadGradesByLogIds($pdo, $logIds);

        $items = array_map(static function (array $row) use ($gradesByLog): array {
            $id = (int) $row['id'];
            return [
                'id' => $id,
                'media_id' => (int) $row['media_id'],
                'media_title' => (string) $row['media_title'],
                'media_slug' => (string) $row['media_slug'],
                'media_subject_name' => (string) $row['media_subject_name'],
                'file_id' => (int) $row['file_id'],
                'file_name' => (string) $row['file_name'],
                'file_kind' => (string) $row['file_kind'],
                'downloader_name' => (string) $row['downloader_name'],
                'school_name' => (string) $row['school_name'],
                'interested_subject_id' => (int) $row['interested_subject_id'],
                'interested_subject_name' => (string) $row['interested_subject_name'],
                'grades' => $gradesByLog[$id] ?? [],
                'consent_version' => (string) $row['consent_version'],
                'created_at' => (string) $row['created_at'],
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
     * ป้องกัน CSV Formula Injection (กฎข้อ 12: ค่าที่ขึ้นต้นด้วย = + - @ ให้นำหน้าด้วย ')
     */
    public static function sanitizeCsvCell(string $value): string
    {
        $clean = str_replace("\0", '', $value);
        if ($clean === '') {
            return '';
        }
        if (preg_match('/^(?:[=+\-@\t\r]|[\t\r\n ]+[=+\-@])/u', $clean) === 1) {
            return "'" . $clean;
        }
        return $clean;
    }

    /**
     * เขียนข้อมูล CSV (พร้อม UTF-8 BOM และกันสูตร) ลง stream แบบแบ่งชุดด้วย keyset pagination
     *
     * @param array{from: ?string, to: ?string, from_dt: ?string, to_exclusive_dt: ?string} $range
     * @param resource $stream
     */
    public static function writeCsvStream(\PDO $pdo, array $range, $stream): void
    {
        fwrite($stream, "\xEF\xBB\xBF");

        $headers = [
            'รหัสอ้างอิง',
            'วันเวลาที่ดาวน์โหลด',
            'ชื่อผู้ดาวน์โหลด',
            'สถานศึกษา',
            'วิชาที่สนใจ',
            'ช่วงชั้นที่สอน',
            'ชื่อสื่อการสอน',
            'กลุ่มสาระของสื่อ',
            'ประเภทไฟล์',
            'ชื่อไฟล์',
            'รุ่นคำยินยอม',
        ];
        fputcsv($stream, $headers, ',', '"', '', "\r\n");

        $baseClauses = [];
        $baseParams = [];
        if ($range['from_dt'] !== null) {
            $baseClauses[] = 'dl.created_at >= :dl_from';
            $baseParams[':dl_from'] = $range['from_dt'];
        }
        if ($range['to_exclusive_dt'] !== null) {
            $baseClauses[] = 'dl.created_at < :dl_to';
            $baseParams[':dl_to'] = $range['to_exclusive_dt'];
        }

        $cursorDt = null;
        $cursorId = null;

        while (true) {
            $clauses = $baseClauses;
            if ($cursorDt !== null && $cursorId !== null) {
                $clauses[] = '(dl.created_at < :cursor_dt1 OR (dl.created_at = :cursor_dt2 AND dl.id < :cursor_id))';
            }
            $whereSql = $clauses === [] ? '' : 'WHERE ' . implode(' AND ', $clauses);

            $stmt = $pdo->prepare(
                "SELECT dl.id,
                        dl.created_at,
                        dl.downloader_name,
                        dl.school_name,
                        s.name AS interested_subject_name,
                        m.title AS media_title,
                        ms.name AS media_subject_name,
                        mf.kind AS file_kind,
                        mf.original_name AS file_name,
                        dl.consent_version
                 FROM download_logs dl
                 INNER JOIN media m ON m.id = dl.media_id
                 INNER JOIN subjects ms ON ms.id = m.subject_id
                 INNER JOIN media_files mf ON mf.id = dl.file_id
                 INNER JOIN subjects s ON s.id = dl.interested_subject_id
                 {$whereSql}
                 ORDER BY dl.created_at DESC, dl.id DESC
                 LIMIT :limit"
            );
            foreach ($baseParams as $key => $val) {
                $stmt->bindValue($key, $val, \PDO::PARAM_STR);
            }
            if ($cursorDt !== null && $cursorId !== null) {
                $stmt->bindValue(':cursor_dt1', $cursorDt, \PDO::PARAM_STR);
                $stmt->bindValue(':cursor_dt2', $cursorDt, \PDO::PARAM_STR);
                $stmt->bindValue(':cursor_id', $cursorId, \PDO::PARAM_INT);
            }
            $stmt->bindValue(':limit', self::CSV_BATCH_SIZE, \PDO::PARAM_INT);
            $stmt->execute();
            $rows = $stmt->fetchAll();

            if ($rows === []) {
                break;
            }

            $logIds = array_map(static fn (array $r): int => (int) $r['id'], $rows);
            $gradesByLog = self::loadGradesByLogIds($pdo, $logIds);

            foreach ($rows as $row) {
                $id = (int) $row['id'];
                $grades = $gradesByLog[$id] ?? [];
                $gradeNames = implode(
                    ', ',
                    array_map(static fn (array $g): string => (string) $g['short_name'], $grades)
                );
                $kind = (string) $row['file_kind'];
                $kindLabel = self::KIND_LABELS[$kind] ?? $kind;

                $rawCells = [
                    (string) $id,
                    (string) $row['created_at'],
                    (string) $row['downloader_name'],
                    (string) $row['school_name'],
                    (string) $row['interested_subject_name'],
                    $gradeNames,
                    (string) $row['media_title'],
                    (string) $row['media_subject_name'],
                    $kindLabel,
                    (string) $row['file_name'],
                    (string) $row['consent_version'],
                ];
                $safeCells = array_map([self::class, 'sanitizeCsvCell'], $rawCells);
                fputcsv($stream, $safeCells, ',', '"', '', "\r\n");
            }

            $lastRow = $rows[count($rows) - 1];
            $cursorDt = (string) $lastRow['created_at'];
            $cursorId = (int) $lastRow['id'];

            if (count($rows) < self::CSV_BATCH_SIZE) {
                break;
            }
        }
    }

    /**
     * ส่งออกประวัติการดาวน์โหลดเป็นไฟล์ CSV พร้อม UTF-8 BOM และกันสูตร
     *
     * @param array<string, mixed> $query
     */
    public static function exportDownloadsCsv(\PDO $pdo, array $query = []): never
    {
        $range = self::parseDateRange($query);

        if (session_status() === PHP_SESSION_ACTIVE) {
            session_write_close();
        }

        if ($range['from'] !== null && $range['to'] !== null) {
            $filename = sprintf('downloads-%s_to_%s.csv', $range['from'], $range['to']);
        } elseif ($range['from'] !== null) {
            $filename = sprintf('downloads-from-%s.csv', $range['from']);
        } elseif ($range['to'] !== null) {
            $filename = sprintf('downloads-until-%s.csv', $range['to']);
        } else {
            $filename = sprintf('downloads-%s.csv', date('Y-m-d'));
        }

        http_response_code(200);
        header('Content-Type: text/csv; charset=utf-8');
        header('Content-Disposition: ' . MediaFiles::contentDisposition('attachment', $filename));
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: no-store, no-cache, must-revalidate, private');

        while (ob_get_level() > 0) {
            ob_end_clean();
        }

        $out = fopen('php://output', 'wb');
        if ($out !== false) {
            self::writeCsvStream($pdo, $range, $out);
            fclose($out);
        }
        exit;
    }

    /**
     * โหลดรายการช่วงชั้นของแต่ละ download_log_id (ไม่กรอง is_active เพื่อคงประวัติเดิมครบถ้วน)
     *
     * @param array<int, int> $logIds
     * @return array<int, array<int, array<string, mixed>>>
     */
    private static function loadGradesByLogIds(\PDO $pdo, array $logIds): array
    {
        if ($logIds === []) {
            return [];
        }
        $placeholders = [];
        foreach (array_values($logIds) as $idx => $_) {
            $placeholders[] = ':lg' . $idx;
        }
        $stmt = $pdo->prepare(
            'SELECT dlg.download_log_id, g.id, g.name, g.short_name, g.stage
             FROM download_log_grades dlg
             INNER JOIN grade_levels g ON g.id = dlg.grade_level_id
             WHERE dlg.download_log_id IN (' . implode(', ', $placeholders) . ')
             ORDER BY g.sort_order ASC, g.id ASC'
        );
        foreach (array_values($logIds) as $idx => $logId) {
            $stmt->bindValue(':lg' . $idx, $logId, \PDO::PARAM_INT);
        }
        $stmt->execute();

        $grouped = [];
        foreach ($stmt->fetchAll() as $row) {
            $lid = (int) $row['download_log_id'];
            $grouped[$lid][] = [
                'id' => (int) $row['id'],
                'name' => (string) $row['name'],
                'short_name' => (string) $row['short_name'],
                'stage' => (string) $row['stage'],
            ];
        }
        return $grouped;
    }
}
