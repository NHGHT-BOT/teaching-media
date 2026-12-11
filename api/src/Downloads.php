<?php

declare(strict_types=1);

namespace App;

final class Downloads
{
    private const NO_STORE = ['Cache-Control' => 'no-store'];
    private const DOWNLOADABLE_KINDS = ['manual', 'lesson_plan', 'material'];
    private const TOKEN_TTL_SECONDS = 300;
    private const MAX_GRADE_SELECTION = 50;
    private const ALLOWED_DOWNLOAD_MIMES = [
        'application/pdf',
        'application/zip',
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
        'application/vnd.openxmlformats-officedocument.presentationml.presentation',
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        'text/html',
        'image/jpeg',
        'image/png',
        'image/webp',
    ];

    /**
     * ตรวจฟอร์มความยินยอม บันทึกประวัติการดาวน์โหลด และสร้าง token แบบใช้ครั้งเดียว (หมดอายุใน 5 นาที)
     *
     * @param array<string, mixed> $body
     * @return array{token: string, download_url: string, expires_in: int}
     */
    public static function createDownload(\PDO $pdo, array $body): array
    {
        /** @var array<string, string> $fieldErrors */
        $fieldErrors = [];

        $fileId = $body['file_id'] ?? null;
        if (!is_int($fileId) || $fileId <= 0) {
            $fieldErrors['file_id'] = 'กรุณาระบุไฟล์ที่ต้องการดาวน์โหลด';
        }

        $requestedMediaId = null;
        if (array_key_exists('media_id', $body) && $body['media_id'] !== null) {
            if (!is_int($body['media_id']) || $body['media_id'] <= 0) {
                $fieldErrors['media_id'] = 'รหัสสื่อไม่ถูกต้อง';
            } else {
                $requestedMediaId = $body['media_id'];
            }
        }

        $downloaderName = self::sanitizeRequiredText(
            $body['downloader_name'] ?? null,
            150,
            'กรุณากรอกชื่อผู้ใช้',
            'ชื่อผู้ใช้ต้องยาวไม่เกิน 150 ตัวอักษร',
            'ชื่อผู้ใช้มีอักขระที่ไม่รองรับ',
            $fieldErrors,
            'downloader_name'
        );

        $schoolName = self::sanitizeRequiredText(
            $body['school_name'] ?? null,
            200,
            'กรุณากรอกชื่อสถานศึกษา',
            'ชื่อสถานศึกษาต้องยาวไม่เกิน 200 ตัวอักษร',
            'ชื่อสถานศึกษามีอักขระที่ไม่รองรับ',
            $fieldErrors,
            'school_name'
        );

        $subjectId = $body['interested_subject_id'] ?? null;
        if (!is_int($subjectId) || $subjectId <= 0) {
            $fieldErrors['interested_subject_id'] = 'กรุณาเลือกวิชาที่สนใจ';
        }

        $rawGradeIds = $body['grade_ids'] ?? ($body['grade_level_ids'] ?? null);
        $gradeIds = self::validateGradeIds($rawGradeIds, $fieldErrors);

        if (($body['consent'] ?? null) !== true) {
            $fieldErrors['consent'] = 'กรุณาทำเครื่องหมายยินยอมก่อนดาวน์โหลด';
        }

        if ($fieldErrors !== []) {
            $firstError = reset($fieldErrors);
            Response::json(
                [
                    'error' => is_string($firstError) ? $firstError : 'กรุณาตรวจสอบข้อมูลในแบบฟอร์มให้ครบถ้วน',
                    'field_errors' => $fieldErrors,
                ],
                400,
                self::NO_STORE
            );
        }

        /** @var int $fileId */
        /** @var int $subjectId */
        /** @var string $downloaderName */
        /** @var string $schoolName */

        $fileStmt = $pdo->prepare(
            "SELECT mf.id, mf.media_id, mf.kind, mf.stored_name, mf.original_name, mf.mime_type, mf.size_bytes
             FROM media_files mf
             INNER JOIN media m ON m.id = mf.media_id
             INNER JOIN subjects s ON s.id = m.subject_id
             WHERE mf.id = :file_id
               AND mf.is_active = 1
               AND mf.kind IN ('manual', 'lesson_plan', 'material')
               AND m.status = 'published'
               AND s.is_active = 1
             LIMIT 1"
        );
        $fileStmt->execute([':file_id' => $fileId]);
        $fileRow = $fileStmt->fetch();

        if ($fileRow === false) {
            Response::json(['error' => 'ไม่พบไฟล์ที่ต้องการดาวน์โหลด หรือสื่อไม่ได้เปิดเผยแพร่'], 404, self::NO_STORE);
        }

        $mediaId = (int) $fileRow['media_id'];
        if ($requestedMediaId !== null && $mediaId !== $requestedMediaId) {
            Response::json(['error' => 'ไม่พบไฟล์ที่ต้องการดาวน์โหลด หรือสื่อไม่ได้เปิดเผยแพร่'], 404, self::NO_STORE);
        }

        $storedName = (string) $fileRow['stored_name'];
        $filePath = Config::storageDir() . '/' . $storedName;
        if (preg_match('/^[a-f0-9]{32,64}$/', $storedName) !== 1 || !is_file($filePath) || !is_readable($filePath)) {
            Response::json(['error' => 'ไม่พบไฟล์ในระบบจัดเก็บ'], 404, self::NO_STORE);
        }

        $subStmt = $pdo->prepare('SELECT id FROM subjects WHERE id = :id AND is_active = 1 LIMIT 1');
        $subStmt->execute([':id' => $subjectId]);
        if ($subStmt->fetch() === false) {
            $msg = 'วิชาที่สนใจไม่ถูกต้องหรือไม่ได้เปิดใช้งาน';
            Response::json(
                [
                    'error' => $msg,
                    'field_errors' => ['interested_subject_id' => $msg],
                ],
                400,
                self::NO_STORE
            );
        }

        $placeholders = [];
        foreach ($gradeIds as $idx => $_) {
            $placeholders[] = ':g' . $idx;
        }
        $gradeStmt = $pdo->prepare(
            'SELECT COUNT(*) FROM grade_levels WHERE is_active = 1 AND id IN (' . implode(', ', $placeholders) . ')'
        );
        foreach ($gradeIds as $idx => $gid) {
            $gradeStmt->bindValue(':g' . $idx, $gid, \PDO::PARAM_INT);
        }
        $gradeStmt->execute();
        if ((int) $gradeStmt->fetchColumn() !== count($gradeIds)) {
            $msg = 'ช่วงชั้นที่เลือกไม่ถูกต้องหรือไม่ได้เปิดใช้งาน';
            Response::json(
                [
                    'error' => $msg,
                    'field_errors' => ['grade_ids' => $msg],
                ],
                400,
                self::NO_STORE
            );
        }

        $rawToken = bin2hex(random_bytes(32));
        $tokenHash = hash('sha256', $rawToken);
        $consentVersion = Config::consentVersion();

        $pdo->beginTransaction();
        try {
            $logStmt = $pdo->prepare(
                'INSERT INTO download_logs (
                    media_id, file_id, downloader_name, school_name, interested_subject_id, consent_version, created_at
                 ) VALUES (
                    :media_id, :file_id, :downloader_name, :school_name, :interested_subject_id, :consent_version, NOW()
                 )'
            );
            $logStmt->execute([
                ':media_id' => $mediaId,
                ':file_id' => $fileId,
                ':downloader_name' => $downloaderName,
                ':school_name' => $schoolName,
                ':interested_subject_id' => $subjectId,
                ':consent_version' => $consentVersion,
            ]);
            $logId = (int) $pdo->lastInsertId();

            $dlgStmt = $pdo->prepare(
                'INSERT INTO download_log_grades (download_log_id, grade_level_id)
                 VALUES (:log_id, :grade_id)'
            );
            foreach ($gradeIds as $gid) {
                $dlgStmt->execute([
                    ':log_id' => $logId,
                    ':grade_id' => $gid,
                ]);
            }

            $tokenStmt = $pdo->prepare(
                'INSERT INTO download_tokens (token_hash, download_log_id, expires_at, used_at)
                 VALUES (:token_hash, :log_id, DATE_ADD(NOW(), INTERVAL 5 MINUTE), NULL)'
            );
            $tokenStmt->execute([
                ':token_hash' => $tokenHash,
                ':log_id' => $logId,
            ]);

            $pdo->commit();
        } catch (\Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        return [
            'token' => $rawToken,
            'download_url' => Config::basePath() . '/api/files/' . $rawToken,
            'expires_in' => self::TOKEN_TTL_SECONDS,
        ];
    }

