# คู่มือติดตั้งบนเซิร์ฟเวอร์จริง (WinSCP + phpMyAdmin)

คู่มือนี้ใช้ได้เพียง **อัปโหลดไฟล์ด้วย WinSCP (SFTP/FTPS)** และ **phpMyAdmin** เท่านั้น ไม่ต้องใช้ SSH, Composer, npm หรือ cron บนเซิร์ฟเวอร์

> [!IMPORTANT]
> ไม่พบไฟล์ข้อมูลเซิร์ฟเวอร์แนบมากับงานนี้ คู่มือจึงใช้ **ค่าตัวอย่างในวงเล็บ `‹…›`** แทนค่าจริง
> ให้กรอกตาราง "ข้อมูลเซิร์ฟเวอร์ที่ต้องเตรียม" (ข้อ 0) ด้วยข้อมูลจริง แล้วแทนค่าตามนั้นทุกจุด
> **ห้ามเขียนรหัสผ่านจริงลงไฟล์นี้หรือ commit เข้า repo**

## 0. ข้อมูลเซิร์ฟเวอร์ที่ต้องเตรียม

| รายการ | ค่าของคุณ (กรอกเอง) | หมายเหตุ |
|---|---|---|
| โปรโตคอล / โฮสต์ / พอร์ต | `‹SFTP หรือ FTPS›` / `‹host›` / `‹22 หรือ 21›` | |
| ชื่อผู้ใช้ WinSCP | `‹user›` | |
| โฟลเดอร์บ้านของบัญชี (มี `htdocs/` อยู่) | `‹/home/user›` | ใช้เป็น `‹HOME›` ในคู่มือนี้ |
| พาธเต็ม (absolute) ของ `‹HOME›` บนเซิร์ฟเวอร์ | `‹/home/user›` | ใช้ใส่ใน `.htaccess` ข้อ 4 ถ้าไม่ทราบ ให้ถามผู้ดูแลโฮสต์ หรือดูใน phpMyAdmin/หน้า `phpinfo` ของโฮสต์ |
| โดเมนและโฟลเดอร์ย่อยที่วางเว็บ | `‹https://example.ac.th›` + `‹/teaching-media›` | ใช้เป็น **base path** (ถ้าวางที่รากโดเมนใช้ `/`) |
| URL phpMyAdmin | `‹https://…/phpmyadmin›` | |
| ฐานข้อมูล: ชื่อ / ผู้ใช้ / รหัสผ่าน / host | `‹db›` / `‹dbuser›` / `‹ตั้งเอง›` / `‹localhost›` | |
| เวอร์ชัน PHP และส่วนเสริม | PHP ≥ 8.1, `pdo_mysql`, `fileinfo` | ตรวจจากแผงควบคุมโฮสต์ |
| เวอร์ชันฐานข้อมูล | MySQL ≥ 5.7 หรือ MariaDB ≥ 10.3 | ดูในหน้าแรกของ phpMyAdmin |
| Apache | เปิด `mod_rewrite` (แนะนำ `mod_env`, `mod_headers`) และ `AllowOverride All` | จำเป็นสำหรับ `.htaccess` |

### เช็กลิสต์ก่อนเริ่ม (ถ้าข้อใดไม่ผ่านให้หยุดและสอบถามผู้พัฒนา/ผู้ดูแลโฮสต์)
- [ ] WinSCP เข้าโฟลเดอร์ **เหนือ** `htdocs/` ได้ (เพื่อวาง `‹HOME›/teaching-media-private/` นอก web root)
- [ ] มี phpMyAdmin และสร้าง/มีฐานข้อมูล utf8mb4 ได้
- [ ] PHP ≥ 8.1 และมี `pdo_mysql`, `fileinfo`
- [ ] Apache รองรับ `.htaccess`
- [ ] ค่า `upload_max_filesize` และ `post_max_size` ของ PHP ไม่น้อยกว่า 25 MB (ไฟล์สื่อสูงสุดตาม config)

> [!WARNING]
> ถ้าเข้าโฟลเดอร์เหนือ `htdocs/` ไม่ได้ **อย่าวาง `config.php` หรือ `storage/` ใน htdocs** ให้หยุดและสอบถามก่อนเลือกวิธีอื่น

---

## 1. เตรียมชุดไฟล์บนเครื่องของคุณ

