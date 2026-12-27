<?php
declare(strict_types=1);

define('BINERCRAFT_API_BOOTSTRAPPED', true);

$config = require __DIR__ . '/config.php';
date_default_timezone_set((string)($config['timezone'] ?? 'UTC'));
ini_set('display_errors', '0');
error_reporting(E_ALL);
header('Content-Type: application/json; charset=utf-8');
header('Cache-Control: no-store, max-age=0');

$origin = (string)($_SERVER['HTTP_ORIGIN'] ?? '');
$allowedOrigins = $config['allowed_origins'] ?? [];
if ($origin !== '' && in_array($origin, $allowedOrigins, true)) {
    header('Access-Control-Allow-Origin: ' . $origin);
    header('Vary: Origin');
    header('Access-Control-Allow-Headers: Content-Type, Authorization');
    header('Access-Control-Allow-Methods: GET, POST, PATCH, PUT, DELETE, OPTIONS');
}

if (($_SERVER['REQUEST_METHOD'] ?? 'GET') === 'OPTIONS') {
    http_response_code(204);
    exit;
}

function respond($data = null, int $status = 200): void {
    http_response_code($status);
    if ($status === 204) exit;
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    exit;
}
function fail(string $message, int $status = 400, array $extra = []): void {
    respond(array_merge(['error' => $message], $extra), $status);
}
function body(): array {
    $raw = file_get_contents('php://input');
    if (!$raw) return [];
    $data = json_decode($raw, true);
    return is_array($data) ? $data : [];
}
function now_iso(): string { return date('c'); }
function make_id(): string { return bin2hex(random_bytes(16)); }
function db_defaults(array $db): array {
    $defaults = [
        'users' => [], 'products' => [], 'blogPosts' => [], 'blog' => [], 'cart' => [],
        'orders' => [], 'orderItems' => [], 'discounts' => [], 'tickets' => [],
        'applications' => [], 'notifications' => [], 'transactions' => [], 'discordAuthCodes' => [],
        'minecraftLinks' => [], 'minecraftLinkCodes' => [], 'minecraftServers' => [], 'minecraftStats' => [], 'minecraftCommands' => [],
        'siteSettings' => [
            'siteName' => 'BinerCraft', 'supportEmail' => 'support@binercraft.ir',
            'supportHours' => 'هر روز، ۹ تا ۲۳', 'contactText' => 'تیم BinerCraft آماده پاسخ‌گویی به شماست.',
            'serverAddress' => 'play.binercraft.ir', 'announcement' => '',
        ],
        'serverStats' => ['players' => 0, 'stability' => 99.9, 'sales' => 0, 'support' => 0, 'status' => 'online'],
    ];
    foreach ($defaults as $key => $value) {
        if (!isset($db[$key])) $db[$key] = $value;
    }
    if (!$db['blogPosts'] && !empty($db['blog'])) $db['blogPosts'] = $db['blog'];
    if (!$db['blog'] && !empty($db['blogPosts'])) $db['blog'] = $db['blogPosts'];
    return $db;
}

$dataFile = (string)($config['data_file'] ?? (__DIR__ . '/data/db.json'));
$dataDir = dirname($dataFile);
if (!is_dir($dataDir) && !mkdir($dataDir, 0755, true) && !is_dir($dataDir)) fail('Storage directory could not be created', 500);

// Generate the JWT signing secret on the server, never commit it to a public repository.
$authSecret = trim((string)($config['auth_secret'] ?? ''));
if ($authSecret === '') {
    $secretFile = $dataDir . '/.auth-secret';
    $secretHandle = fopen($secretFile, 'c+');
    if (!$secretHandle || !flock($secretHandle, LOCK_EX)) fail('Authentication secret storage is unavailable', 500);
    $storedSecret = trim((string)stream_get_contents($secretHandle));
    if ($storedSecret === '') {
        $storedSecret = bin2hex(random_bytes(64));
        rewind($secretHandle);
        if (!ftruncate($secretHandle, 0) || fwrite($secretHandle, $storedSecret) === false || !fflush($secretHandle)) {
            flock($secretHandle, LOCK_UN); fclose($secretHandle);
            fail('Authentication secret could not be initialized', 500);
        }
        @chmod($secretFile, 0640);
    }
    flock($secretHandle, LOCK_UN);
    fclose($secretHandle);
    $config['auth_secret'] = $storedSecret;
}

$storageDriver = strtolower(trim((string)($config['db_driver'] ?? 'json')));
$pdo = null;
$lock = null;
$dbTableSql = '';