    /**
     * ส่งไฟล์ตาม token แบบใช้ครั้งเดียว (เฉพาะ GET ที่ตัด token; HEAD ตรวจ token และตอบ header โดยไม่ตัด)
     */
    public static function serveByToken(\PDO $pdo, string $rawToken, string $method): never
    {
        if (session_status() === PHP_SESSION_ACTIVE) {
            session_write_close();
        }

        if (preg_match('/^[a-f0-9]{64}$/', $rawToken) !== 1) {
            Response::json(['error' => 'ลิงก์ดาวน์โหลดไม่ถูกต้อง'], 404, self::NO_STORE);
        }

        $tokenHash = hash('sha256', $rawToken);

        $stmt = $pdo->prepare(
            'SELECT dt.used_at,
                    (dt.expires_at > NOW()) AS is_unexpired,
                    mf.kind,
                    mf.original_name,
                    mf.stored_name,
                    mf.mime_type,
                    mf.is_active AS file_is_active,
                    m.status AS media_status,
                    s.is_active AS subject_is_active
             FROM download_tokens dt
             INNER JOIN download_logs dl ON dl.id = dt.download_log_id
             INNER JOIN media_files mf ON mf.id = dl.file_id AND mf.media_id = dl.media_id
             INNER JOIN media m ON m.id = dl.media_id
             INNER JOIN subjects s ON s.id = m.subject_id
             WHERE dt.token_hash = :token_hash
             LIMIT 1'
        );
        $stmt->execute([':token_hash' => $tokenHash]);
        $row = $stmt->fetch();

        if ($row === false) {
            Response::json(['error' => 'ลิงก์ดาวน์โหลดไม่ถูกต้อง'], 404, self::NO_STORE);
        }

        if ($row['used_at'] !== null || (int) $row['is_unexpired'] !== 1) {
            Response::json(
                ['error' => 'ลิงก์ดาวน์โหลดนี้หมดอายุหรือถูกใช้งานไปแล้ว กรุณากรอกแบบฟอร์มดาวน์โหลดใหม่อีกครั้ง'],
                410,
                self::NO_STORE
            );
        }

        if (
            (string) $row['media_status'] !== 'published'
            || (int) $row['subject_is_active'] !== 1
            || (int) $row['file_is_active'] !== 1
            || !in_array((string) $row['kind'], self::DOWNLOADABLE_KINDS, true)
        ) {
            Response::json(
                ['error' => 'ไม่สามารถดาวน์โหลดไฟล์นี้ได้ เนื่องจากสื่อหรือไฟล์ไม่ได้เปิดเผยแพร่แล้ว'],
                404,
                self::NO_STORE
            );
        }

        $storedName = (string) $row['stored_name'];
        $filePath = Config::storageDir() . '/' . $storedName;
        if (preg_match('/^[a-f0-9]{32,64}$/', $storedName) !== 1 || !is_file($filePath) || !is_readable($filePath)) {
            Response::json(['error' => 'ไม่พบไฟล์ในระบบจัดเก็บ'], 404, self::NO_STORE);
        }

        $fileSize = filesize($filePath);
        if ($fileSize === false) {
            Response::json(['error' => 'ไม่สามารถอ่านไฟล์ได้'], 500, self::NO_STORE);
        }

        if ($method === 'GET') {
            $updStmt = $pdo->prepare(
                'UPDATE download_tokens
                 SET used_at = NOW()
                 WHERE token_hash = :token_hash
                   AND used_at IS NULL
                   AND expires_at > NOW()'
            );
            $updStmt->execute([':token_hash' => $tokenHash]);
            if ($updStmt->rowCount() !== 1) {
                Response::json(
                    ['error' => 'ลิงก์ดาวน์โหลดนี้หมดอายุหรือถูกใช้งานไปแล้ว กรุณากรอกแบบฟอร์มดาวน์โหลดใหม่อีกครั้ง'],
                    410,
                    self::NO_STORE
                );
            }
        }

        $rawMime = strtolower(trim((string) $row['mime_type']));
        $mime = in_array($rawMime, self::ALLOWED_DOWNLOAD_MIMES, true) ? $rawMime : 'application/octet-stream';

        http_response_code(200);
        header('Content-Type: ' . $mime);
        header('Content-Length: ' . (string) $fileSize);
        header('Content-Disposition: ' . MediaFiles::contentDisposition('attachment', (string) $row['original_name']));
        header('Accept-Ranges: none');
        header('X-Content-Type-Options: nosniff');
        header('X-Frame-Options: DENY');
        header("Content-Security-Policy: default-src 'none'; sandbox");
        header('Cache-Control: no-store, no-cache, must-revalidate, private');

        if ($method === 'GET') {
            while (ob_get_level() > 0) {
                ob_end_clean();
            }
            readfile($filePath);
        }
        exit;
    }

