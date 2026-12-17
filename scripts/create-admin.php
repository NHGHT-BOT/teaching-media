<?php

declare(strict_types=1);

// สร้างคำสั่ง SQL สำหรับเพิ่มผู้ดูแลระดับ super_admin — รันบนเครื่องผู้พัฒนาผ่าน command line เท่านั้น ไม่เชื่อมฐานข้อมูล
// วิธีใช้: php scripts/create-admin.php  (สคริปต์จะถามรหัสผ่านตอนรัน และซ่อนตัวอักษรขณะพิมพ์)

if (PHP_SAPI !== 'cli') {
    if (!headers_sent()) {
        http_response_code(403);
        header('Content-Type: text/plain; charset=utf-8');
    }
    echo "Forbidden: CLI only\n";
    exit(1);
}

date_default_timezone_set('Asia/Bangkok');

const HIDE_FAIL_MESSAGE = 'ไม่สามารถซ่อนรหัสผ่านได้ หยุดการทำงานเพื่อความปลอดภัย';
const MIN_PASSWORD_LENGTH = 10;
const MAX_PASSWORD_LENGTH = 200;

function fail(string $message): never
{
    fwrite(STDERR, 'ข้อผิดพลาด: ' . $message . "\n");
    exit(1);
}

// ต้องเป็นเทอร์มินัลแบบโต้ตอบ ไม่เช่นนั้นจะซ่อนรหัสผ่านไม่ได้
if (!function_exists('stream_isatty') || !stream_isatty(STDIN)) {
    fwrite(
        STDERR,
        "ข้อผิดพลาด: ไม่สามารถซ่อนรหัสผ่านในเทอร์มินัลนี้ได้ กรุณารันใน Windows PowerShell หรือ Command Prompt แบบโต้ตอบโดยตรง\n"
    );
    exit(1);
}

function readLinePrompt(string $prompt): string
{
    fwrite(STDERR, $prompt);
    $line = fgets(STDIN);
    if ($line === false) {
        throw new RuntimeException('อ่านข้อมูลจากแป้นพิมพ์ไม่ได้');
    }
    $line = rtrim($line, "\r\n");
    if (
        PHP_OS_FAMILY === 'Windows'
        && !mb_check_encoding($line, 'UTF-8')
        && function_exists('sapi_windows_cp_get')
        && function_exists('sapi_windows_cp_conv')
    ) {
        $converted = sapi_windows_cp_conv(sapi_windows_cp_get('in'), 65001, $line);
        if (is_string($converted)) {
            $line = $converted;
        }
    }
    return $line;
}

function readHiddenPassword(string $prompt): string
{
    if (!function_exists('stream_isatty') || !stream_isatty(STDIN)) {
        throw new RuntimeException(HIDE_FAIL_MESSAGE);
    }
    if (!function_exists('proc_open')) {
        throw new RuntimeException(HIDE_FAIL_MESSAGE);
    }

    fwrite(STDERR, $prompt);

    if (PHP_OS_FAMILY === 'Windows') {
        $psExe = 'powershell.exe';
        $systemRoot = getenv('SystemRoot');
        if (is_string($systemRoot) && $systemRoot !== '') {
            $candidate = $systemRoot . '\\System32\\WindowsPowerShell\\v1.0\\powershell.exe';
            if (is_file($candidate)) {
                $psExe = $candidate;
            }
        }
        $psScript = <<<'PS'
if ([Console]::IsInputRedirected) { exit 2 }
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$sb = [System.Text.StringBuilder]::new()
while ($true) {
    $k = [Console]::ReadKey($true)
    if ($k.Key -eq [ConsoleKey]::Enter) { break }
    if ($k.Key -eq [ConsoleKey]::Backspace) {
        if ($sb.Length -gt 0) { $null = $sb.Remove($sb.Length - 1, 1) }
    } elseif ($k.KeyChar -ne [char]0 -and -not [char]::IsControl($k.KeyChar)) {
        $null = $sb.Append($k.KeyChar)
    }
}
[Console]::Error.WriteLine()
[Console]::Out.Write($sb.ToString())
PS;
        // ส่งเป็น EncodedCommand (UTF-16LE base64) เพื่อเลี่ยงปัญหาเครื่องหมายคำพูด
        $encoded = base64_encode(mb_convert_encoding($psScript, 'UTF-16LE', 'UTF-8'));
        $command = [$psExe, '-NoProfile', '-EncodedCommand', $encoded];
    } else {
        if (!is_executable('/bin/bash')) {
            throw new RuntimeException(HIDE_FAIL_MESSAGE);
        }
        $command = [
            '/bin/bash',
            '-c',
            'IFS= read -r -s pw || exit 1; printf "\n" >&2; printf "%s" "$pw"',
        ];
    }

    $pipes = [];
    $proc = proc_open($command, [0 => STDIN, 1 => ['pipe', 'w'], 2 => STDERR], $pipes);
    if (!is_resource($proc)) {
        throw new RuntimeException(HIDE_FAIL_MESSAGE);
    }
    $output = stream_get_contents($pipes[1]);
    fclose($pipes[1]);
    $code = proc_close($proc);
    if ($code !== 0 || $output === false) {
        throw new RuntimeException(HIDE_FAIL_MESSAGE);
    }
    return $output;
}