ชุดอัปโหลดอยู่ใน `release/` โครงเหมือนบนเซิร์ฟเวอร์:

```text
release/
├── htdocs/teaching-media-test/      → อัปโหลดไป ‹HOME›/htdocs/‹โฟลเดอร์เว็บ›/
│   ├── .htaccess  index.html  assets/  brand/  fonts/
│   └── api/ (.htaccess, index.php, src/)
└── teaching-media-private/          → อัปโหลดไป ‹HOME›/teaching-media-private/ (นอก htdocs)
    ├── config.example.php
    └── storage/ (.htaccess, index.html)
```

### 1.1 ชุดทดสอบใช้ base path `/teaching-media-test`
ถ้า URL จริงของคุณ **ไม่ใช่** `/teaching-media-test` ให้ build ใหม่บนเครื่องก่อน (ทำบนเครื่องคุณ ไม่ใช่บนเซิร์ฟเวอร์):

```powershell
cd C:\projects\teaching-media\frontend
$env:VITE_BASE_PATH = "/‹โฟลเดอร์เว็บ›/"   # รากโดเมนใช้ "/"
npm run build
```
จากนั้นจัด `release/` ใหม่ให้ได้โครงข้างต้น และแก้ข้อความ `/teaching-media-test` ในสองไฟล์ `.htaccess` (ข้อ 4) ให้เป็น base path จริง

### 1.2 สิ่งที่ **ห้ามอัปโหลด**
`config.php` และ `storage/` ของเครื่องพัฒนา, `database/`, `scripts/`, `frontend/`, `node_modules/`, `.git/`, ไฟล์ `.env*`

### 1.3 สร้างค่าลับ `hmac_secret`
```powershell
php -r "echo bin2hex(random_bytes(32)), PHP_EOL;"
```
เก็บค่าไว้ใช้ในข้อ 3 (อย่าส่งในแชตหรือ commit)

---

## 2. ตั้งค่า WinSCP

1. เปิด WinSCP > **New Session**
2. File protocol: `SFTP` (หรือ `FTP` + Encryption `TLS/SSL Explicit encryption` สำหรับ FTPS)
3. กรอก Host name, Port, User name, Password ตามข้อ 0 > **Login** (ยอมรับ host key/ใบรับรองหลังตรวจว่าตรงกับของโฮสต์)
4. เปิดการแสดงไฟล์ซ่อน เพื่อให้เห็น `.htaccess`: **Options > Preferences > Panels > Show hidden files** (หรือกด `Ctrl+Alt+H`)
5. Transfer settings: **Options > Preferences > Transfer > Default** ตั้ง Transfer mode เป็น `Binary` (หรือ Automatic ที่ไม่แปลงไฟล์ `.php`, `.html`) ห้ามเปิดตัวเลือกแปลง line ending/encoding ที่แก้ไขเนื้อหาไฟล์
6. ฝั่งขวา (เซิร์ฟเวอร์) ไปที่ `‹HOME›` (ระดับที่มี `htdocs/`)

---

## 3. สร้างและตั้งค่าฐานข้อมูล (phpMyAdmin)

### 3.1 สร้างฐานข้อมูล (ถ้ายังไม่มี)
1. เข้า phpMyAdmin > แท็บ **Databases**
2. ช่อง Database name ใส่ `‹db›` และ Collation เลือก `utf8mb4_unicode_ci` > **Create**
   (ผู้ให้บริการบางแห่งสร้างฐานข้อมูลได้จากแผงควบคุมเท่านั้น ให้ใช้ฐานข้อมูลที่ได้รับแทน)

### 3.2 นำเข้า schema
1. คลิกฐานข้อมูล `‹db›` ที่แถบซ้าย
2. แท็บ **Import** > **Choose File** เลือก `database/schema.sql` จากเครื่องคุณ
3. Character set of the file: `utf-8` ; Format: `SQL`
4. เลื่อนลงกด **Import** (หรือ **Go**)
5. ตรวจสอบ: แท็บ **Structure** ต้องมี 12 ตาราง ได้แก่ `admins`, `login_attempts`, `subjects`, `grade_levels`, `media`, `media_grades`, `media_files`, `download_logs`, `download_log_grades`, `download_tokens`, `media_views`, `site_visits`
6. ถ้าไฟล์ใหญ่เกินที่ phpMyAdmin รับ ให้เปิดไฟล์ด้วย Notepad คัดลอกเนื้อหาไปวางที่แท็บ **SQL** แล้วกด **Go**