    /**
     * @param array<string, string> $fieldErrors
     */
    private static function sanitizeRequiredText(
        mixed $value,
        int $maxLength,
        string $emptyError,
        string $tooLongError,
        string $invalidError,
        array &$fieldErrors,
        string $fieldKey
    ): ?string {
        if (!is_string($value) || !mb_check_encoding($value, 'UTF-8')) {
            $fieldErrors[$fieldKey] = $emptyError;
            return null;
        }
        if (preg_match('/[\x00-\x08\x0B\x0C\x0E-\x1F\x7F]/u', $value) === 1) {
            $fieldErrors[$fieldKey] = $invalidError;
            return null;
        }
        $normalized = preg_replace('/[\r\n\t]+/u', ' ', $value) ?? '';
        $trimmed = trim($normalized);
        $len = mb_strlen($trimmed, 'UTF-8');
        if ($len < 1) {
            $fieldErrors[$fieldKey] = $emptyError;
            return null;
        }
        if ($len > $maxLength) {
            $fieldErrors[$fieldKey] = $tooLongError;
            return null;
        }
        return $trimmed;
    }

    /**
     * @param array<string, string> $fieldErrors
     * @return array<int, int>
     */
    private static function validateGradeIds(mixed $value, array &$fieldErrors): array
    {
        if (!is_array($value) || $value === [] || count($value) > self::MAX_GRADE_SELECTION) {
            $fieldErrors['grade_ids'] = 'กรุณาเลือกช่วงชั้นที่สอนอย่างน้อย 1 ชั้น';
            return [];
        }
        $ids = [];
        foreach ($value as $item) {
            if (!is_int($item) || $item <= 0) {
                $fieldErrors['grade_ids'] = 'ช่วงชั้นที่เลือกไม่ถูกต้อง';
                return [];
            }
            $ids[] = $item;
        }
        return array_values(array_unique($ids));
    }
}