if ($storageDriver === 'mariadb') {
    if (!extension_loaded('pdo_mysql')) {
        fail('PHP pdo_mysql extension is required for MariaDB storage.', 503, ['diagnostic' => 'PDO_MYSQL_MISSING']);
    }

    $dbHost = trim((string)($config['db_host'] ?? 'localhost'));
    $dbPort = max(1, (int)($config['db_port'] ?? 3306));
    $dbName = trim((string)($config['db_name'] ?? ''));
    $dbUser = trim((string)($config['db_user'] ?? ''));
    $dbPass = (string)($config['db_pass'] ?? '');
    $tableName = trim((string)($config['db_table'] ?? 'binercraft_state'));

    if ($dbName === '' || $dbUser === '' || $dbPass === '') {
        fail('MariaDB settings are incomplete. Configure db_name, db_user and db_pass in config.local.php or hosting environment variables.', 503, ['diagnostic' => 'DB_CONFIG_INCOMPLETE']);
    }
    if (!preg_match('/^[A-Za-z0-9_]+$/', $tableName)) {
        fail('Invalid MariaDB table name.', 503, ['diagnostic' => 'DB_TABLE_NAME_INVALID']);
    }
    $dbTableSql = $tableName;
    // Keep row-level write locks only for requests that may change persisted state.
    // Dashboard GET requests are often concurrent and must not serialize behind FOR UPDATE.
    $requestMethod = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
    $requestPath = (string)(parse_url((string)($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH) ?: '/');
    $readOnlyPost = preg_match('~/(?:api/users/login|api/auth/admin/login|api/discounts/apply)/?$~', $requestPath) === 1;
    $isPaymentCallback = str_ends_with($requestPath, '/api/payments/zarinpal/callback');
    $isDiscordCallback = str_ends_with($requestPath, '/api/auth/discord/callback');
    $needsWriteTransaction = in_array($requestMethod, ['PUT', 'PATCH', 'DELETE'], true)
        || ($requestMethod === 'POST' && !$readOnlyPost)
        || ($requestMethod === 'GET' && ($isPaymentCallback || $isDiscordCallback));

    try {
        $dsn = 'mysql:host=' . $dbHost . ';port=' . $dbPort . ';dbname=' . $dbName . ';charset=utf8mb4';
        $pdo = new PDO($dsn, $dbUser, $dbPass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
            PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
            PDO::ATTR_EMULATE_PREPARES => false,
            PDO::ATTR_TIMEOUT => 8,
        ]);

        // Keep the established BinerCraft MariaDB schema: id=1, payload LONGTEXT.
        $pdo->exec("CREATE TABLE IF NOT EXISTS {$dbTableSql} (
            id TINYINT UNSIGNED NOT NULL PRIMARY KEY,
            payload LONGTEXT NOT NULL,
            updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci");

        // Seed the single state row transactionally, then release read requests immediately.
        // Write requests retain the transaction and FOR UPDATE lock until save_db() commits.
        $pdo->beginTransaction();
        $seedStatement = $pdo->prepare("INSERT IGNORE INTO {$dbTableSql} (id, payload) VALUES (1, '{}')");
        $seedStatement->execute();

        if ($seedStatement->rowCount() === 1) {
            $seedData = [];
            $seedPath = is_file($dataFile) ? $dataFile : ($dataDir . '/db.example.json');
            if (is_file($seedPath)) {
                $seedRaw = file_get_contents($seedPath);
                $decodedSeed = is_string($seedRaw) ? json_decode($seedRaw, true) : null;
                if (is_array($decodedSeed)) $seedData = $decodedSeed;
            }

            $db = db_defaults($seedData);
            $seedJson = json_encode($db, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
            if ($seedJson === false) throw new RuntimeException('Could not encode initial MariaDB state');
            $writeSeed = $pdo->prepare("UPDATE {$dbTableSql} SET payload = :payload WHERE id = 1");
            $writeSeed->execute([':payload' => $seedJson]);

            if (!$needsWriteTransaction) $pdo->commit();
        } else {
            if ($needsWriteTransaction) {
                $readState = $pdo->query("SELECT payload FROM {$dbTableSql} WHERE id = 1 FOR UPDATE");
            } else {
                // Read-only endpoints use a plain SELECT so simultaneous dashboard loads do not block each other.
                $pdo->commit();
                $readState = $pdo->query("SELECT payload FROM {$dbTableSql} WHERE id = 1");
            }
            $storedPayload = $readState->fetchColumn();
            if (!is_string($storedPayload)) throw new RuntimeException('MariaDB state row is missing');
            $decodedState = json_decode($storedPayload, true);
            if (!is_array($decodedState)) throw new RuntimeException('MariaDB state payload is invalid JSON');
            $db = db_defaults($decodedState);
        }
    } catch (Throwable $e) {
        if ($pdo instanceof PDO && $pdo->inTransaction()) $pdo->rollBack();

        $sqlState = (string)$e->getCode();
        $driverCode = 0;
        if ($e instanceof PDOException && is_array($e->errorInfo ?? null)) {
            $sqlState = (string)($e->errorInfo[0] ?? $sqlState);
            $driverCode = (int)($e->errorInfo[1] ?? 0);
        }

        $diagnostic = 'DB_INITIALIZATION_FAILED';
        if (in_array($driverCode, [1205, 1213], true)) {
            $diagnostic = 'DB_LOCK_TIMEOUT';
        } elseif ($driverCode === 1045) {
            $diagnostic = 'DB_AUTH_FAILED';
        } elseif (in_array($driverCode, [1044, 1142, 1143], true)) {
            $diagnostic = 'DB_PERMISSION_DENIED';
        } elseif ($driverCode === 1049) {
            $diagnostic = 'DB_DATABASE_NOT_FOUND';
        } elseif (in_array($driverCode, [2002, 2003, 2006], true)) {
            $diagnostic = 'DB_HOST_UNREACHABLE';
        } elseif (in_array($sqlState, ['42S02', '42S22'], true)) {
            $diagnostic = 'DB_SCHEMA_MISMATCH';
        }

        error_log('[BinerCraft API] ' . $diagnostic . ' SQLSTATE=' . $sqlState . ' driverCode=' . $driverCode . ' message=' . $e->getMessage());
        fail('MariaDB connection or storage initialization failed. Check the hosting error log; the diagnostic field identifies the failure class.', 503, ['diagnostic' => $diagnostic]);
    }
} elseif ($storageDriver === 'json') {
    $lock = fopen($dataFile . '.lock', 'c');
    if (!$lock || !flock($lock, LOCK_EX)) fail('Storage is unavailable', 500);
    $rawDb = is_file($dataFile) ? file_get_contents($dataFile) : false;
    $decodedDb = is_string($rawDb) ? json_decode($rawDb, true) : [];
    $db = db_defaults(is_array($decodedDb) ? $decodedDb : []);
} else {
    fail('Unsupported database driver. Use mariadb or json.', 500);
}

$dbDirty = false;
function save_db(): void {
    global $db, $dbDirty, $dataFile, $storageDriver, $pdo, $dbTableSql;
    $encoded = json_encode($db, JSON_PRETTY_PRINT | JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES | JSON_INVALID_UTF8_SUBSTITUTE);
    if ($encoded === false) throw new RuntimeException('Could not encode database');

    if ($storageDriver === 'mariadb') {
        if (!($pdo instanceof PDO)) throw new RuntimeException('MariaDB connection is unavailable');
        if (!$pdo->inTransaction()) $pdo->beginTransaction();
        $statement = $pdo->prepare("UPDATE {$dbTableSql} SET payload = :payload WHERE id = 1");
        $statement->execute([':payload' => $encoded]);
        if ($statement->rowCount() === 0) {
            $check = $pdo->query("SELECT COUNT(*) FROM {$dbTableSql} WHERE id = 1");
            if ((int)$check->fetchColumn() === 0) throw new RuntimeException('MariaDB state row disappeared');
        }
        $pdo->commit();
    } else {
        $tmp = $dataFile . '.tmp';
        if (file_put_contents($tmp, $encoded, LOCK_EX) === false || !rename($tmp, $dataFile)) throw new RuntimeException('Could not save database');
        @chmod($dataFile, 0640);
    }
    $dbDirty = false;
}
register_shutdown_function(function () use (&$lock, &$dbDirty, &$pdo) {
    try {
        if ($dbDirty) save_db();
        elseif ($pdo instanceof PDO && $pdo->inTransaction()) $pdo->commit();
    } catch (Throwable $e) {
        if ($pdo instanceof PDO && $pdo->inTransaction()) $pdo->rollBack();
        error_log('[BinerCraft API] ' . $e->getMessage());
    }
    if (is_resource($lock)) { flock($lock, LOCK_UN); fclose($lock); }
});

function safe_user(?array $user): ?array {
    if (!$user) return null;
    $user['discordLinked'] = trim((string)($user['discordId'] ?? '')) !== '';
    unset($user['password'], $user['passwordHash'], $user['discordId']);
    return $user;
}
function user_index(string $identifier): ?int {
    global $db;
    $needle = strtolower(trim($identifier));
    foreach ($db['users'] as $i => $user) {
        if (strtolower((string)($user['username'] ?? '')) === $needle || strtolower((string)($user['email'] ?? '')) === $needle) return $i;
    }
    return null;
}
function bearer_token(): string {
    $header = (string)($_SERVER['HTTP_AUTHORIZATION'] ?? '');
    if (!$header && function_exists('getallheaders')) {
        $headers = getallheaders();
        $header = (string)($headers['Authorization'] ?? $headers['authorization'] ?? '');
    }
    return str_starts_with($header, 'Bearer ') ? substr($header, 7) : '';
}
function b64url(string $value): string { return rtrim(strtr(base64_encode($value), '+/', '-_'), '='); }
function create_token(array $user): string {
    global $config;
    $head = b64url(json_encode(['alg' => 'HS256', 'typ' => 'JWT']));
    $payload = b64url(json_encode([
        'sub' => (string)$user['id'], 'username' => (string)$user['username'],
        'role' => (string)($user['role'] ?? 'user'),
        'exp' => time() + max(300, (int)($config['token_ttl'] ?? 43200)),
    ]));
    $signature = b64url(hash_hmac('sha256', $head . '.' . $payload, (string)$config['auth_secret'], true));
    return $head . '.' . $payload . '.' . $signature;
}
function current_auth(bool $required = true): ?array {
    global $config;
    $token = bearer_token();
    if ($token === '') { if ($required) fail('Authentication required', 401); return null; }
    $parts = explode('.', $token);
    if (count($parts) !== 3) { if ($required) fail('Authentication required', 401); return null; }
    $expected = b64url(hash_hmac('sha256', $parts[0] . '.' . $parts[1], (string)$config['auth_secret'], true));
    if (!hash_equals($expected, $parts[2])) { if ($required) fail('Authentication required', 401); return null; }
    $payloadJson = base64_decode(strtr($parts[1], '-_', '+/'));
    $payload = $payloadJson ? json_decode($payloadJson, true) : null;
    if (!is_array($payload) || (int)($payload['exp'] ?? 0) <= time()) { if ($required) fail('Authentication required', 401); return null; }
    return $payload;
}
function require_admin(): array {
    global $db;
    $auth = current_auth(true);
    $userIndex = find_record('users', (string)($auth['sub'] ?? ''));
    // Never trust a stale role claim in a JWT after an administrator is demoted.
    if ($userIndex === null || ($db['users'][$userIndex]['role'] ?? '') !== 'admin') {
        fail('Admin access required', 403);
    }
    $auth['role'] = 'admin';
    return $auth;
}
function find_record(string $table, string $id): ?int {
    global $db;
    foreach (($db[$table] ?? []) as $i => $row) if ((string)($row['id'] ?? '') === $id) return $i;
    return null;
}
function add_notification(string $title, string $message, ?string $target = null, string $type = 'info'): void {
    global $db, $dbDirty;
    $db['notifications'][] = [
        'id' => make_id(), 'title' => $title, 'message' => $message, 'type' => $type,
        'targetUserId' => $target, 'read' => false, 'isRead' => false, 'readBy' => [], 'createdAt' => now_iso(),
    ];
    $dbDirty = true;
}
function cart_for_user(string $userId): array {
    global $db;
    $items = [];
    foreach ($db['cart'] as $item) {
        if ((string)($item['userId'] ?? '') !== $userId) continue;
        foreach ($db['products'] as $product) {
            if ((string)($product['id'] ?? '') === (string)($item['productId'] ?? '') && ($product['active'] ?? true) !== false) {
                $items[] = array_merge($product, $item, [
                    'id' => $item['id'], 'cartItemId' => $item['id'],
                    'productId' => $product['id'], 'product' => $product,
                    'quantity' => (int)($item['quantity'] ?? 1),
                ]);
                break;
            }
        }
    }
    return $items;
}
function api_path(): string {
    global $config;
    $path = (string)(parse_url((string)($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH) ?: '/');
    $base = rtrim((string)($config['base_path'] ?? '/bapi'), '/');
    if ($base !== '' && ($path === $base || str_starts_with($path, $base . '/'))) $path = substr($path, strlen($base));
    if ($path === '' || $path === '/index.php') return '/';
    return '/' . trim($path, '/');
}
function route_id(string $pattern, string $path): ?string {
    // All dynamic API routes currently contain exactly one :id-style segment.
    // Match the literal prefix/suffix without constructing a fragile regex.
    $marker = strpos($pattern, ':');
    if ($marker === false) return null;
    $prefix = substr($pattern, 0, $marker);
    $tail = substr($pattern, $marker + 1);
    $slash = strpos($tail, '/');
    $suffix = $slash === false ? '' : substr($tail, $slash);
    if (!str_starts_with($path, $prefix)) return null;
    $value = substr($path, strlen($prefix));
    if ($suffix !== '') {
        if (!str_ends_with($value, $suffix)) return null;
        $value = substr($value, 0, -strlen($suffix));
    }
    if ($value === '' || str_contains($value, '/')) return null;
    return rawurldecode($value);
}
function patch_fields(array &$target, array $source, array $allowed): void {
    foreach ($allowed as $field) if (array_key_exists($field, $source)) $target[$field] = $source[$field];
}

// Bootstrap the configured administrator without shipping a default password.
$adminName = trim((string)($config['admin_username'] ?? ''));
$adminPassword = (string)($config['admin_password'] ?? '');
if ($adminName !== '' && $adminPassword !== '') {
    $idx = user_index($adminName);
    if ($idx === null) {
        $db['users'][] = [
            'id' => make_id(), 'username' => $adminName, 'email' => $adminName . '@binercraft.ir',
            'displayName' => 'مدیر BinerCraft', 'role' => 'admin', 'wallet' => 0, 'avatar' => '',
            'createdAt' => now_iso(), 'passwordHash' => password_hash($adminPassword, PASSWORD_DEFAULT),
        ];
        $dbDirty = true;
    } else {
        $db['users'][$idx]['role'] = 'admin';
        $hash = (string)($db['users'][$idx]['passwordHash'] ?? '');
        if ($hash === '' || !password_verify($adminPassword, $hash)) {
            $db['users'][$idx]['passwordHash'] = password_hash($adminPassword, PASSWORD_DEFAULT);
            $dbDirty = true;
        }
    }
}

$method = strtoupper((string)($_SERVER['REQUEST_METHOD'] ?? 'GET'));
$path = api_path();
$b = body();
$auth = null;

require_once __DIR__ . '/extensions.php';
require_once __DIR__ . '/discord_oauth.php';

if ($method === 'GET' && in_array($path, ['/', '/health', '/api/health'], true)) {
    respond(['status' => 'ok', 'service' => 'BinerCraft PHP API', 'database' => $storageDriver, 'apiPrefix' => (string)$config['base_path'], 'timestamp' => now_iso()]);
}

// Authentication and account management.
if ($method === 'POST' && $path === '/api/users/register') {
    $username = trim((string)($b['username'] ?? ''));
    $email = strtolower(trim((string)($b['email'] ?? '')));
    $password = (string)($b['password'] ?? '');
    if (!preg_match('/^[-_a-zA-Z0-9]{3,32}$/', $username) || strlen($password) < 8 || !filter_var($email, FILTER_VALIDATE_EMAIL)) fail('Invalid registration data');
    if (user_index($username) !== null || user_index($email) !== null) fail('Username or email already exists', 409);
    $user = [
        'id' => make_id(), 'username' => $username, 'email' => $email,
        'displayName' => trim((string)($b['displayName'] ?? $username)), 'role' => 'user',
        'wallet' => 0, 'avatar' => '', 'passwordHash' => password_hash($password, PASSWORD_DEFAULT), 'createdAt' => now_iso(),
    ];
    $db['users'][] = $user; $GLOBALS['dbDirty'] = true;
    $public = safe_user($user);
    respond(['user' => $public, 'token' => create_token($user)], 201);
}
if ($method === 'POST' && $path === '/api/users/login') {
    $identifier = trim((string)($b['identifier'] ?? $b['username'] ?? $b['email'] ?? ''));
    $idx = user_index($identifier);
    if ($idx === null || !password_verify((string)($b['password'] ?? ''), (string)($db['users'][$idx]['passwordHash'] ?? ''))) fail('Invalid username/email or password', 401);
    $user = $db['users'][$idx]; respond(['user' => safe_user($user), 'token' => create_token($user)]);
}
if ($method === 'POST' && $path === '/api/auth/admin/login') {
    $idx = user_index((string)($b['username'] ?? $b['identifier'] ?? ''));
    if ($idx === null || ($db['users'][$idx]['role'] ?? '') !== 'admin' || !password_verify((string)($b['password'] ?? ''), (string)($db['users'][$idx]['passwordHash'] ?? ''))) fail('Invalid admin credentials', 401);
    $user = $db['users'][$idx]; respond(['user' => safe_user($user), 'token' => create_token($user)]);
}
if ($method === 'GET' && $path === '/api/auth/me') {
    $auth = current_auth();
    foreach ($db['users'] as $user) if ((string)$user['id'] === (string)$auth['sub']) respond(['user' => safe_user($user)]);
    fail('User not found', 401);
}
if ($method === 'PATCH' && $path === '/api/account') {
    $auth = current_auth(); $idx = find_record('users', (string)$auth['sub']); if ($idx === null) fail('User not found', 404);
    patch_fields($db['users'][$idx], $b, ['email', 'displayName', 'username', 'avatar']);
    if (array_key_exists('bio', $b)) $db['users'][$idx]['bio'] = mb_substr(trim((string)$b['bio']), 0, 500, 'UTF-8');
    if (array_key_exists('profession', $b)) $db['users'][$idx]['profession'] = mb_substr(trim((string)$b['profession']), 0, 80, 'UTF-8');
    if (!empty($b['password'])) $db['users'][$idx]['passwordHash'] = password_hash((string)$b['password'], PASSWORD_DEFAULT);
    $dbDirty = true; respond(safe_user($db['users'][$idx]));
}

// Public member profile. Only explicitly public fields and published posts are exposed.
if (($publicUsername = route_id('/api/users/:username/profile', $path)) !== null && $method === 'GET') {
    $profileUser = null;
    foreach ($db['users'] as $candidate) {
        if (strcasecmp((string)($candidate['username'] ?? ''), $publicUsername) === 0) {
            $profileUser = $candidate;
            break;
        }
    }
    if ($profileUser === null) fail('User not found', 404);

    $profileUserId = (string)($profileUser['id'] ?? '');
    $profileUsername = (string)($profileUser['username'] ?? '');
    $profileDisplayName = (string)($profileUser['displayName'] ?? $profileUsername);
    $profilePosts = array_values(array_filter($db['blogPosts'], function ($post) use ($profileUserId, $profileUsername, $profileDisplayName) {
        if (($post['published'] ?? true) === false) return false;
        $authorId = (string)($post['authorId'] ?? '');
        if ($authorId !== '') return $authorId === $profileUserId;
        $legacyAuthor = trim((string)($post['author'] ?? ''));
        return $legacyAuthor !== ''
            && (strcasecmp($legacyAuthor, $profileUsername) === 0 || strcasecmp($legacyAuthor, $profileDisplayName) === 0);
    }));
    usort($profilePosts, fn($a, $b) => strcmp((string)($b['createdAt'] ?? $b['date'] ?? ''), (string)($a['createdAt'] ?? $a['date'] ?? '')));

    $postFields = array_flip(['id', 'title', 'summary', 'content', 'author', 'date', 'createdAt', 'category', 'image', 'likes']);
    $profilePosts = array_map(fn($post) => array_intersect_key($post, $postFields), $profilePosts);
    $publicProfile = [
        'username' => $profileUsername,
        'displayName' => $profileDisplayName,
        'role' => (string)($profileUser['role'] ?? 'user'),
        'staffRole' => (string)($profileUser['staffRole'] ?? ''),
        'bio' => (string)($profileUser['bio'] ?? ''),
        'profession' => (string)($profileUser['profession'] ?? $profileUser['prof'] ?? ''),
        'avatar' => (string)($profileUser['avatar'] ?? ''),
        'createdAt' => (string)($profileUser['createdAt'] ?? ''),
    ];
    respond(['user' => $publicProfile, 'posts' => $profilePosts]);
}

// Administrator user management.
if ($method === 'GET' && $path === '/api/users') { require_admin(); respond(array_map('safe_user', $db['users'])); }
if ($method === 'POST' && $path === '/api/users') {
    require_admin(); $username = trim((string)($b['username'] ?? '')); $email = strtolower(trim((string)($b['email'] ?? '')));
    if ($username === '' || user_index($username) !== null || ($email !== '' && user_index($email) !== null)) fail('User already exists', 409);
    $u = ['id' => make_id(), 'username' => $username, 'email' => $email, 'displayName' => trim((string)($b['displayName'] ?? $username)), 'role' => ($b['role'] ?? '') === 'admin' ? 'admin' : 'user', 'wallet' => (float)($b['wallet'] ?? 0), 'avatar' => (string)($b['avatar'] ?? ''), 'createdAt' => now_iso()];
    if (!empty($b['password'])) $u['passwordHash'] = password_hash((string)$b['password'], PASSWORD_DEFAULT);
    $db['users'][] = $u; $dbDirty = true; respond(safe_user($u), 201);
}
if (($id = route_id('/api/users/:id', $path)) !== null && $method === 'PATCH') {
    require_admin(); $idx = find_record('users', $id); if ($idx === null) fail('User not found', 404);
    patch_fields($db['users'][$idx], $b, ['email', 'displayName', 'username', 'avatar', 'wallet']);
    if (isset($b['role'])) $db['users'][$idx]['role'] = $b['role'] === 'admin' ? 'admin' : 'user';
    if (!empty($b['password'])) $db['users'][$idx]['passwordHash'] = password_hash((string)$b['password'], PASSWORD_DEFAULT);
    $dbDirty = true; respond(safe_user($db['users'][$idx]));
}
if (($id = route_id('/api/users/:id', $path)) !== null && $method === 'DELETE') {
    $auth = require_admin(); if ($id === (string)$auth['sub']) fail('You cannot delete your own account', 400);
    $db['users'] = array_values(array_filter($db['users'], fn($u) => (string)$u['id'] !== $id));
    $db['cart'] = array_values(array_filter($db['cart'], fn($x) => (string)($x['userId'] ?? '') !== $id));
    $dbDirty = true; respond(null, 204);
}

// Products, blog, and public settings.
if ($method === 'GET' && $path === '/api/products') respond(array_values(array_filter($db['products'], fn($p) => ($p['active'] ?? true) !== false)));
if ($method === 'GET' && $path === '/api/products/all') { require_admin(); respond($db['products']); }
if ($method === 'POST' && $path === '/api/products') {
    require_admin(); $minecraftTarget = trim((string)($b['minecraftTarget'] ?? 'none')); $minecraftCommand = trim((string)($b['minecraftCommand'] ?? '')); if ($minecraftTarget === '') $minecraftTarget = 'none'; if (!preg_match('/^(none|all|velocity|[A-Za-z0-9._-]{1,48})$/', $minecraftTarget)) fail('Minecraft destination is invalid'); if ($minecraftTarget !== 'none' && !bc_minecraft_valid_command($minecraftCommand)) fail('Minecraft command is invalid'); $p = ['id' => make_id(), 'name' => (string)($b['name'] ?? ''), 'category' => (string)($b['category'] ?? ''), 'price' => (float)($b['price'] ?? 0), 'description' => (string)($b['description'] ?? ''), 'image' => (string)($b['image'] ?? ''), 'minecraftTarget' => $minecraftTarget, 'minecraftCommand' => $minecraftCommand, 'active' => ($b['active'] ?? true) !== false, 'metadata' => $b['metadata'] ?? (object)[], 'createdAt' => now_iso()];
    $db['products'][] = $p; $dbDirty = true; respond($p, 201);
}
if (($id = route_id('/api/products/:id', $path)) !== null && $method === 'PATCH') {
    require_admin(); $idx = find_record('products', $id); if ($idx === null) fail('Product not found', 404);
    if (isset($b['minecraftTarget'])) { $target = trim((string)$b['minecraftTarget']); if (!preg_match('/^(none|all|velocity|[A-Za-z0-9._-]{1,48})$/', $target)) fail('Minecraft destination is invalid'); $db['products'][$idx]['minecraftTarget'] = $target; }
    if (isset($b['minecraftCommand'])) { $command = trim((string)$b['minecraftCommand']); $targetNow = trim((string)($b['minecraftTarget'] ?? $db['products'][$idx]['minecraftTarget'] ?? 'none')); if ($targetNow !== 'none' && !bc_minecraft_valid_command($command)) fail('Minecraft command is invalid'); $db['products'][$idx]['minecraftCommand'] = $command; }
    patch_fields($db['products'][$idx], $b, ['name', 'category', 'description', 'image', 'price', 'active', 'metadata']);
    $dbDirty = true; respond($db['products'][$idx]);
}
if (($id = route_id('/api/products/:id', $path)) !== null && $method === 'DELETE') {
    require_admin(); $db['products'] = array_values(array_filter($db['products'], fn($x) => (string)$x['id'] !== $id));
    $db['cart'] = array_values(array_filter($db['cart'], fn($x) => (string)($x['productId'] ?? '') !== $id)); $dbDirty = true; respond(null, 204);
}
if ($method === 'GET' && $path === '/api/blog') respond(array_values(array_filter($db['blogPosts'], fn($p) => ($p['published'] ?? true) !== false)));
if ($method === 'POST' && $path === '/api/blog') {
    $auth = current_auth(); $p = ['id' => make_id(), 'title' => (string)($b['title'] ?? ''), 'summary' => (string)($b['summary'] ?? ''), 'content' => (string)($b['content'] ?? ''), 'author' => (string)($b['author'] ?? $auth['username']), 'authorId' => $auth['sub'], 'date' => $b['date'] ?? date('Y-m-d'), 'likes' => (int)($b['likes'] ?? 0), 'comments' => is_array($b['comments'] ?? null) ? $b['comments'] : [], 'category' => (string)($b['category'] ?? ''), 'image' => (string)($b['image'] ?? ''), 'published' => ($b['published'] ?? true) !== false, 'createdAt' => now_iso()];
    $db['blogPosts'][] = $p; $db['blog'] = $db['blogPosts']; $dbDirty = true; respond($p, 201);
}
if (($id = route_id('/api/blog/:id', $path)) !== null && in_array($method, ['PATCH', 'DELETE'], true)) {
    require_admin(); $idx = find_record('blogPosts', $id); if ($idx === null) fail('Post not found', 404);
    if ($method === 'DELETE') { array_splice($db['blogPosts'], $idx, 1); $db['blog'] = $db['blogPosts']; $dbDirty = true; respond(null, 204); }
    patch_fields($db['blogPosts'][$idx], $b, ['title', 'summary', 'content', 'category', 'image', 'published']); $db['blog'] = $db['blogPosts']; $dbDirty = true; respond($db['blogPosts'][$idx]);
}
if ($method === 'GET' && $path === '/api/site-settings') respond($db['siteSettings']);
if ($method === 'PATCH' && $path === '/api/site-settings') { require_admin(); $db['siteSettings'] = array_merge($db['siteSettings'], $b); $dbDirty = true; respond($db['siteSettings']); }
if ($method === 'GET' && $path === '/api/server-stats') respond($db['serverStats']);
if ($method === 'PATCH' && $path === '/api/server-stats') { require_admin(); $db['serverStats'] = array_merge($db['serverStats'], $b); $dbDirty = true; respond($db['serverStats']); }

// Shopping cart.
if ($method === 'GET' && $path === '/api/cart') { $auth = current_auth(false); $uid = (string)($auth['sub'] ?? ($_GET['userId'] ?? 'guest')); respond(cart_for_user($uid)); }
if ($method === 'POST' && $path === '/api/cart') {
    $auth = current_auth(false); $uid = (string)($auth['sub'] ?? ($b['userId'] ?? 'guest')); $pid = (string)($b['productId'] ?? $b['id'] ?? '');
    $product = null; foreach ($db['products'] as $p) if ((string)$p['id'] === $pid && ($p['active'] ?? true) !== false) $product = $p;
    if (!$product) fail('Product not found', 404);
    $found = false; foreach ($db['cart'] as &$item) if ((string)$item['userId'] === $uid && (string)$item['productId'] === $pid) { $item['quantity'] = (int)($item['quantity'] ?? 0) + max(1, (int)($b['quantity'] ?? 1)); $found = true; break; } unset($item);
    if (!$found) $db['cart'][] = ['id' => make_id(), 'userId' => $uid, 'productId' => $pid, 'quantity' => max(1, (int)($b['quantity'] ?? 1)), 'createdAt' => now_iso()];
    $dbDirty = true; $items = cart_for_user($uid); respond(end($items) ?: [], 201);
}
if ($method === 'DELETE' && $path === '/api/cart') {
    $auth = current_auth(false);
    $userId = (string)($auth['sub'] ?? ($_GET['userId'] ?? 'guest'));
    $before = count($db['cart']);
    $db['cart'] = array_values(array_filter($db['cart'], fn($item) => (string)($item['userId'] ?? '') !== $userId));
    $dbDirty = $dbDirty || count($db['cart']) !== $before;
    respond(['success' => true, 'cleared' => $before - count($db['cart'])]);
}
if (($id = route_id('/api/cart/:id', $path)) !== null && in_array($method, ['PATCH', 'DELETE'], true)) {
    $auth = current_auth(false); $idx = find_record('cart', $id); if ($idx === null) fail('Cart item not found', 404);
    $userId = (string)($auth['sub'] ?? ($_GET['userId'] ?? 'guest'));
    if ((string)($db['cart'][$idx]['userId'] ?? '') !== $userId && ($auth['role'] ?? '') !== 'admin') fail('Forbidden', 403);
    if ($method === 'PATCH') {
        $db['cart'][$idx]['quantity'] = max(1, (int)($b['quantity'] ?? 1)); $dbDirty = true;
        $items = cart_for_user($userId); foreach ($items as $item) if ((string)$item['id'] === $id) respond($item);
        fail('Cart item not found', 404);
    }
    array_splice($db['cart'], $idx, 1); $dbDirty = true; respond(null, 204);
}

// Discounts.
if ($method === 'GET' && $path === '/api/discounts') { require_admin(); respond($db['discounts']); }
if ($method === 'POST' && $path === '/api/discounts') { require_admin(); $d = ['id' => make_id(), 'code' => strtoupper(trim((string)($b['code'] ?? ''))), 'description' => (string)($b['description'] ?? ''), 'discount' => (float)($b['discount'] ?? 0), 'type' => (string)($b['type'] ?? 'percent'), 'maxUses' => (int)($b['maxUses'] ?? 0), 'usedCount' => 0, 'active' => ($b['active'] ?? true) !== false, 'expiryDate' => $b['expiryDate'] ?? null, 'createdAt' => now_iso()]; $db['discounts'][] = $d; $dbDirty = true; respond($d, 201); }
if (($id = route_id('/api/discounts/:id', $path)) !== null && in_array($method, ['PATCH', 'DELETE'], true)) { require_admin(); $idx = find_record('discounts', $id); if ($idx === null) fail('Discount not found', 404); if ($method === 'DELETE') { array_splice($db['discounts'], $idx, 1); $dbDirty = true; respond(null, 204); } patch_fields($db['discounts'][$idx], $b, ['code', 'description', 'discount', 'type', 'maxUses', 'active', 'expiryDate']); $db['discounts'][$idx]['code'] = strtoupper((string)$db['discounts'][$idx]['code']); $dbDirty = true; respond($db['discounts'][$idx]); }
if ($method === 'POST' && $path === '/api/discounts/apply') {
    current_auth();
    $code = strtoupper(trim((string)($b['code'] ?? '')));
    $amount = max(0, (float)($b['amount'] ?? 0));
    foreach ($db['discounts'] as $d) {
        if (strtoupper((string)($d['code'] ?? '')) !== $code || ($d['active'] ?? true) === false) continue;
        if (!empty($d['expiryDate']) && $d['expiryDate'] < date('Y-m-d')) continue;
        if (!empty($d['maxUses']) && (int)($d['usedCount'] ?? 0) >= (int)$d['maxUses']) continue;
        $discountAmount = strtolower((string)($d['type'] ?? 'fixed')) === 'percent'
            ? $amount * min(100, max(0, (float)($d['discount'] ?? $d['value'] ?? 0))) / 100
            : min($amount, max(0, (float)($d['discount'] ?? $d['value'] ?? 0)));
        respond(array_merge($d, ['discountAmount' => $discountAmount, 'finalAmount' => max(0, $amount - $discountAmount)]));
    }
    fail('Discount not found or expired', 404);
}

// Orders and wallet.
if ($method === 'GET' && $path === '/api/orders') { $auth = current_auth(); $rows = $db['orders']; if (($auth['role'] ?? '') !== 'admin') $rows = array_values(array_filter($rows, fn($o) => (string)($o['userId'] ?? '') === (string)$auth['sub'])); respond($rows); }
if ($method === 'POST' && $path === '/api/checkout/wallet') {
    $auth = current_auth();
    $userIndex = find_record('users', (string)$auth['sub']);
    if ($userIndex === null) fail('User not found', 404);
    $items = is_array($b['items'] ?? null) ? $b['items'] : [];
    if (!$items) fail('Order items are required');
    $normalized = []; $subtotal = 0.0;
    foreach ($items as $item) {
        $productId = (string)($item['productId'] ?? ($item['product']['id'] ?? $item['id'] ?? ''));
        $product = null;
        foreach ($db['products'] as $candidate) if ((string)($candidate['id'] ?? '') === $productId && ($candidate['active'] ?? true) !== false) { $product = $candidate; break; }
        if (!$product) fail('Product not found', 404);
        $quantity = max(1, min(100, (int)($item['quantity'] ?? 1)));
        $unitPrice = max(0, (float)($product['price'] ?? 0));
        $subtotal += $unitPrice * $quantity;
        $normalized[] = ['id' => make_id(), 'productId' => $productId, 'name' => (string)($product['name'] ?? ''), 'price' => $unitPrice, 'quantity' => $quantity];
    }
    $discountCode = strtoupper(trim((string)($b['discountCode'] ?? '')));
    $discountAmount = 0.0; $discountIndex = null;
    if ($discountCode !== '') {
        foreach ($db['discounts'] as $i => $discount) {
            if (strtoupper((string)($discount['code'] ?? '')) !== $discountCode || ($discount['active'] ?? true) === false) continue;
            if (!empty($discount['expiryDate']) && $discount['expiryDate'] < date('Y-m-d')) continue;
            if (!empty($discount['maxUses']) && (int)($discount['usedCount'] ?? 0) >= (int)$discount['maxUses']) continue;
            $value = max(0, (float)($discount['discount'] ?? $discount['value'] ?? 0));
            $discountAmount = strtolower((string)($discount['type'] ?? 'fixed')) === 'percent'
                ? $subtotal * min(100, $value) / 100
                : min($subtotal, $value);
            $discountIndex = $i;
            break;
        }
        if ($discountIndex === null) fail('Discount not found or expired', 404);
    }
    bc_minecraft_require_linked($normalized, (string)$auth['sub']);
    $total = max(0, $subtotal - $discountAmount);
    $balance = (float)($db['users'][$userIndex]['wallet'] ?? 0);
    if ($balance < $total) fail('Insufficient wallet balance', 400);
    $db['users'][$userIndex]['wallet'] = $balance - $total;
    if ($discountIndex !== null) $db['discounts'][$discountIndex]['usedCount'] = (int)($db['discounts'][$discountIndex]['usedCount'] ?? 0) + 1;
    $order = [
        'id' => make_id(), 'userId' => $auth['sub'], 'username' => $auth['username'],
        'subtotal' => $subtotal, 'discount' => $discountAmount, 'discountCode' => $discountCode ?: null,
        'total' => $total, 'status' => 'paid', 'paymentMethod' => 'wallet',
        'paymentRef' => 'wallet-' . bin2hex(random_bytes(8)), 'items' => $normalized, 'createdAt' => now_iso(),
    ];
    $db['orders'][] = $order;
    bc_minecraft_queue_order($normalized, (string)$auth['sub'], (string)$order['id'], 'pending');
    foreach ($normalized as $item) $db['orderItems'][] = array_merge($item, ['orderId' => $order['id']]);
    $db['transactions'][] = ['id' => make_id(), 'userId' => $auth['sub'], 'amount' => $total, 'type' => 'wallet_payment', 'status' => 'completed', 'referenceCode' => $order['paymentRef'], 'createdAt' => now_iso()];
    add_notification('سفارش جدید ثبت شد', 'سفارش ' . substr($order['id'], -8) . ' ثبت و پرداخت شد.', (string)$auth['sub'], 'order');
    $dbDirty = true;
    respond(['success' => true, 'order' => $order, 'balance' => $db['users'][$userIndex]['wallet'], 'newBalance' => $db['users'][$userIndex]['wallet']]);
}
if ($method === 'POST' && $path === '/api/orders') {
    $auth = current_auth(); $items = is_array($b['items'] ?? null) ? $b['items'] : []; if (!$items) fail('Order items are required');
    $normalized = []; $total = 0.0;
    foreach ($items as $item) { $pid = (string)($item['productId'] ?? $item['id'] ?? ''); $product = null; foreach ($db['products'] as $p) if ((string)$p['id'] === $pid && ($p['active'] ?? true) !== false) $product = $p; if (!$product) fail('Product not found'); $qty = max(1, (int)($item['quantity'] ?? 1)); $price = (float)($product['price'] ?? 0); $total += $qty * $price; $normalized[] = ['id' => make_id(), 'productId' => $pid, 'name' => (string)$product['name'], 'price' => $price, 'quantity' => $qty]; }
    $order = ['id' => make_id(), 'userId' => $auth['sub'], 'username' => $auth['username'], 'total' => $total, 'status' => 'pending', 'paymentMethod' => 'pending', 'paymentRef' => (string)($b['paymentRef'] ?? ''), 'customerData' => $b['customerData'] ?? [], 'items' => $normalized, 'createdAt' => now_iso()];
    $db['orders'][] = $order; foreach ($normalized as $item) $db['orderItems'][] = array_merge($item, ['orderId' => $order['id']]); $dbDirty = true; add_notification('سفارش جدید ثبت شد', 'سفارش ' . substr($order['id'], -8) . ' ثبت شد.', (string)$auth['sub'], 'order'); respond($order, 201);
}
if (($id = route_id('/api/orders/:id', $path)) !== null && $method === 'PATCH') { require_admin(); $idx = find_record('orders', $id); if ($idx === null) fail('Order not found', 404); patch_fields($db['orders'][$idx], $b, ['status', 'paymentMethod', 'paymentRef']); $dbDirty = true; add_notification('وضعیت سفارش تغییر کرد', 'وضعیت سفارش شما به ' . (string)($db['orders'][$idx]['status'] ?? '') . ' تغییر کرد.', (string)$db['orders'][$idx]['userId'], 'order'); respond($db['orders'][$idx]); }
if (($id = route_id('/api/wallet/:id', $path)) !== null && $method === 'GET') { $auth = current_auth(); if (($auth['role'] ?? '') !== 'admin' && (string)$auth['sub'] !== $id) fail('Forbidden', 403); foreach ($db['users'] as $u) if ((string)$u['id'] === $id) respond(['wallet' => (float)($u['wallet'] ?? 0), 'balance' => (float)($u['wallet'] ?? 0)]); fail('User not found', 404); }
if ($method === 'GET' && $path === '/api/transactions') { $auth = current_auth(); respond(array_values(array_filter($db['transactions'], fn($x) => (string)($x['userId'] ?? '') === (string)$auth['sub']))); }
if ($method === 'POST' && $path === '/api/pay-with-wallet') { $auth = current_auth(); $amount = max(0, (float)($b['amount'] ?? 0)); $idx = find_record('users', (string)$auth['sub']); if (!$amount) fail('Amount must be positive'); if ($idx === null || (float)($db['users'][$idx]['wallet'] ?? 0) < $amount) fail('Insufficient wallet balance'); $db['users'][$idx]['wallet'] = (float)$db['users'][$idx]['wallet'] - $amount; $tx = ['id' => make_id(), 'userId' => $auth['sub'], 'amount' => $amount, 'type' => 'wallet_payment', 'status' => 'completed', 'referenceCode' => (string)($b['reference'] ?? ''), 'createdAt' => now_iso()]; $db['transactions'][] = $tx; $dbDirty = true; respond(['success' => true, 'transactionId' => $tx['id'], 'amount' => $amount, 'balance' => $db['users'][$idx]['wallet'], 'newBalance' => $db['users'][$idx]['wallet']]); }

// Support tickets: users see and reply to their own tickets; staff see the queue.
if ($method === 'GET' && $path === '/api/tickets') { $auth = current_auth(); $rows = $db['tickets']; if (($auth['role'] ?? '') !== 'admin') $rows = array_values(array_filter($rows, fn($t) => (string)($t['userId'] ?? '') === (string)$auth['sub'])); usort($rows, fn($a, $c) => strcmp((string)($c['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''))); respond($rows); }
if ($method === 'POST' && $path === '/api/tickets') {
    $auth = current_auth(); $subject = trim((string)($b['subject'] ?? '')); $message = trim((string)($b['message'] ?? '')); if ($subject === '' || $message === '') fail('Subject and message are required');
    $ticket = ['id' => make_id(), 'userId' => (string)$auth['sub'], 'username' => (string)$auth['username'], 'subject' => $subject, 'category' => (string)($b['category'] ?? 'سایر'), 'message' => $message, 'status' => 'open', 'priority' => (string)($b['priority'] ?? 'normal'), 'messages' => [['id' => make_id(), 'sender' => 'user', 'message' => $message, 'createdAt' => now_iso()]], 'replies' => [], 'createdAt' => now_iso(), 'updatedAt' => now_iso()];
    $db['tickets'][] = $ticket; $dbDirty = true; add_notification('تیکت شما ثبت شد', 'درخواست «' . $subject . '» در صف بررسی قرار گرفت.', (string)$auth['sub'], 'support'); respond($ticket, 201);
}
if (($id = route_id('/api/tickets/:id', $path)) !== null && $method === 'PATCH') {
    $auth = current_auth(); $idx = find_record('tickets', $id); if ($idx === null) fail('Ticket not found', 404); $ticket = &$db['tickets'][$idx]; $isAdmin = ($auth['role'] ?? '') === 'admin';
    if (!$isAdmin && (string)$ticket['userId'] !== (string)$auth['sub']) fail('Forbidden', 403);
    if (isset($b['status']) || isset($b['priority'])) { if (!$isAdmin) fail('Admin access required', 403); patch_fields($ticket, $b, ['status', 'priority']); }
    if (!empty($b['message'])) {
        $sender = $isAdmin ? 'admin' : 'user'; $entry = ['id' => make_id(), 'sender' => $sender, 'message' => trim((string)$b['message']), 'createdAt' => now_iso()];
        $ticket['messages'] = is_array($ticket['messages'] ?? null) ? $ticket['messages'] : [];
        $ticket['messages'][] = $entry; $ticket['replies'] = $ticket['messages']; $ticket['updatedAt'] = now_iso();
        add_notification($isAdmin ? 'پاسخ جدید پشتیبانی' : 'پاسخ جدید به تیکت', $isAdmin ? 'تیم پشتیبانی به تیکت «' . $ticket['subject'] . '» پاسخ داد.' : 'کاربر به تیکت «' . $ticket['subject'] . '» پاسخ داد.', $isAdmin ? (string)$ticket['userId'] : null, 'support');
    }
    $dbDirty = true; $updated = $ticket; unset($ticket); respond($updated);
}

// Notifications.
if ($method === 'GET' && $path === '/api/notifications') {
    $auth = current_auth(); $userId = (string)$auth['sub'];
    $rows = array_values(array_filter($db['notifications'], fn($n) => empty($n['targetUserId']) || (string)$n['targetUserId'] === $userId));
    $rows = array_map(function ($n) use ($userId) {
        $isRead = empty($n['targetUserId'])
            ? in_array($userId, is_array($n['readBy'] ?? null) ? $n['readBy'] : [], true)
            : (bool)($n['read'] ?? $n['isRead'] ?? false);
        $n['read'] = $isRead; $n['isRead'] = $isRead;
        return $n;
    }, $rows);
    usort($rows, fn($a, $c) => strcmp((string)($c['createdAt'] ?? ''), (string)($a['createdAt'] ?? '')));
    respond($rows);
}
if ($method === 'POST' && $path === '/api/notifications') { require_admin(); $title = trim((string)($b['title'] ?? 'اعلان BinerCraft')); $message = trim((string)($b['message'] ?? '')); if ($message === '') fail('Message is required'); add_notification($title, $message, !empty($b['targetUserId']) ? (string)$b['targetUserId'] : null, (string)($b['type'] ?? 'info')); respond(end($db['notifications']), 201); }
if (($id = route_id('/api/notifications/:id/read', $path)) !== null && $method === 'PATCH') {
    $auth = current_auth(); $idx = find_record('notifications', $id);
    if ($idx === null) fail('Notification not found', 404);
    $target = $db['notifications'][$idx]['targetUserId'] ?? null;
    if ($target && (string)$target !== (string)$auth['sub'] && ($auth['role'] ?? '') !== 'admin') fail('Forbidden', 403);
    if (empty($target)) {
        $readBy = is_array($db['notifications'][$idx]['readBy'] ?? null) ? $db['notifications'][$idx]['readBy'] : [];
        if (!in_array((string)$auth['sub'], $readBy, true)) $readBy[] = (string)$auth['sub'];
        $db['notifications'][$idx]['readBy'] = $readBy;
    } else {
        $db['notifications'][$idx]['read'] = true;
        $db['notifications'][$idx]['isRead'] = true;
    }
    $dbDirty = true; $result = $db['notifications'][$idx]; $result['read'] = true; $result['isRead'] = true; respond($result);
}
if (($id = route_id('/api/notifications/:id', $path)) !== null && $method === 'PATCH') {
    $auth = current_auth(); $idx = find_record('notifications', $id);
    if ($idx === null) fail('Notification not found', 404);
    $target = $db['notifications'][$idx]['targetUserId'] ?? null;
    if ($target && (string)$target !== (string)$auth['sub'] && ($auth['role'] ?? '') !== 'admin') fail('Forbidden', 403);
    if (empty($target)) {
        $readBy = is_array($db['notifications'][$idx]['readBy'] ?? null) ? $db['notifications'][$idx]['readBy'] : [];
        if (!in_array((string)$auth['sub'], $readBy, true)) $readBy[] = (string)$auth['sub'];
        $db['notifications'][$idx]['readBy'] = $readBy;
    } else {
        $db['notifications'][$idx]['read'] = true;
        $db['notifications'][$idx]['isRead'] = true;
    }
    $dbDirty = true; $result = $db['notifications'][$idx]; $result['read'] = true; $result['isRead'] = true; respond($result);
}

// Team applications.
if ($method === 'GET' && $path === '/api/applications/mine') { $auth = current_auth(); respond(array_values(array_filter($db['applications'], fn($a) => (string)($a['userId'] ?? '') === (string)$auth['sub']))); }
if ($method === 'GET' && $path === '/api/applications') { require_admin(); $rows = $db['applications']; usort($rows, fn($a, $c) => strcmp((string)($c['createdAt'] ?? ''), (string)($a['createdAt'] ?? ''))); respond($rows); }
if ($method === 'POST' && $path === '/api/applications') {
    $auth = current_auth(); $position = trim((string)($b['position'] ?? '')); $experience = trim((string)($b['experience'] ?? '')); $message = trim((string)($b['message'] ?? ''));
    if ($position === '' || $experience === '' || $message === '') fail('Please complete all required fields');
    foreach ($db['applications'] as $existing) if ((string)($existing['userId'] ?? '') === (string)$auth['sub'] && in_array(($existing['status'] ?? ''), ['pending', 'reviewing'], true)) fail('You already have an application under review', 409);
    $application = ['id' => make_id(), 'userId' => $auth['sub'], 'username' => $auth['username'], 'position' => $position, 'experience' => $experience, 'portfolio' => trim((string)($b['portfolio'] ?? '')), 'contact' => trim((string)($b['contact'] ?? '')), 'message' => $message, 'status' => 'pending', 'staffNote' => '', 'createdAt' => now_iso(), 'updatedAt' => now_iso()];
    $db['applications'][] = $application; $dbDirty = true; add_notification('درخواست عضویت ثبت شد', 'درخواست شما برای تیم ' . $position . ' دریافت شد.', (string)$auth['sub'], 'application'); respond($application, 201);
}
if (($id = route_id('/api/applications/:id', $path)) !== null && $method === 'PATCH') {
    require_admin(); $idx = find_record('applications', $id); if ($idx === null) fail('Application not found', 404);
    patch_fields($db['applications'][$idx], $b, ['status', 'staffNote']); $db['applications'][$idx]['updatedAt'] = now_iso(); $dbDirty = true;
    add_notification('وضعیت درخواست عضویت تغییر کرد', 'وضعیت درخواست تیم شما به «' . (string)($db['applications'][$idx]['status'] ?? '') . '» تغییر یافت.' . (!empty($b['staffNote']) ? ' یادداشت: ' . $b['staffNote'] : ''), (string)$db['applications'][$idx]['userId'], 'application');
    respond($db['applications'][$idx]);
}

// Admin dashboard data.
if ($method === 'GET' && $path === '/api/admin/overview') {
    require_admin(); $orders = $db['orders']; $revenue = 0; foreach ($orders as $o) if (in_array($o['status'] ?? '', ['paid', 'completed', 'success'], true)) $revenue += (float)($o['total'] ?? 0);
    $openTickets = count(array_filter($db['tickets'], fn($t) => in_array($t['status'] ?? 'open', ['open', 'pending'], true)));
    respond(['users' => count($db['users']), 'products' => count($db['products']), 'posts' => count($db['blogPosts']), 'orders' => count($orders), 'openTickets' => $openTickets, 'openApplications' => count(array_filter($db['applications'], fn($a) => in_array($a['status'] ?? '', ['pending', 'reviewing'], true))), 'revenue' => $revenue, 'serverStats' => $db['serverStats']]);
}
if (($table = route_id('/api/admin/data/:table', $path)) !== null && $method === 'GET') { require_admin(); $map = ['users' => 'users', 'products' => 'products', 'blog' => 'blogPosts', 'orders' => 'orders', 'tickets' => 'tickets', 'applications' => 'applications', 'discounts' => 'discounts', 'transactions' => 'transactions', 'notifications' => 'notifications', 'cart' => 'cart']; if (!isset($map[$table])) fail('Table is not allowed'); respond($db[$map[$table]]); }
if ($method === 'POST' && $path === '/api/create-bale-invoice') { current_auth(); $url = trim((string)($config['bale_payment_url'] ?? '')); if ($url === '') fail('Bale payment is not configured', 503); respond(['success' => true, 'configured' => true, 'paymentUrl' => $url, 'amount' => (float)($b['amount'] ?? 0)]); }
if ($method === 'POST' && $path === '/api/bale-callback') respond(['ok' => true, 'received' => true]);

fail('Route not found', 404, ['path' => $path, 'prefix' => (string)$config['base_path']]);