> `schema.sql` ใช้ `CREATE TABLE IF NOT EXISTS` จึงนำเข้าซ้ำได้โดยไม่ลบข้อมูล แต่ **ไม่ใช้แก้โครงตารางที่มีอยู่แล้ว** การแก้โครงภายหลังทำด้วยไฟล์ใน `database/migrations/` (ข้อ 9)

### 3.3 สร้างผู้ดูแลคนแรก (super_admin)
เซิร์ฟเวอร์รันคำสั่งไม่ได้ จึงสร้างคำสั่ง SQL จากเครื่องของคุณ:

```powershell
cd C:\projects\teaching-media
php scripts/create-admin.php
```
ใส่ข้อมูลตามที่สคริปต์ถาม (รหัสผ่านจะถูกซ่อน) สคริปต์จะพิมพ์คำสั่ง `INSERT` พร้อม `password_hash` ออกมา แล้วทำดังนี้:
1. คัดลอกคำสั่ง SQL ที่พิมพ์ออกมา
2. phpMyAdmin > เลือก `‹db›` > แท็บ **SQL** > วาง > **Go**
3. ตรวจที่ตาราง `admins` ว่ามีแถวใหม่

สคริปต์นี้ไม่เชื่อมฐานข้อมูลและ **ห้ามอัปโหลดขึ้นเซิร์ฟเวอร์** อย่าเก็บคำสั่ง SQL ที่มี hash ไว้ในที่สาธารณะ

---

## 4. เตรียมไฟล์ตั้งค่าบนเครื่อง (ก่อนอัปโหลด)

### 4.1 `config.php`
1. คัดลอก `release/teaching-media-private/config.example.php` เป็น `config.php` **บนเครื่อง** (อยู่นอกโฟลเดอร์ที่ commit)
2. แก้ค่า:

| คีย์ | ค่า |
|---|---|
| `db.host` | `‹localhost›` (ตามที่โฮสต์กำหนด) |
| `db.port` | `3306` |
| `db.name` / `db.user` / `db.pass` | ข้อมูลฐานข้อมูลจริง |
| `security.hmac_secret` | ค่าสุ่มจากข้อ 1.3 |
| `security.allowed_webapp_hosts` | ตามต้องการ (ค่าเริ่มต้น `*.github.io`, `sites.google.com`) |
| `upload.storage_dir` | `‹HOME›/teaching-media-private/storage` (พาธเต็ม) |
| `app.env` | `'production'` (ปิดการแสดง error) |
| `app.base_path` | base path จริง เช่น `'/teaching-media'` หรือ `''` |
| `app.timezone` | `'Asia/Bangkok'` |

3. ตรวจไวยากรณ์: `php -l config.php`

### 4.2 แก้ `.htaccess` ของเว็บ (`htdocs/…/.htaccess`)
แก้ให้ตรงกับเซิร์ฟเวอร์จริง (ใช้ `/` ได้ทั้ง Windows และ Linux):

```apache
SetEnv APP_BASE_PATH "‹/base-path›"
SetEnv TEACHING_MEDIA_CONFIG  "‹HOME›/teaching-media-private/config.php"
SetEnv TEACHING_MEDIA_STORAGE "‹HOME›/teaching-media-private/storage"
RewriteBase ‹/base-path›/
RewriteRule ^ - [E=APP_BASE_PATH:‹/base-path›]
```
และใน `htdocs/…/api/.htaccess`:
```apache
RewriteBase ‹/base-path›/api/
RewriteRule ^ - [E=APP_BASE_PATH:‹/base-path›]
```
ถ้าวางที่รากโดเมน `RewriteBase /` และ `RewriteBase /api/` ตามลำดับ

> `‹HOME›` ในที่นี้ต้องเป็นพาธ **เต็มจริงบนเซิร์ฟเวอร์** ไม่ใช่พาธที่เห็นใน WinSCP (ซึ่งอาจถูก chroot ให้สั้นกว่าจริง)

---

## 5. สำรองไฟล์เดิมก่อนอัปโหลด (ข้ามได้เฉพาะติดตั้งครั้งแรกที่ยังไม่มีไฟล์)

