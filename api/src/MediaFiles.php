<?php

declare(strict_types=1);

namespace App;

final class MediaFiles
{
    private const NO_STORE = ['Cache-Control' => 'no-store'];
    private const KINDS = ['image', 'manual', 'lesson_plan', 'material'];
    private const ALLOWED_EXTENSIONS_BY_KIND = [
        'image' => ['jpg', 'jpeg', 'png', 'webp'],
        'manual' => ['pdf', 'docx', 'pptx', 'xlsx', 'zip'],
        'lesson_plan' => ['pdf', 'docx', 'pptx', 'xlsx', 'zip'],
        'material' => ['pdf', 'docx', 'pptx', 'xlsx', 'zip', 'html', 'jpg', 'jpeg', 'png', 'webp'],
    ];
    private const ALL_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp', 'pdf', 'docx', 'pptx', 'xlsx', 'zip', 'html'];
    private const OOXML = [
        'docx' => ['word/', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'],
        'pptx' => ['ppt/', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
        'xlsx' => ['xl/', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
    ];
    private const MIN_SORT = -99999;
    private const MAX_SORT = 99999;

    /**
     * @return array<string, mixed>
     */
    public static function uploadLimits(): array
    {
        return [
            'max_image_bytes' => Config::maxImageBytes(),
            'max_file_bytes' => Config::maxFileBytes(),
            'allowed_extensions_by_kind' => self::ALLOWED_EXTENSIONS_BY_KIND,
        ];
    }

    private static function assertMediaExists(\PDO $pdo, int $mediaId): void
    {
        $stmt = $pdo->prepare('SELECT id FROM media WHERE id = :id LIMIT 1');
        $stmt->execute([':id' => $mediaId]);
        if ($stmt->fetch() === false) {
            Response::json(['error' => 'ไม่พบสื่อที่ต้องการ'], 404, self::NO_STORE);
        }
    }

    /**
     * @param array<string, mixed> $row
     * @return array<string, mixed>
     */
    private static function formatFile(array $row): array
    {
        return [
            'id' => (int) $row['id'],
            'media_id' => (int) $row['media_id'],
            'kind' => (string) $row['kind'],
            'original_name' => (string) $row['original_name'],
            'mime_type' => (string) $row['mime_type'],
            'size_bytes' => (int) $row['size_bytes'],
            'sort_order' => (int) $row['sort_order'],
            'is_active' => (int) $row['is_active'] === 1,
            'created_at' => (string) $row['created_at'],
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    public static function listFiles(\PDO $pdo, int $mediaId): array
    {
        self::assertMediaExists($pdo, $mediaId);
        $stmt = $pdo->prepare(
            "SELECT id, media_id, kind, original_name, mime_type, size_bytes, sort_order, is_active, created_at
             FROM media_files WHERE media_id = :media_id
             ORDER BY FIELD(kind, 'image', 'manual', 'lesson_plan', 'material'), sort_order ASC, id ASC"
        );
        $stmt->execute([':media_id' => $mediaId]);
        return array_map([self::class, 'formatFile'], $stmt->fetchAll());
    }

    /**
     * @return array<string, mixed>
     */
    private static function findFile(\PDO $pdo, int $mediaId, int $fileId): ?array
    {
        $stmt = $pdo->prepare(
            'SELECT id, media_id, kind, original_name, mime_type, size_bytes, sort_order, is_active, created_at
             FROM media_files WHERE id = :id AND media_id = :media_id LIMIT 1'
        );
        $stmt->execute([':id' => $fileId, ':media_id' => $mediaId]);
        $row = $stmt->fetch();
        return $row === false ? null : self::formatFile($row);
    }

    /**
     * @param array<string, mixed> $body
     * @return array<string, mixed>
     */
    public static function updateFile(\PDO $pdo, int $mediaId, int $fileId, array $body): array
    {
        self::assertMediaExists($pdo, $mediaId);
        if (self::findFile($pdo, $mediaId, $fileId) === null) {
            Response::json(['error' => 'ไม่พบไฟล์ที่ต้องการแก้ไข'], 404, self::NO_STORE);
        }
        $sets = [];
        $params = [':id' => $fileId, ':media_id' => $mediaId];
        if (array_key_exists('sort_order', $body)) {
            $v = $body['sort_order'];
            if (!is_int($v) || $v < self::MIN_SORT || $v > self::MAX_SORT) {
                Response::json(['error' => 'ลำดับต้องเป็นจำนวนเต็มระหว่าง -99999 ถึง 99999'], 400, self::NO_STORE);
            }
            $sets[] = 'sort_order = :sort_order';
            $params[':sort_order'] = $v;
        }
        if (array_key_exists('is_active', $body)) {
            if (!is_bool($body['is_active'])) {
                Response::json(['error' => 'สถานะต้องเป็น true หรือ false'], 400, self::NO_STORE);
            }
            $sets[] = 'is_active = :is_active';
            $params[':is_active'] = $body['is_active'] ? 1 : 0;
        }
        if ($sets === []) {
            Response::json(['error' => 'ไม่มีข้อมูลที่ต้องการแก้ไข'], 400, self::NO_STORE);
        }
        $stmt = $pdo->prepare('UPDATE media_files SET ' . implode(', ', $sets) . ' WHERE id = :id AND media_id = :media_id');
        $stmt->execute($params);
        $updated = self::findFile($pdo, $mediaId, $fileId);
        if ($updated === null) {
            throw new \RuntimeException('Failed to reload file.');
        }
        return $updated;
    }

    /**
     * @return array<string, mixed>
     */
    public static function uploadFile(\PDO $pdo, int $mediaId): array
    {
        self::assertMediaExists($pdo, $mediaId);

        if ($_FILES === [] && $_POST === [] && (int) ($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) {
            Response::json(['error' => 'ไฟล์ที่อัปโหลดมีขนาดใหญ่เกินกำหนดของเซิร์ฟเวอร์'], 413, self::NO_STORE);
        }

        $kind = $_POST['kind'] ?? null;
        if (!is_string($kind) || !in_array($kind, self::KINDS, true)) {
            Response::json(['error' => 'กรุณาระบุประเภทไฟล์ให้ถูกต้อง'], 400, self::NO_STORE);
        }

        $upload = $_FILES['file'] ?? null;
        if (!is_array($upload) || !isset($upload['error']) || !is_int($upload['error'])
            || !isset($upload['tmp_name']) || !is_string($upload['tmp_name'])) {
            Response::json(['error' => 'กรุณาเลือกไฟล์ที่ต้องการอัปโหลด'], 400, self::NO_STORE);
        }
        switch ($upload['error']) {
            case UPLOAD_ERR_OK:
                break;
            case UPLOAD_ERR_INI_SIZE:
            case UPLOAD_ERR_FORM_SIZE:
                Response::json(['error' => 'ไฟล์มีขนาดใหญ่เกินกำหนด'], 413, self::NO_STORE);
            case UPLOAD_ERR_NO_FILE:
                Response::json(['error' => 'กรุณาเลือกไฟล์ที่ต้องการอัปโหลด'], 400, self::NO_STORE);
            case UPLOAD_ERR_PARTIAL:
                Response::json(['error' => 'อัปโหลดไฟล์ไม่สมบูรณ์ กรุณาลองใหม่'], 400, self::NO_STORE);
            default:
                Response::json(['error' => 'เกิดข้อผิดพลาดในการรับไฟล์อัปโหลด'], 500, self::NO_STORE);
        }

        $tmpPath = $upload['tmp_name'];
        if (!is_uploaded_file($tmpPath)) {
            Response::json(['error' => 'ไฟล์อัปโหลดไม่ถูกต้อง'], 400, self::NO_STORE);
        }
        $size = filesize($tmpPath);
        if ($size === false || $size <= 0) {
            Response::json(['error' => 'ไม่สามารถอัปโหลดไฟล์ว่างได้'], 400, self::NO_STORE);
        }
        $maxBytes = $kind === 'image' ? Config::maxImageBytes() : Config::maxFileBytes();
        if ($size > $maxBytes) {
            $mb = rtrim(rtrim(number_format($maxBytes / 1048576, 1, '.', ''), '0'), '.');
            Response::json(['error' => 'ขนาดไฟล์เกินกำหนด (สูงสุด ' . $mb . ' MB)'], 413, self::NO_STORE);
        }

        // ชื่อไฟล์เดิม
        $rawName = (string) ($upload['name'] ?? '');
        if (!mb_check_encoding($rawName, 'UTF-8')) {
            Response::json(['error' => 'ชื่อไฟล์ไม่ถูกต้อง'], 400, self::NO_STORE);
        }
        $clean = preg_replace('#^.*[\\\\/]#u', '', $rawName) ?? '';
        $clean = preg_replace('/[\x00-\x1F\x7F]+/u', '', $clean) ?? '';
        $clean = trim($clean, " \t\n\r\0\x0B.");
        $dot = strrpos($clean, '.');
        if ($dot === false || $dot === 0 || $dot === strlen($clean) - 1) {
            Response::json(['error' => 'ไฟล์ต้องมีชื่อและนามสกุล'], 400, self::NO_STORE);
        }
        $ext = strtolower(substr($clean, $dot + 1));
        $stem = substr($clean, 0, $dot);
        if (!in_array($ext, self::ALL_EXTENSIONS, true)) {
            Response::json(['error' => 'นามสกุลไฟล์ไม่ได้รับอนุญาต (อนุญาต: ' . implode(', ', self::ALL_EXTENSIONS) . ')'], 400, self::NO_STORE);
        }
        if (!in_array($ext, self::ALLOWED_EXTENSIONS_BY_KIND[$kind], true)) {
            if ($ext === 'html') {
                Response::json(['error' => 'ไฟล์ .html อนุญาตเฉพาะหมวดไฟล์สื่อ (material) สำหรับดาวน์โหลดเท่านั้น'], 400, self::NO_STORE);
            }
            Response::json(['error' => 'นามสกุลไฟล์นี้ไม่รองรับในหมวดที่เลือก'], 400, self::NO_STORE);
        }
        $maxStem = 255 - 1 - strlen($ext);
        if (mb_strlen($stem, 'UTF-8') > $maxStem) {
            $stem = mb_substr($stem, 0, $maxStem, 'UTF-8');
        }
        $originalName = $stem . '.' . $ext;

        $mime = self::detectAndVerifyMime($tmpPath, $ext);

        // sort_order
        $sortOrder = null;
        if (isset($_POST['sort_order']) && is_string($_POST['sort_order']) && trim($_POST['sort_order']) !== '') {
            $raw = trim($_POST['sort_order']);
            if (preg_match('/^-?[0-9]{1,6}$/', $raw) !== 1 || (int) $raw < self::MIN_SORT || (int) $raw > self::MAX_SORT) {
                Response::json(['error' => 'ลำดับต้องเป็นจำนวนเต็มระหว่าง -99999 ถึง 99999'], 400, self::NO_STORE);
            }
            $sortOrder = (int) $raw;
        }
        if ($sortOrder === null) {
            $stmt = $pdo->prepare('SELECT COALESCE(MAX(sort_order), 0) + 1 FROM media_files WHERE media_id = :m AND kind = :k');
            $stmt->execute([':m' => $mediaId, ':k' => $kind]);
            $sortOrder = (int) $stmt->fetchColumn();
        }

        $dir = self::ensureStorageDirectory();
        do {
            $storedName = bin2hex(random_bytes(20));
            $dest = $dir . '/' . $storedName;
        } while (file_exists($dest));

        if (!move_uploaded_file($tmpPath, $dest)) {
            throw new \RuntimeException('Failed to move uploaded file.');
        }
        @chmod($dest, 0640);

        try {
            $ins = $pdo->prepare(
                'INSERT INTO media_files (media_id, kind, original_name, stored_name, mime_type, size_bytes, sort_order)
                 VALUES (:media_id, :kind, :original_name, :stored_name, :mime_type, :size_bytes, :sort_order)'
            );
            $ins->execute([
                ':media_id' => $mediaId,
                ':kind' => $kind,
                ':original_name' => $originalName,
                ':stored_name' => $storedName,
                ':mime_type' => $mime,
                ':size_bytes' => $size,
                ':sort_order' => $sortOrder,
            ]);
            $newId = (int) $pdo->lastInsertId();
        } catch (\Throwable $e) {
            @unlink($dest);
            throw $e;
        }

        $item = self::findFile($pdo, $mediaId, $newId);
        if ($item === null) {
            throw new \RuntimeException('Failed to reload uploaded file.');
        }
        return $item;
    }

    private static function ensureStorageDirectory(): string
    {
        $dir = Config::storageDir();
        if (!is_dir($dir) && !mkdir($dir, 0750, true) && !is_dir($dir)) {
            throw new \RuntimeException('Cannot create storage directory.');
        }
        $ht = $dir . '/.htaccess';
        if (!is_file($ht)) {
            file_put_contents(
                $ht,
                "<IfModule mod_authz_core.c>\n    Require all denied\n</IfModule>\n"
                . "<IfModule !mod_authz_core.c>\n    Order deny,allow\n    Deny from all\n</IfModule>\n"
                . "Options -Indexes -ExecCGI\n<IfModule mod_php.c>\n    php_flag engine off\n</IfModule>\n"
            );
        }
        $idx = $dir . '/index.html';
        if (!is_file($idx)) {
            file_put_contents($idx, '');
        }
        return $dir;
    }

    private static function reject(): never
    {
        Response::json(['error' => 'เนื้อหาไฟล์ไม่ตรงกับนามสกุลไฟล์ที่อัปโหลด หรือไฟล์เสียหาย'], 400, self::NO_STORE);
    }

    private static function readHead(string $path, int $len): string
    {
        $data = file_get_contents($path, false, null, 0, $len);
        return $data === false ? '' : $data;
    }

    private static function detectAndVerifyMime(string $path, string $ext): string
    {
        $finfo = new \finfo(FILEINFO_MIME_TYPE);
        $detected = strtolower((string) $finfo->file($path));

        switch ($ext) {
            case 'jpg':
            case 'jpeg':
                $info = @getimagesize($path);
                if ($detected !== 'image/jpeg' || $info === false || $info[2] !== IMAGETYPE_JPEG) {
                    self::reject();
                }
                return 'image/jpeg';
            case 'png':
                $info = @getimagesize($path);
                if ($detected !== 'image/png' || $info === false || $info[2] !== IMAGETYPE_PNG) {
                    self::reject();
                }
                return 'image/png';
            case 'webp':
                $info = @getimagesize($path);
                if ($detected !== 'image/webp' || $info === false || $info[2] !== IMAGETYPE_WEBP) {
                    self::reject();
                }
                return 'image/webp';
            case 'pdf':
                if (!str_starts_with(self::readHead($path, 8), '%PDF-') || $detected !== 'application/pdf') {
                    self::reject();
                }
                return 'application/pdf';
            case 'zip':
                $head = self::readHead($path, 4);
                if (($head !== "PK\x03\x04" && $head !== "PK\x05\x06")
                    || !in_array($detected, ['application/zip', 'application/x-zip-compressed'], true)) {
                    self::reject();
                }
                return 'application/zip';
            case 'docx':
            case 'pptx':
            case 'xlsx':
                [$prefix, $ooxmlMime] = self::OOXML[$ext];
                if (self::readHead($path, 4) !== "PK\x03\x04"
                    || !in_array($detected, [$ooxmlMime, 'application/zip', 'application/x-zip-compressed', 'application/octet-stream'], true)) {
                    self::reject();
                }
                $names = self::zipEntryNames($path);
                $hasTypes = false;
                $hasPrefix = false;
                foreach ($names as $n) {
                    $l = strtolower($n);
                    if ($l === '[content_types].xml') {
                        $hasTypes = true;
                    }
                    if (str_starts_with($l, $prefix)) {
                        $hasPrefix = true;
                    }
                }
                if (!$hasTypes || !$hasPrefix) {
                    self::reject();
                }
                return $ooxmlMime;
            case 'html':
                $sample = self::readHead($path, 65536);
                if (str_contains($sample, "\x00") || preg_match('/<\?(?:php|=)/i', $sample) === 1
                    || str_starts_with($detected, 'text/x-php') || $detected === 'application/x-httpd-php') {
                    self::reject();
                }
                $looksHtml = preg_match('/^(?:\xEF\xBB\xBF)?\s*(?:<!--[\s\S]*?-->\s*)*(?:<!doctype\s+html\b|<html\b)/i', $sample) === 1;
                if (!(in_array($detected, ['text/html', 'application/xhtml+xml'], true)
                    || ($detected === 'text/plain' && $looksHtml))) {
                    self::reject();
                }
                return 'text/html';
        }
        self::reject();
    }

    /**
     * อ่านรายชื่อไฟล์ใน ZIP จาก central directory (ไม่ต้องใช้ ext-zip)
     *
     * @return array<int, string>
     */
    private static function zipEntryNames(string $path): array
    {
        $size = filesize($path);
        $fh = fopen($path, 'rb');
        if ($size === false || $fh === false) {
            self::reject();
        }
        try {
            $tailLen = (int) min($size, 65557);
            fseek($fh, $size - $tailLen);
            $tail = (string) fread($fh, $tailLen);
            $pos = strrpos($tail, "PK\x05\x06");
            if ($pos === false || strlen($tail) < $pos + 22) {
                self::reject();
            }
            $eocd = unpack('vdisk/vcdDisk/ventriesDisk/ventries/VcdSize/VcdOffset', substr($tail, $pos + 4, 16));
            if ($eocd === false || $eocd['cdOffset'] >= $size || $eocd['cdSize'] > 4194304) {
                self::reject();
            }
            fseek($fh, (int) $eocd['cdOffset']);
            $cd = (string) fread($fh, (int) $eocd['cdSize']);
            $names = [];
            $off = 0;
            $len = strlen($cd);
            $count = 0;
            while ($off + 46 <= $len && substr($cd, $off, 4) === "PK\x01\x02" && $count < 10000) {
                $h = unpack('vnameLen/vextraLen/vcommentLen', substr($cd, $off + 28, 6));
                if ($h === false) {
                    break;
                }
                $names[] = substr($cd, $off + 46, (int) $h['nameLen']);
                $off += 46 + (int) $h['nameLen'] + (int) $h['extraLen'] + (int) $h['commentLen'];
                $count++;
            }
            return $names;
        } finally {
            fclose($fh);
        }
    }

    public static function contentDisposition(string $disposition, string $originalName): string
    {
        $name = preg_replace('/[\x00-\x1F\x7F]+/u', '', $originalName) ?? '';
        $ascii = preg_replace('/[^\x20-\x7E]/', '_', $name) ?? '';
        $ascii = str_replace(['"', '\\'], '_', $ascii);
        if (trim($ascii, " _.") === '') {
            $ascii = 'file';
        }
        return sprintf("%s; filename=\"%s\"; filename*=UTF-8''%s", $disposition, $ascii, rawurlencode($name));
    }

    /**
     * @param array<string, mixed> $row
     */
    private static function streamImage(array $row, string $method, string $cache): never
    {
        $stored = (string) $row['stored_name'];
        $mime = (string) $row['mime_type'];
        if (preg_match('/^[a-f0-9]{32,64}$/', $stored) !== 1
            || !in_array($mime, ['image/jpeg', 'image/png', 'image/webp'], true)) {
            Response::json(['error' => 'ไม่พบภาพที่ต้องการ'], 404);
        }
        $file = Config::storageDir() . '/' . $stored;
        if (!is_file($file)) {
            Response::json(['error' => 'ไม่พบภาพที่ต้องการ'], 404);
        }
        if (session_status() === PHP_SESSION_ACTIVE) {
            session_write_close();
        }
        http_response_code(200);
        header('Content-Type: ' . $mime);
        header('Content-Length: ' . (string) filesize($file));
        header('Content-Disposition: ' . self::contentDisposition('inline', (string) $row['original_name']));
        header('X-Content-Type-Options: nosniff');
        header('Cache-Control: ' . $cache);
        if ($method === 'GET') {
            readfile($file);
        }
        exit;
    }

    public static function servePublicImage(\PDO $pdo, int $fileId, string $method): never
    {
        $stmt = $pdo->prepare(
            "SELECT mf.stored_name, mf.mime_type, mf.original_name
             FROM media_files mf
             INNER JOIN media m ON m.id = mf.media_id
             INNER JOIN subjects s ON s.id = m.subject_id
             WHERE mf.id = :id
               AND mf.kind = 'image'
               AND mf.is_active = 1
               AND m.status = 'published'
               AND s.is_active = 1
             LIMIT 1"
        );
        $stmt->execute([':id' => $fileId]);
        $row = $stmt->fetch();
        if ($row === false) {
            Response::json(['error' => 'ไม่พบภาพที่ต้องการ'], 404);
        }
        self::streamImage($row, $method, 'public, max-age=300');
    }

    public static function serveAdminImagePreview(\PDO $pdo, int $mediaId, int $fileId, string $method): never
    {
        $stmt = $pdo->prepare(
            "SELECT stored_name, mime_type, original_name FROM media_files
             WHERE id = :id AND media_id = :media_id AND kind = 'image' LIMIT 1"
        );
        $stmt->execute([':id' => $fileId, ':media_id' => $mediaId]);
        $row = $stmt->fetch();
        if ($row === false) {
            Response::json(['error' => 'ไม่พบภาพที่ต้องการ'], 404, self::NO_STORE);
        }
        self::streamImage($row, $method, 'no-store');
    }
}
