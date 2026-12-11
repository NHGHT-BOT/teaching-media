<?php

declare(strict_types=1);

date_default_timezone_set('Asia/Bangkok');
ini_set('display_errors', '0');
ini_set('display_startup_errors', '0');
error_reporting(E_ALL);

require_once __DIR__ . '/src/Response.php';
require_once __DIR__ . '/src/Config.php';
require_once __DIR__ . '/src/Database.php';
require_once __DIR__ . '/src/Request.php';
require_once __DIR__ . '/src/Auth.php';
require_once __DIR__ . '/src/AdminTaxonomy.php';
require_once __DIR__ . '/src/AdminUsers.php';
require_once __DIR__ . '/src/AdminMedia.php';
require_once __DIR__ . '/src/AdminStats.php';
require_once __DIR__ . '/src/MediaFiles.php';
require_once __DIR__ . '/src/PublicMedia.php';
require_once __DIR__ . '/src/Downloads.php';

use App\AdminMedia;
use App\AdminStats;
use App\AdminTaxonomy;
use App\AdminUsers;
use App\Auth;
use App\Config;
use App\Database;
use App\Downloads;
use App\MediaFiles;
use App\PublicMedia;
use App\Request;
use App\Response;

set_exception_handler(static function (Throwable $e): void {
    error_log((string) $e);
    Response::json(['error' => 'Internal server error'], 500);
});

$method = strtoupper($_SERVER['REQUEST_METHOD'] ?? 'GET');
$path = (string) (parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');

$basePath = Config::basePath();
if ($basePath !== '') {
    if ($path === $basePath) {
        $path = '/';
    } elseif (str_starts_with($path, $basePath . '/')) {
        $path = substr($path, strlen($basePath));
    }
}

if ($path === '/api/health') {
    if ($method === 'GET') {
        Response::json([
            'status' => 'ok',
            'service' => 'teaching-media-api',
            'time' => date(DATE_ATOM),
        ]);
    }
    Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'GET']);
}

if ($path === '/api/subjects') {
    if ($method !== 'GET') {
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'GET']);
    }
    $pdo = Database::connection();
    $stmt = $pdo->prepare(
        'SELECT id, name, description, sort_order
         FROM subjects
         WHERE is_active = :is_active
         ORDER BY sort_order ASC, id ASC'
    );
    $stmt->execute([':is_active' => 1]);
    $rows = $stmt->fetchAll();
    $items = array_map(static fn (array $row): array => [
        'id' => (int) $row['id'],
        'name' => (string) $row['name'],
        'description' => $row['description'] !== null ? (string) $row['description'] : null,
        'sort_order' => (int) $row['sort_order'],
    ], $rows);
    Response::json(['items' => $items]);
}

if ($path === '/api/grades') {
    if ($method !== 'GET') {
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'GET']);
    }
    Response::json(['items' => AdminTaxonomy::publicGrades(Database::connection())]);
}

if ($path === '/api/media') {
    if ($method !== 'GET') {
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'GET']);
    }
    Response::json(PublicMedia::listMedia(Database::connection(), $_GET));
}

if (str_starts_with($path, '/api/media/')) {
    if ($method !== 'GET') {
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'GET']);
    }
    $rawSlug = rawurldecode(substr($path, strlen('/api/media/')));
    Response::json(
        PublicMedia::getMediaBySlug(Database::connection(), $rawSlug),
        200,
        ['Cache-Control' => 'no-store']
    );
}

if ($path === '/api/visits') {
    if ($method !== 'POST') {
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'POST']);
    }
    Response::json(
        PublicMedia::recordSiteVisit(Database::connection()),
        200,
        ['Cache-Control' => 'no-store']
    );
}

if (preg_match('#^/api/images/([1-9][0-9]*)$#', $path, $matches) === 1) {
    if (!in_array($method, ['GET', 'HEAD'], true)) {
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'GET, HEAD']);
    }
    MediaFiles::servePublicImage(Database::connection(), (int) $matches[1], $method);
}

if ($path === '/api/downloads') {
    if ($method !== 'POST') {
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'POST', 'Cache-Control' => 'no-store']);
    }
    Response::json(
        Downloads::createDownload(Database::connection(), Request::jsonBody()),
        201,
        ['Cache-Control' => 'no-store']
    );
}