ทำทุกครั้งที่อัปเดต **ก่อน** อัปโหลดทับ ตั้งชื่อด้วยวันที่ เช่น `20261211`

### 5.1 สำรองไฟล์เว็บและ config
1. ในแผงซ้ายของ WinSCP ไปที่ `C:\backup\teaching-media\20261211\` (สร้างโฟลเดอร์ใหม่)
2. ฝั่งเซิร์ฟเวอร์ ลากโฟลเดอร์ `htdocs/‹โฟลเดอร์เว็บ›/` มาที่เครื่อง (โฟลเดอร์ย่อย `web`) — ต้องเห็นไฟล์ `.htaccess` ด้วย
3. ลาก `teaching-media-private/config.php` มาเก็บ
4. ตรวจว่าจำนวนไฟล์ฝั่งเครื่องตรงกับเซิร์ฟเวอร์ (คลิกขวา > Properties)

### 5.2 สำรองไฟล์อัปโหลด `storage/`
1. ลากโฟลเดอร์ `teaching-media-private/storage/` ทั้งชุดมาเก็บที่ `C:\backup\teaching-media\20261211\storage\`
2. ถ้าไฟล์มีมาก ให้ใช้ **Synchronize** (Commands > Synchronize, ทิศ *Local*) เพื่อสำรองเฉพาะส่วนที่ใหม่

### 5.3 สำรองฐานข้อมูล (phpMyAdmin)
1. เลือก `‹db›` > แท็บ **Export**
2. Export method: **Custom** ; Format: `SQL`
3. เลือกทุกตาราง ; ในส่วน Object creation options ติ๊ก **Add DROP TABLE** เฉพาะเมื่อต้องการกู้แบบทับทั้งหมด
4. Output: Save as file ; Character set: `utf-8` ; Compression: `zipped` > **Export**
5. เก็บไฟล์ไว้ที่ `C:\backup\teaching-media\20261211\db.sql.zip`

> ข้อมูลผู้ดาวน์โหลดมีข้อมูลส่วนบุคคล เก็บชุดสำรองไว้ในที่ปลอดภัย ไม่แชร์ และไม่ commit

---

## 6. อัปโหลดไฟล์ด้วย WinSCP

ฝั่งเซิร์ฟเวอร์เริ่มที่ `‹HOME›` ฝั่งเครื่องเริ่มที่ `C:\projects\teaching-media\release\`

| # | ต้นทาง | ปลายทางบนเซิร์ฟเวอร์ | ครั้งแรก | อัปเดต |
|---|---|---|---|---|
| 1 | `teaching-media-private/storage/.htaccess` และ `index.html` | `teaching-media-private/storage/` | อัปโหลด | ข้าม (ห้ามลบไฟล์อัปโหลดเดิม) |
| 2 | `config.php` (ที่แก้แล้วจากข้อ 4.1) | `teaching-media-private/config.php` | อัปโหลด | **ห้ามทับ** |
| 3 | `htdocs/teaching-media-test/` ทั้งโฟลเดอร์ (รวม `.htaccess` 3 ไฟล์) | `htdocs/‹โฟลเดอร์เว็บ›/` | อัปโหลด | อัปโหลดทับ |

ขั้นตอน:
1. สร้างโฟลเดอร์ `teaching-media-private` และ `teaching-media-private/storage` ฝั่งเซิร์ฟเวอร์ (คลิกขวา > New > Directory)
2. อัปโหลดแถว 1 และ 2
3. เข้า `htdocs/` สร้างโฟลเดอร์ `‹โฟลเดอร์เว็บ›` แล้วอัปโหลด **เนื้อหาภายใน** `htdocs/teaching-media-test/` เข้าไป (เมื่อมีคำถามให้ **Overwrite** ได้เฉพาะแถว 3)
4. อัปเดตครั้งถัดไป: ถ้าเปลี่ยนชื่อไฟล์ `assets/` (ชื่อมีรหัสแฮช) ให้ลบไฟล์ `assets/` เก่าที่ไม่ใช้แล้วหลังตรวจว่าเว็บทำงานปกติ
5. ตรวจจำนวน: ใน `htdocs/‹โฟลเดอร์เว็บ›/` มีไฟล์ตามชุดคือ 36 ไฟล์ รวม `.htaccess` 3 ไฟล์ (รากเว็บ, `api/`, `api/src/`)

---

## 7. ตั้งสิทธิ์โฟลเดอร์ `storage/`

PHP ต้องเขียนไฟล์ลง `storage/` ได้ แต่ผู้ใช้ภายนอกต้องเข้าตรงไม่ได้

### 7.1 ตั้งสิทธิ์ใน WinSCP
1. คลิกขวาที่โฟลเดอร์ `teaching-media-private/storage` > **Properties**
2. ในส่วน Permissions ตั้งค่าเป็น `0755` (`rwxr-xr-x`) ก่อน
   - ถ้าทดสอบอัปโหลดในข้อ 8 แล้วเขียนไฟล์ไม่ได้ (Error เกี่ยวกับ storage) ให้เปลี่ยนเป็น `0775` และถ้ายังไม่ได้จึงใช้ `0777` เฉพาะ `storage/` เท่านั้น
3. ติ๊ก **Set group, owner** ตามโฮสต์กำหนด (ถ้ามี) ห้ามติ๊ก *Add X to directories* กับ Recursive แบบที่ทำให้ `config.php` เปลี่ยนสิทธิ์
4. ไฟล์ที่อัปโหลดโดยเว็บจะถูกสร้างโดย PHP เอง ไม่ต้องตั้งสิทธิ์รายไฟล์

### 7.2 สิทธิ์แนะนำ

| พาธ | สิทธิ์ |
|---|---|
| `teaching-media-private/` | `0755` |
| `teaching-media-private/config.php` | `0640` หรือ `0644` (ห้ามเขียนได้โดยผู้อื่น; `0600` ได้ถ้า PHP รันด้วยเจ้าของบัญชี) |
| `teaching-media-private/storage/` | `0755` → `0775` ตามข้อ 7.1 |
| `storage/.htaccess`, `storage/index.html` | `0644` |
| `htdocs/‹โฟลเดอร์เว็บ›/` และโฟลเดอร์ย่อย | `0755` |
| ไฟล์ทั่วไปในเว็บ | `0644` |

### 7.3 ตรวจว่า storage ปลอดภัย
- `teaching-media-private/` ต้องอยู่ **นอก** `htdocs/`
- เปิด `https://‹โดเมน›‹/base-path›/storage/` และ `…/config.php` ต้องได้ **403 หรือ 404** (ไม่มี storage ใต้ htdocs อยู่แล้ว)
- `storage/.htaccess` ปิดการรันสคริปต์เป็นชั้นป้องกันเพิ่ม