function sqlQuote(string $value): string
{
    return "'" . strtr($value, [
        '\\' => '\\\\',
        "'" => "\\'",
    ]) . "'";
}

try {
    $username = trim(readLinePrompt('ชื่อผู้ใช้ (username): '));
    if (preg_match('/^[a-zA-Z0-9._-]{3,100}$/', $username) !== 1) {
        fail('ชื่อผู้ใช้ต้องยาว 3-100 ตัวอักษร และใช้ได้เฉพาะ a-z A-Z 0-9 . _ -');
    }

    $fullName = trim(readLinePrompt('ชื่อ-นามสกุล: '));
    if (
        $fullName === ''
        || !mb_check_encoding($fullName, 'UTF-8')
        || mb_strlen($fullName, 'UTF-8') > 150
        || preg_match('/[\x00-\x1F\x7F]/', $fullName) === 1
    ) {
        fail('ชื่อ-นามสกุลต้องเป็น UTF-8 ที่ถูกต้อง ไม่ว่าง ยาวไม่เกิน 150 ตัวอักษร และไม่มีอักขระควบคุม');
    }

    $password = readHiddenPassword('รหัสผ่าน (อย่างน้อย 10 ตัวอักษร, จะไม่แสดงบนจอ): ');
    if (trim($password) === '' || mb_strlen($password, 'UTF-8') < MIN_PASSWORD_LENGTH) {
        fail('รหัสผ่านต้องยาวอย่างน้อย 10 ตัวอักษร');
    }
    if (mb_strlen($password, 'UTF-8') > MAX_PASSWORD_LENGTH) {
        fail('รหัสผ่านต้องยาวไม่เกิน 200 ตัวอักษร');
    }
    $confirm = readHiddenPassword('ยืนยันรหัสผ่าน: ');
    if (!hash_equals($password, $confirm)) {
        fail('รหัสผ่านทั้งสองครั้งไม่ตรงกัน');
    }

    $hash = password_hash($password, PASSWORD_DEFAULT);
    unset($password, $confirm);

    $sql = sprintf(
        "INSERT INTO admins (username, full_name, password_hash, role, is_active)\nVALUES (%s, %s, %s, 'super_admin', 1);\n",
        sqlQuote($username),
        sqlQuote($fullName),
        sqlQuote($hash)
    );

    fwrite(
        STDERR,
        "\nคัดลอกคำสั่ง SQL ด้านล่างไปรันใน phpMyAdmin (แท็บ SQL ของฐานข้อมูล) และอย่าเก็บคำสั่งที่มี hash นี้ไว้ในที่สาธารณะ:\n\n"
    );
    fwrite(STDOUT, $sql);
} catch (Throwable $e) {
    if ($e->getMessage() !== HIDE_FAIL_MESSAGE) {
        error_log((string) $e);
    }
    fail($e->getMessage() === HIDE_FAIL_MESSAGE ? HIDE_FAIL_MESSAGE : 'เกิดข้อผิดพลาดที่ไม่คาดคิด (ดูรายละเอียดใน error log)');
}
