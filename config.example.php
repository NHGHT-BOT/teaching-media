<?php

declare(strict_types=1);

// คัดลอกไฟล์นี้เป็น config.php และใส่ค่าจริง (ห้าม commit config.php)
// บนเซิร์ฟเวอร์จริงให้วาง config.php ไว้นอก web root
return [
    'db' => [
        'host' => '127.0.0.1',
        'port' => 3306,
        'name' => 'teaching_media',
        'user' => 'root',
        'pass' => '',
        'charset' => 'utf8mb4',
    ],
    'security' => [
        // สุ่มด้วย: php -r "echo bin2hex(random_bytes(32));"
        'hmac_secret' => 'change-this-to-a-random-64-char-hex-secret',
        // โดเมนที่อนุญาตสำหรับลิงก์เว็บแอป (webapp_url) รองรับ wildcard เช่น *.github.io
        'allowed_webapp_hosts' => ['*.github.io', 'sites.google.com'],
        // รุ่นของข้อความยินยอมที่บันทึกลง download_logs.consent_version (ยาวไม่เกิน 20 ตัวอักษร)
        'consent_version' => '1.0',
    ],
    'upload' => [
        // โฟลเดอร์เก็บไฟล์อัปโหลด (บนเซิร์ฟเวอร์จริงต้องอยู่นอก web root เช่นเดียวกับ config.php)
        'storage_dir' => __DIR__ . '/storage',
        // ขนาดไฟล์สูงสุดที่อนุญาตให้อัปโหลด (ไบต์)
        'max_image_bytes' => 5 * 1024 * 1024, // 5 MB สำหรับภาพประกอบ
        'max_file_bytes' => 25 * 1024 * 1024, // 25 MB สำหรับเอกสารและไฟล์สื่อ
    ],
    'app' => [
        'env' => 'development', // 'development' หรือ 'production'
        'base_path' => '',      // เช่น '/teaching-media' หากวางในโฟลเดอร์ย่อย
        'timezone' => 'Asia/Bangkok',
    ],
];