---

## 8. ทดสอบหลัง deploy

1. `https://‹โดเมน›‹/base-path›/` โหลดหน้าแรกได้; รีเฟรช `/search`, `/privacy`, `/admin/login` ไม่ได้ 404
2. `…/api/health` ได้ 200 ; `…/api/auth/me` (ยังไม่ล็อกอิน) ได้ 401
3. ล็อกอินผู้ดูแลที่สร้างในข้อ 3.3 สำเร็จ; cookie `tm_sid` เป็น HttpOnly, SameSite=Lax และ Path ตรง base path
4. สร้างสื่อทดลอง (ข้อมูลสมมติ) อัปโหลดภาพและไฟล์ แล้วตรวจว่าไฟล์ปรากฏใน `teaching-media-private/storage/` (ผ่าน WinSCP) ไม่ใช่ใน `htdocs`
5. ดาวน์โหลดผ่านฟอร์มยินยอม ใช้ token ได้ครั้งเดียว; ส่งออก CSV ได้ และเปิดใน Excel ภาษาไทยไม่เพี้ยน
6. ต้องได้ **403/404**: `/storage/`, `/config.php`, `/api/src/Config.php`, `/.htaccess`
7. ลบสื่อทดลองและข้อมูลสมมติออกก่อนเปิดใช้งานจริง

### แก้ปัญหาที่พบบ่อย