if (str_starts_with($path, '/api/files/')) {
    if (!in_array($method, ['GET', 'HEAD'], true)) {
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'GET, HEAD', 'Cache-Control' => 'no-store']);
    }
    $rawToken = rawurldecode(substr($path, strlen('/api/files/')));
    Downloads::serveByToken(Database::connection(), $rawToken, $method);
}

if ($path === '/api/auth/login') {
    if ($method !== 'POST') {
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'POST']);
    }
    $body = Request::jsonBody();
    $username = isset($body['username']) && is_string($body['username']) ? $body['username'] : '';
    $password = isset($body['password']) && is_string($body['password']) ? $body['password'] : '';
    $result = Auth::login(Database::connection(), $username, $password);
    Response::json($result, 200, ['Cache-Control' => 'no-store']);
}

if ($path === '/api/auth/logout') {
    if ($method !== 'POST') {
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'POST']);
    }
    Auth::requireAdmin(Database::connection());
    Auth::requireCsrf();
    Auth::logout();
    Response::json(['ok' => true], 200, ['Cache-Control' => 'no-store']);
}

if ($path === '/api/auth/me') {
    if ($method !== 'GET') {
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'GET']);
    }
    $admin = Auth::requireAdmin(Database::connection());
    Response::json(['user' => $admin, 'csrf_token' => Auth::csrfToken()], 200, ['Cache-Control' => 'no-store']);
}

