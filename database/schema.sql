-- คลังสื่อการเรียนการสอน คณะครุศาสตร์ มรภ.เทพสตรี
-- MySQL 5.7+ / MariaDB 10.3+  (สร้างฐานข้อมูลเปล่าแบบ utf8mb4 ก่อน แล้วนำเข้าไฟล์นี้)

SET NAMES utf8mb4;

CREATE TABLE IF NOT EXISTS admins (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  username       VARCHAR(100) NOT NULL UNIQUE,
  full_name      VARCHAR(150) NOT NULL,
  password_hash  VARCHAR(255) NOT NULL,
  role           ENUM('super_admin','admin') NOT NULL DEFAULT 'admin',
  is_active      TINYINT(1) NOT NULL DEFAULT 1,
  last_login_at  DATETIME NULL,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS login_attempts (
  id            BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  username      VARCHAR(100) NOT NULL,
  ip_hash       CHAR(64) NOT NULL,
  attempted_at  DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_login_user (username, attempted_at),
  KEY idx_login_ip (ip_hash, attempted_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS subjects (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name         VARCHAR(150) NOT NULL UNIQUE,
  description  TEXT NULL,
  sort_order   INT NOT NULL DEFAULT 0,
  is_active    TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS grade_levels (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  name        VARCHAR(100) NOT NULL UNIQUE,
  short_name  VARCHAR(20) NOT NULL UNIQUE,
  stage       ENUM('primary','secondary') NOT NULL DEFAULT 'primary',
  sort_order  INT NOT NULL DEFAULT 0,
  is_active   TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS media (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  subject_id   INT UNSIGNED NOT NULL,
  title        VARCHAR(255) NOT NULL,
  slug         VARCHAR(191) NOT NULL UNIQUE,
  summary      TEXT NULL,
  precautions  TEXT NULL,
  how_to_use   TEXT NULL,
  youtube_url  VARCHAR(500) NULL,
  webapp_url   VARCHAR(500) NULL,
  status       ENUM('draft','published','hidden') NOT NULL DEFAULT 'draft',
  created_by   INT UNSIGNED NULL,
  created_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_media_filter (status, subject_id),
  CONSTRAINT fk_media_subject FOREIGN KEY (subject_id) REFERENCES subjects(id),
  CONSTRAINT fk_media_admin FOREIGN KEY (created_by) REFERENCES admins(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS media_grades (
  media_id        INT UNSIGNED NOT NULL,
  grade_level_id  INT UNSIGNED NOT NULL,
  PRIMARY KEY (media_id, grade_level_id),
  KEY idx_mg_grade (grade_level_id),
  CONSTRAINT fk_mg_media FOREIGN KEY (media_id) REFERENCES media(id) ON DELETE CASCADE,
  CONSTRAINT fk_mg_grade FOREIGN KEY (grade_level_id) REFERENCES grade_levels(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS media_files (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  media_id       INT UNSIGNED NOT NULL,
  kind           ENUM('image','manual','lesson_plan','material') NOT NULL,
  original_name  VARCHAR(255) NOT NULL,
  stored_name    VARCHAR(191) NOT NULL UNIQUE,
  mime_type      VARCHAR(150) NOT NULL,
  size_bytes     BIGINT UNSIGNED NOT NULL,
  sort_order     INT NOT NULL DEFAULT 0,
  is_active      TINYINT(1) NOT NULL DEFAULT 1,
  created_at     DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_files_media (media_id, kind),
  CONSTRAINT fk_files_media FOREIGN KEY (media_id) REFERENCES media(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS download_logs (
  id                     BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  media_id               INT UNSIGNED NOT NULL,
  file_id                INT UNSIGNED NOT NULL,
  downloader_name        VARCHAR(150) NOT NULL,
  school_name            VARCHAR(200) NOT NULL,
  interested_subject_id  INT UNSIGNED NOT NULL,
  consent_version        VARCHAR(20) NOT NULL,
  created_at             DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_dl_media (media_id, created_at),
  KEY idx_dl_date (created_at),
  CONSTRAINT fk_dl_media FOREIGN KEY (media_id) REFERENCES media(id),
  CONSTRAINT fk_dl_file FOREIGN KEY (file_id) REFERENCES media_files(id),
  CONSTRAINT fk_dl_subject FOREIGN KEY (interested_subject_id) REFERENCES subjects(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ผู้ดาวน์โหลดหนึ่งคนอาจสอนหลายชั้น
CREATE TABLE IF NOT EXISTS download_log_grades (
  download_log_id  BIGINT UNSIGNED NOT NULL,
  grade_level_id   INT UNSIGNED NOT NULL,
  PRIMARY KEY (download_log_id, grade_level_id),
  CONSTRAINT fk_dlg_log FOREIGN KEY (download_log_id) REFERENCES download_logs(id) ON DELETE CASCADE,
  CONSTRAINT fk_dlg_grade FOREIGN KEY (grade_level_id) REFERENCES grade_levels(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS download_tokens (
  token_hash       CHAR(64) NOT NULL PRIMARY KEY,
  download_log_id  BIGINT UNSIGNED NOT NULL,
  expires_at       DATETIME NOT NULL,
  used_at          DATETIME NULL,
  KEY idx_token_expiry (expires_at),
  CONSTRAINT fk_token_log FOREIGN KEY (download_log_id) REFERENCES download_logs(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ยอดเปิดดูรายสื่อ รวมเป็นรายวัน
CREATE TABLE IF NOT EXISTS media_views (
  media_id    INT UNSIGNED NOT NULL,
  view_date   DATE NOT NULL,
  view_count  INT UNSIGNED NOT NULL DEFAULT 0,
  PRIMARY KEY (media_id, view_date),
  CONSTRAINT fk_views_media FOREIGN KEY (media_id) REFERENCES media(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ผู้เข้าชมเว็บไซต์ไม่ซ้ำต่อวัน (เก็บเฉพาะค่า hash)
CREATE TABLE IF NOT EXISTS site_visits (
  visit_date    DATE NOT NULL,
  visitor_hash  CHAR(64) NOT NULL,
  PRIMARY KEY (visit_date, visitor_hash)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ข้อมูลเริ่มต้น (นำเข้าซ้ำได้ ไม่เกิดรายการซ้ำ)
INSERT IGNORE INTO subjects (name, description, sort_order) VALUES
('ภาษาไทย', 'การอ่าน การเขียน การฟัง การดูและการพูด หลักการใช้ภาษาไทย วรรณคดีและวรรณกรรม', 1),
('คณิตศาสตร์', 'ปรับปรุงในฉบับ พ.ศ. ๒๕๖๐', 2),
('วิทยาศาสตร์และเทคโนโลยี', 'วิทยาศาสตร์ชีวภาพ วิทยาศาสตร์กายภาพ วิทยาศาสตร์โลกและอวกาศ และเทคโนโลยี', 3),
('สังคมศึกษา ศาสนา และวัฒนธรรม', 'รวมสาระภูมิศาสตร์ฉบับปรับปรุง พ.ศ. ๒๕๖๐', 4),
('สุขศึกษาและพลศึกษา', NULL, 5),
('ศิลปะ', 'ทัศนศิลป์ ดนตรี และนาฏศิลป์', 6),
('การงานอาชีพ', NULL, 7),
('ภาษาต่างประเทศ', 'เช่น ภาษาอังกฤษ', 8),
('วิทยาการคำนวณ', 'หมวดเพิ่มเติมสำหรับสื่อด้านวิทยาการคำนวณ', 9);

INSERT IGNORE INTO grade_levels (name, short_name, stage, sort_order) VALUES
('ประถมศึกษาปีที่ 1', 'ป.1', 'primary', 1),
('ประถมศึกษาปีที่ 2', 'ป.2', 'primary', 2),
('ประถมศึกษาปีที่ 3', 'ป.3', 'primary', 3),
('ประถมศึกษาปีที่ 4', 'ป.4', 'primary', 4),
('ประถมศึกษาปีที่ 5', 'ป.5', 'primary', 5),
('ประถมศึกษาปีที่ 6', 'ป.6', 'primary', 6);