| อาการ | สาเหตุ/วิธีแก้ |
|---|---|
| หน้าเว็บขึ้นแต่รีเฟรชแล้ว 404 | `.htaccess` ไม่ถูกอัปโหลด (ไฟล์ซ่อน), `mod_rewrite` ปิด, หรือ `AllowOverride` ไม่ใช่ `All` |
| ไฟล์ CSS/JS 404 หน้าขาว | base path ตอน build ไม่ตรงกับ URL จริง (ข้อ 1.1) |
| API ได้ 500 | `TEACHING_MEDIA_CONFIG` ผิดพาธ, `config.php` ผิดไวยากรณ์, PHP ไม่ถึง 8.1 หรือขาด `pdo_mysql`/`fileinfo` |
| ต่อฐานข้อมูลไม่ได้ | `db.host`/ผู้ใช้/รหัสผ่านผิด หรือผู้ใช้ไม่มีสิทธิ์กับฐานข้อมูลนั้น |
| อัปโหลดไฟล์ไม่ได้ | สิทธิ์ `storage/` (ข้อ 7), `upload_max_filesize`/`post_max_size` ต่ำกว่า 25 MB, `storage_dir` ผิดพาธ |
| ล็อกอินแล้วหลุดทันที | ตั้ง `app.base_path` ไม่ตรง หรือเข้าผ่าน http แทน https (ถ้า cookie ตั้ง Secure) |
| ตัวอักษรไทยเป็น `????` | นำเข้า SQL ด้วย charset ไม่ใช่ utf-8 |

---

## 9. อัปเดตเวอร์ชันภายหลัง

1. สำรองตามข้อ 5 ทั้งไฟล์ storage และฐานข้อมูล
2. อัปโหลดทับเฉพาะ `htdocs/‹โฟลเดอร์เว็บ›/` (ข้อ 6 แถว 3) โดย **ไม่ทับ** `config.php` และ **ไม่ลบ** `storage/`
3. ถ้ามีไฟล์ใหม่ใน `database/migrations/` ให้รันตามลำดับเลข (`001-…sql`, `002-…sql`) ใน phpMyAdmin > แท็บ **SQL** หรือ **Import** ทีละไฟล์ แล้วตรวจผลหลังแต่ละไฟล์ (ต้องขออนุมัติผู้ดูแลระบบก่อนรัน migration ที่เปลี่ยนโครงฐานข้อมูล)
4. ทดสอบตามข้อ 8

## 10. กู้คืนเมื่อมีปัญหา

| ส่วน | วิธีกู้ |
|---|---|
| ไฟล์เว็บ | ใน WinSCP ลบเนื้อหา `htdocs/‹โฟลเดอร์เว็บ›/` ที่มีปัญหา แล้วอัปโหลดจาก `C:\backup\teaching-media\‹วันที่›\web\` กลับไป (ยืนยันว่า `.htaccess` กลับมาด้วย) |
| `config.php` | อัปโหลดไฟล์สำรองกลับไปที่ `teaching-media-private/config.php` |
| `storage/` | อัปโหลดจากชุดสำรองกลับเฉพาะไฟล์ที่หาย (ใช้ Synchronize ทิศ *Remote* โดยเลือก *Synchronize: Files* และไม่ติ๊ก Delete) |
| ฐานข้อมูล | phpMyAdmin > เลือก `‹db›` > **Import** ไฟล์ `db.sql` ที่สำรองไว้ (แตกไฟล์ zip ถ้าจำเป็น) — ถ้าสำรองแบบไม่ใส่ DROP TABLE ให้ลบ/Drop ตารางที่เสียก่อน (ถ้าต้องการกู้ทับ) |

หลังกู้คืนให้ทดสอบตามข้อ 8 ซ้ำ

---

## 11. ความปลอดภัย (ทบทวนก่อนเปิดใช้งาน)
- `config.php` และ `storage/` อยู่นอก web root ; `app.env` เป็น `production`
- ไม่มีไฟล์ติดตั้ง/สคริปต์ตั้งค่า (`scripts/`, `create-admin.php`) ค้างบนเซิร์ฟเวอร์
- `hmac_secret` เป็นค่าสุ่มใหม่ ไม่ใช้ค่าตัวอย่าง
- ใช้ SFTP/FTPS เท่านั้น (ห้าม FTP ธรรมดา) และเปลี่ยนรหัสผ่านโฮสต์/ฐานข้อมูลหากเคยส่งผ่านช่องทางไม่ปลอดภัย
- เปิดเว็บผ่าน HTTPS
- เก็บชุดสำรองในที่ปลอดภัย และไม่ใส่ข้อมูลจริง/รหัสผ่านลงใน repo