if ($path === '/api/admin' || str_starts_with($path, '/api/admin/')) {
    $pdo = Database::connection();
    $currentAdmin = Auth::requireAdmin($pdo);
    if (in_array($method, ['POST', 'PATCH', 'PUT', 'DELETE'], true)) {
        Auth::requireCsrf();
    }

    $noStore = ['Cache-Control' => 'no-store'];

    if ($path === '/api/admin/media') {
        if ($method === 'GET') {
            Response::json([
                'items' => AdminMedia::listMedia($pdo, $_GET),
                'allowed_webapp_hosts' => Config::allowedWebappHosts(),
            ], 200, $noStore);
        }
        if ($method === 'POST') {
            Response::json(
                ['item' => AdminMedia::createMedia($pdo, Request::jsonBody(), (int) $currentAdmin['id'])],
                201,
                $noStore
            );
        }
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'GET, POST'] + $noStore);
    }

    if (preg_match('#^/api/admin/media/([1-9][0-9]*)$#', $path, $matches) === 1) {
        $mediaId = (int) $matches[1];
        if ($method === 'GET') {
            Response::json([
                'item' => AdminMedia::getMedia($pdo, $mediaId),
                'allowed_webapp_hosts' => Config::allowedWebappHosts(),
            ], 200, $noStore);
        }
        if ($method === 'PATCH') {
            Response::json(
                ['item' => AdminMedia::updateMedia($pdo, $mediaId, Request::jsonBody())],
                200,
                $noStore
            );
        }
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'GET, PATCH'] + $noStore);
    }

    if (preg_match('#^/api/admin/media/([1-9][0-9]*)/files$#', $path, $matches) === 1) {
        $mediaId = (int) $matches[1];
        if ($method === 'GET') {
            Response::json([
                'items' => MediaFiles::listFiles($pdo, $mediaId),
                'upload_limits' => MediaFiles::uploadLimits(),
            ], 200, $noStore);
        }
        if ($method === 'POST') {
            Response::json(['item' => MediaFiles::uploadFile($pdo, $mediaId)], 201, $noStore);
        }
        if ($method === 'PATCH') {
            $body = Request::jsonBody();
            $fid = $body['file_id'] ?? null;
            if (!is_int($fid) || $fid <= 0) {
                Response::json(['error' => 'กรุณาระบุไฟล์ที่ต้องการแก้ไข'], 400, $noStore);
            }
            Response::json(['item' => MediaFiles::updateFile($pdo, $mediaId, $fid, $body)], 200, $noStore);
        }
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'GET, POST, PATCH'] + $noStore);
    }

    if (preg_match('#^/api/admin/media/([1-9][0-9]*)/files/([1-9][0-9]*)$#', $path, $matches) === 1) {
        if ($method === 'PATCH') {
            Response::json(
                ['item' => MediaFiles::updateFile($pdo, (int) $matches[1], (int) $matches[2], Request::jsonBody())],
                200,
                $noStore
            );
        }
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'PATCH'] + $noStore);
    }

    if (preg_match('#^/api/admin/media/([1-9][0-9]*)/files/([1-9][0-9]*)/preview$#', $path, $matches) === 1) {
        if (!in_array($method, ['GET', 'HEAD'], true)) {
            Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'GET, HEAD'] + $noStore);
        }
        MediaFiles::serveAdminImagePreview($pdo, (int) $matches[1], (int) $matches[2], $method);
    }

    if ($path === '/api/admin/subjects') {
        if ($method === 'GET') {
            Response::json(['items' => AdminTaxonomy::listSubjects($pdo)], 200, $noStore);
        }
        if ($method === 'POST') {
            Response::json(['item' => AdminTaxonomy::createSubject($pdo, Request::jsonBody())], 201, $noStore);
        }
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'GET, POST'] + $noStore);
    }

    if (preg_match('#^/api/admin/subjects/([1-9][0-9]*)$#', $path, $matches) === 1) {
        if ($method === 'PATCH') {
            Response::json(
                ['item' => AdminTaxonomy::updateSubject($pdo, (int) $matches[1], Request::jsonBody())],
                200,
                $noStore
            );
        }
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'PATCH'] + $noStore);
    }

    if ($path === '/api/admin/grades') {
        if ($method === 'GET') {
            Response::json(['items' => AdminTaxonomy::listGrades($pdo)], 200, $noStore);
        }
        if ($method === 'POST') {
            Response::json(['item' => AdminTaxonomy::createGrade($pdo, Request::jsonBody())], 201, $noStore);
        }
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'GET, POST'] + $noStore);
    }

    if (preg_match('#^/api/admin/grades/([1-9][0-9]*)$#', $path, $matches) === 1) {
        if ($method === 'PATCH') {
            Response::json(
                ['item' => AdminTaxonomy::updateGrade($pdo, (int) $matches[1], Request::jsonBody())],
                200,
                $noStore
            );
        }
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'PATCH'] + $noStore);
    }

    if ($path === '/api/admin/stats') {
        if ($method === 'GET') {
            Response::json(AdminStats::getStats($pdo, $_GET), 200, $noStore);
        }
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'GET'] + $noStore);
    }

    if ($path === '/api/admin/downloads') {
        if ($method === 'GET') {
            Response::json(AdminStats::listDownloads($pdo, $_GET), 200, $noStore);
        }
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'GET'] + $noStore);
    }

    if ($path === '/api/admin/downloads.csv') {
        if ($method === 'GET') {
            AdminStats::exportDownloadsCsv($pdo, $_GET);
        }
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'GET'] + $noStore);
    }

    if ($path === '/api/admin/users') {
        Auth::requireAdmin($pdo, ['super_admin']);
        if ($method === 'GET') {
            Response::json(['items' => AdminUsers::listUsers($pdo)], 200, $noStore);
        }
        if ($method === 'POST') {
            Response::json(['item' => AdminUsers::createUser($pdo, Request::jsonBody())], 201, $noStore);
        }
        if ($method === 'PATCH') {
            $body = Request::jsonBody();
            $uid = $body['id'] ?? ($body['user_id'] ?? null);
            if (!is_int($uid) || $uid <= 0) {
                Response::json(['error' => 'กรุณาระบุผู้ดูแลที่ต้องการแก้ไข'], 400, $noStore);
            }
            unset($body['id'], $body['user_id']);
            Response::json(['item' => AdminUsers::updateUser($pdo, $uid, $body)], 200, $noStore);
        }
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'GET, POST, PATCH'] + $noStore);
    }

    if (preg_match('#^/api/admin/users/([1-9][0-9]*)$#', $path, $matches) === 1) {
        Auth::requireAdmin($pdo, ['super_admin']);
        if ($method === 'PATCH') {
            Response::json(
                ['item' => AdminUsers::updateUser($pdo, (int) $matches[1], Request::jsonBody())],
                200,
                $noStore
            );
        }
        Response::json(['error' => 'Method not allowed'], 405, ['Allow' => 'PATCH'] + $noStore);
    }

    Response::json(['error' => 'Not found'], 404, $noStore);
}

Response::json(['error' => 'Not found'], 404);
