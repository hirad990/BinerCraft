<?php
declare(strict_types=1);
if (!defined('BINERCRAFT_API_BOOTSTRAPPED')) { http_response_code(404); exit; }

function bc_connector_require_key(): void {
    global $config;
    $expected = trim((string)($config['connector_secret'] ?? ''));
    $given = (string)($_SERVER['HTTP_X_BINERCONNECTOR_KEY'] ?? '');
    if ($given === '' && function_exists('getallheaders')) {
        $h = getallheaders();
        $given = (string)($h['X-BinerConnector-Key'] ?? $h['x-binerconnector-key'] ?? '');
    }
    if ($expected === '') fail('BinerConnector is not configured on this API host.', 503);
    if ($given === '' || !hash_equals($expected, $given)) fail('Connector authentication failed.', 401);
}
function bc_minecraft_link_index(string $userId): ?int {
    global $db;
    foreach (($db['minecraftLinks'] ?? []) as $i => $link) if ((string)($link['userId'] ?? '') === $userId) return $i;
    return null;
}
function bc_minecraft_product(string $id): ?array {
    global $db;
    foreach (($db['products'] ?? []) as $p) if ((string)($p['id'] ?? '') === $id) return $p;
    return null;
}
function bc_minecraft_needs_delivery(array $p): bool {
    return !in_array(trim((string)($p['minecraftTarget'] ?? 'none')), ['', 'none'], true)
        && trim((string)($p['minecraftCommand'] ?? '')) !== '';
}
function bc_minecraft_valid_command(string $command): bool {
    $command = trim($command);
    return $command !== '' && strlen($command) <= 300
        && !preg_match('/[\r\n\x00]/', $command)
        && !str_contains($command, ';') && !str_contains($command, chr(96));
}
function bc_minecraft_require_linked(array $items, string $userId): void {
    foreach ($items as $item) {
        $p = bc_minecraft_product((string)($item['productId'] ?? ''));
        if (!$p || !bc_minecraft_needs_delivery($p)) continue;
        if (!bc_minecraft_valid_command((string)$p['minecraftCommand'])) fail('دستور Minecraft یکی از محصولات معتبر نیست.', 422);
        if (bc_minecraft_link_index($userId) === null) fail('برای خرید این محصول ابتدا حساب Minecraft را از پروفایل متصل کنید.', 409);
    }
}
function bc_minecraft_queue_order(array $items, string $userId, string $orderId, string $initialStatus = 'pending'): void {
    global $db, $dbDirty;
    $linkIndex = bc_minecraft_link_index($userId);
    if ($linkIndex === null) return;
    foreach ($items as $item) {
        $productId = (string)($item['productId'] ?? '');
        $p = bc_minecraft_product($productId);
        if (!$p || !bc_minecraft_needs_delivery($p)) continue;
        $target = trim((string)$p['minecraftTarget']);
        $command = trim((string)$p['minecraftCommand']);
        if (!bc_minecraft_valid_command($command)) continue;
        $expected = [];
        if ($target === 'all') {
            foreach (($db['minecraftServers'] ?? []) as $server) {
                $sid = (string)($server['id'] ?? '');
                if ($sid !== '' && $sid !== 'velocity') $expected[] = $sid;
            }
        }
        $db['minecraftCommands'][] = [
            'id' => make_id(), 'orderId' => $orderId, 'productId' => $productId,
            'playerUuid' => (string)($db['minecraftLinks'][$linkIndex]['uuid'] ?? ''),
            'playerUsername' => (string)($db['minecraftLinks'][$linkIndex]['username'] ?? ''),
            'targetServer' => $target, 'expectedServers' => array_values(array_unique($expected)),
            'command' => $command, 'deliveries' => [], 'status' => $initialStatus, 'createdAt' => now_iso(),
        ];
        $dbDirty = true;
    }
}
function bc_minecraft_activate_order(string $orderId): void {
    global $db, $dbDirty;
    if ($orderId === '' || !isset($db['minecraftCommands']) || !is_array($db['minecraftCommands'])) return;

    // Iterate the real state array by reference. Using ($db['minecraftCommands'] ?? [])
    // creates a temporary expression, so mutations would never reach the stored queue.
    foreach ($db['minecraftCommands'] as &$cmd) {
        if ((string)($cmd['orderId'] ?? '') === $orderId && ($cmd['status'] ?? '') === 'waiting_payment') {
            $cmd['status'] = 'pending';
            $cmd['activatedAt'] = now_iso();
            $dbDirty = true;
        }
    }
    unset($cmd);
}

function bc_minecraft_recover_paid_orders(): void {
    global $db, $dbDirty;
    if (empty($db['minecraftCommands']) || !is_array($db['minecraftCommands'])) return;

    $paidOrders = [];
    foreach (($db['orders'] ?? []) as $order) {
        if (($order['paymentProvider'] ?? '') !== 'zarinpal'
            || ($order['paymentStatus'] ?? '') !== 'verified'
            || ($order['status'] ?? '') !== 'paid') continue;
        $id = (string)($order['id'] ?? '');
        if ($id !== '') $paidOrders[$id] = true;
    }
    if (!$paidOrders) return;

    // Recover commands that were left waiting by the old activation bug.
    foreach ($db['minecraftCommands'] as &$cmd) {
        $orderId = (string)($cmd['orderId'] ?? '');
        if (($cmd['status'] ?? '') === 'waiting_payment' && isset($paidOrders[$orderId])) {
            $cmd['status'] = 'pending';
            $cmd['activatedAt'] = now_iso();
            $dbDirty = true;
        }
    }
    unset($cmd);
}

function bc_minecraft_claim_commands(string $serverId): array {
    global $db, $dbDirty;
    if (!isset($db['minecraftCommands']) || !is_array($db['minecraftCommands'])) return [];

    $claimed = [];
    foreach ($db['minecraftCommands'] as &$cmd) {
        if (!in_array(($cmd['status'] ?? ''), ['pending', 'processing'], true)) continue;
        $target = (string)($cmd['targetServer'] ?? '');
        $expected = is_array($cmd['expectedServers'] ?? null) ? $cmd['expectedServers'] : [];

        if ($target === 'all') {
            if ($serverId === 'velocity') continue;

            if (!$expected) {
                $expected = [];
                foreach (($db['minecraftServers'] ?? []) as $srv) {
                    $sid = (string)($srv['id'] ?? '');
                    if ($sid !== '' && $sid !== 'velocity') $expected[] = $sid;
                }
                $expected = array_values(array_unique($expected));

                // Do not assign an "all servers" order to whichever Paper polls first.
                // Wait for Velocity to publish the authoritative backend list.
                if (!$expected) continue;

                $cmd['expectedServers'] = $expected;
                $dbDirty = true;
            }
            if (!in_array($serverId, $expected, true)) continue;
        } elseif ($target !== $serverId) {
            continue;
        }

        $deliveries = is_array($cmd['deliveries'] ?? null) ? $cmd['deliveries'] : [];
        $delivery = $deliveries[$serverId] ?? [];
        $state = (string)($delivery['status'] ?? '');
        if ($state === 'executed') continue;
        if ($state === 'processing' && (time() - (int)($delivery['claimedAtEpoch'] ?? time())) < 90) continue;

        $attempts = (int)($delivery['attempts'] ?? 0);
        if ($attempts >= 5) continue;

        if (!isset($cmd['deliveries']) || !is_array($cmd['deliveries'])) $cmd['deliveries'] = [];
        $cmd['deliveries'][$serverId] = [
            'status' => 'processing',
            'attempts' => $attempts + 1,
            'claimedAtEpoch' => time(),
            'claimedAt' => now_iso(),
        ];
        $cmd['status'] = 'processing';
        $claimed[] = [
            'id' => (string)($cmd['id'] ?? ''),
            'orderId' => (string)($cmd['orderId'] ?? ''),
            'productId' => (string)($cmd['productId'] ?? ''),
            'playerUuid' => (string)($cmd['playerUuid'] ?? ''),
            'playerUsername' => (string)($cmd['playerUsername'] ?? ''),
            'command' => (string)($cmd['command'] ?? ''),
            'targetServer' => $target,
        ];
        if (count($claimed) >= 30) break;
    }
    unset($cmd);

    if ($claimed) $dbDirty = true;
    return $claimed;
}
function bc_minecraft_stats(string $uuid): array {
    global $db;
    $playtime = 0; $rank = 'member'; $rankUpdated = ''; $online = [];
    $names = [];
    foreach (($db['minecraftServers'] ?? []) as $server) $names[(string)($server['id'] ?? '')] = (string)($server['name'] ?? $server['id'] ?? '');
    foreach (($db['minecraftStats'] ?? []) as $row) {
        if (strtolower((string)($row['uuid'] ?? '')) !== strtolower($uuid)) continue;
        $playtime += max(0, (int)($row['playtimeSeconds'] ?? 0));
        $updated = (string)($row['updatedAt'] ?? '');
        if ($updated >= $rankUpdated) {
            $rankUpdated = $updated;
            $value = trim((string)($row['rank'] ?? 'member'));
            $rank = ($value === '' || strcasecmp($value, 'default') === 0) ? 'member' : $value;
        }
        $updatedEpoch = $updated !== '' ? strtotime($updated) : false;
        // A crashed/offline backend must not leave a player marked online forever.
        if (!empty($row['online']) && $updatedEpoch !== false && $updatedEpoch >= time() - 120) {
            $sid = (string)($row['serverId'] ?? '');
            $online[] = ['id' => $sid, 'name' => $names[$sid] ?? $sid];
        }
    }
    return ['rank' => $rank, 'playtimeSeconds' => $playtime, 'online' => (bool)$online, 'servers' => $online, 'lastSeen' => $rankUpdated];
}
function bc_minecraft_link_payload(string $userId): array {
    global $db;
    $i = bc_minecraft_link_index($userId);
    if ($i === null) return ['linked' => false];
    $link = $db['minecraftLinks'][$i];
    return array_merge([
        'linked' => true, 'username' => (string)($link['username'] ?? ''),
        'uuid' => (string)($link['uuid'] ?? ''), 'linkedAt' => (string)($link['linkedAt'] ?? ''),
    ], bc_minecraft_stats((string)$link['uuid']));
}

/* JWT-authenticated website routes. */
if ($method === 'GET' && $path === '/api/minecraft/me') {
    $auth = current_auth(true);
    respond(bc_minecraft_link_payload((string)$auth['sub']));
}
if ($method === 'POST' && $path === '/api/minecraft/link-code') {
    $auth = current_auth(true); $userId = (string)$auth['sub'];
    if (bc_minecraft_link_index($userId) !== null) fail('یک حساب Minecraft از قبل متصل است.', 409);
    $now = time();
    $db['minecraftLinkCodes'] = array_values(array_filter($db['minecraftLinkCodes'] ?? [], fn($row) => (int)($row['expiresAt'] ?? 0) > $now && empty($row['usedAt']) && (string)($row['userId'] ?? '') !== $userId));
    $code = '';
    for ($i = 0; $i < 20; $i++) {
        $candidate = (string)random_int(100000, 999999);
        $hash = hash('sha256', $candidate); $used = false;
        foreach ($db['minecraftLinkCodes'] as $row) if (hash_equals((string)($row['codeHash'] ?? ''), $hash)) { $used = true; break; }
        if (!$used) { $code = $candidate; break; }
    }
    if ($code === '') fail('ساخت کد اتصال ممکن نشد.', 503);
    $expires = $now + 300;
    $db['minecraftLinkCodes'][] = ['id' => make_id(), 'userId' => $userId, 'codeHash' => hash('sha256', $code), 'createdAt' => now_iso(), 'expiresAt' => $expires];
    $dbDirty = true;
    respond(['code' => $code, 'expiresAt' => date(DATE_ATOM, $expires), 'expiresInSeconds' => 300], 201);
}
if ($method === 'DELETE' && $path === '/api/minecraft/link') {
    $auth = current_auth(true); $userId = (string)$auth['sub'];
    $before = count($db['minecraftLinks'] ?? []);
    $db['minecraftLinks'] = array_values(array_filter($db['minecraftLinks'] ?? [], fn($row) => (string)($row['userId'] ?? '') !== $userId));
    $db['minecraftLinkCodes'] = array_values(array_filter($db['minecraftLinkCodes'] ?? [], fn($row) => (string)($row['userId'] ?? '') !== $userId));
    $dbDirty = $dbDirty || count($db['minecraftLinks']) !== $before;
    respond(['success' => true]);
}
if ($method === 'GET' && $path === '/api/minecraft/servers') {
    respond(array_values(array_filter($db['minecraftServers'] ?? [], fn($s) => (string)($s['id'] ?? '') !== 'velocity')));
}

/* Recover paid deliveries created before the queue activation fix. */
bc_minecraft_recover_paid_orders();

/* Shared-secret authenticated server routes. */
if ($method === 'POST' && $path === '/api/connector/servers/sync') {
    bc_connector_require_key(); $incoming = is_array($b['servers'] ?? null) ? $b['servers'] : []; $servers = [];
    foreach (array_slice($incoming, 0, 100) as $server) {
        if (!is_array($server)) continue;
        $sid = trim((string)($server['id'] ?? '')); $name = trim((string)($server['name'] ?? $sid));
        if ($sid === '' || $sid === 'velocity' || !preg_match('/^[A-Za-z0-9._-]{1,48}$/', $sid)) continue;
        $servers[] = ['id' => $sid, 'name' => substr($name ?: $sid, 0, 64), 'updatedAt' => now_iso()];
    }
    $db['minecraftServers'] = $servers; $dbDirty = true;
    respond(['success' => true, 'servers' => $servers]);
}
if ($method === 'POST' && $path === '/api/connector/link/consume') {
    bc_connector_require_key();
    $code = trim((string)($b['code'] ?? '')); $uuid = strtolower(trim((string)($b['uuid'] ?? '')));
    $username = trim((string)($b['username'] ?? '')); $serverId = trim((string)($b['serverId'] ?? ''));
    if (!preg_match('/^[0-9]{6}$/', $code)) fail('کد اتصال نامعتبر است.', 422);
    if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/', $uuid)) fail('شناسه Minecraft نامعتبر است.', 422);
    if (!preg_match('/^[A-Za-z0-9_]{3,16}$/', $username)) fail('نام کاربری Minecraft نامعتبر است.', 422);
    if (!preg_match('/^[A-Za-z0-9._-]{1,48}$/', $serverId)) fail('شناسه سرور نامعتبر است.', 422);
    $hash = hash('sha256', $code); $codeIndex = null;
    foreach ($db['minecraftLinkCodes'] ?? [] as $i => $row) {
        if (hash_equals((string)($row['codeHash'] ?? ''), $hash) && (int)($row['expiresAt'] ?? 0) > time() && empty($row['usedAt'])) { $codeIndex = $i; break; }
    }
    if ($codeIndex === null) fail('کد اتصال پیدا نشد یا منقضی شده است.', 404);
    $userId = (string)$db['minecraftLinkCodes'][$codeIndex]['userId'];
    foreach ($db['minecraftLinks'] ?? [] as $existing) {
        if (strtolower((string)($existing['uuid'] ?? '')) === $uuid && (string)($existing['userId'] ?? '') !== $userId) fail('این Minecraft account به حساب سایت دیگری متصل است.', 409);
    }
    $linkIndex = bc_minecraft_link_index($userId);
    if ($linkIndex !== null && strtolower((string)($db['minecraftLinks'][$linkIndex]['uuid'] ?? '')) !== $uuid) fail('ابتدا اتصال قبلی Minecraft را قطع کنید.', 409);
    $linkRow = ['userId' => $userId, 'uuid' => $uuid, 'username' => $username, 'linkedAt' => now_iso(), 'linkedFromServer' => $serverId];
    if ($linkIndex === null) $db['minecraftLinks'][] = $linkRow; else $db['minecraftLinks'][$linkIndex] = $linkRow;
    $db['minecraftLinkCodes'][$codeIndex]['usedAt'] = now_iso();
    $db['minecraftLinkCodes'] = array_values(array_filter($db['minecraftLinkCodes'], fn($row) => empty($row['usedAt'])));
    $dbDirty = true; respond(['success' => true, 'username' => $username, 'uuid' => $uuid]);
}
if ($method === 'POST' && $path === '/api/connector/stats') {
    bc_connector_require_key();
    $serverId = trim((string)($b['serverId'] ?? ''));
    if (!preg_match('/^[A-Za-z0-9._-]{1,48}$/', $serverId) || $serverId === 'velocity') fail('Paper server id is invalid.', 422);
    $players = is_array($b['players'] ?? null) ? array_slice($b['players'], 0, 2000) : [];
    foreach ($players as $player) {
        if (!is_array($player)) continue;
        $uuid = strtolower(trim((string)($player['uuid'] ?? ''))); $username = trim((string)($player['username'] ?? ''));
        if (!preg_match('/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/', $uuid)) continue;
        if (!preg_match('/^[A-Za-z0-9_]{3,16}$/', $username)) continue;
        $idx = null;
        foreach ($db['minecraftStats'] as $i => $row) if (strtolower((string)($row['uuid'] ?? '')) === $uuid && (string)($row['serverId'] ?? '') === $serverId) { $idx = $i; break; }
        $stat = [
            'uuid' => $uuid, 'username' => $username, 'serverId' => $serverId,
            'playtimeSeconds' => max(0, (int)($player['playtimeSeconds'] ?? 0)),
            'rank' => substr(trim((string)($player['rank'] ?? 'member')) ?: 'member', 0, 48),
            'online' => (bool)($player['online'] ?? false), 'updatedAt' => now_iso(),
        ];
        if ($stat['online']) $stat['lastSeen'] = now_iso();
        if ($idx === null) $db['minecraftStats'][] = $stat; else $db['minecraftStats'][$idx] = array_merge($db['minecraftStats'][$idx], $stat);
        foreach ($db['minecraftLinks'] as &$link) if (strtolower((string)($link['uuid'] ?? '')) === $uuid) { $link['username'] = $username; if (!empty($stat['lastSeen'])) $link['lastSeen'] = $stat['lastSeen']; }
        unset($link);
    }
    $dbDirty = true; respond(['success' => true, 'received' => count($players)]);
}
if ($method === 'POST' && $path === '/api/connector/commands/claim') {
    bc_connector_require_key();
    $serverId = trim((string)($b['serverId'] ?? ''));
    if (!preg_match('/^[A-Za-z0-9._-]{1,48}$/', $serverId)) fail('Command destination is invalid.', 422);
    respond(['commands' => bc_minecraft_claim_commands($serverId)]);
}
if ($method === 'POST' && $path === '/api/connector/commands/ack') {
    bc_connector_require_key();
    $id = trim((string)($b['commandId'] ?? '')); $serverId = trim((string)($b['serverId'] ?? '')); $success = (bool)($b['success'] ?? false);
    $idx = find_record('minecraftCommands', $id); if ($idx === null) fail('Command not found.', 404);
    if (!isset($db['minecraftCommands'][$idx]['deliveries'][$serverId])) fail('No delivery exists for this server.', 409);
    $delivery = &$db['minecraftCommands'][$idx]['deliveries'][$serverId];
    if (($delivery['status'] ?? '') !== 'processing') fail('Command delivery state is invalid.', 409);
    $delivery['status'] = $success ? 'executed' : 'failed';
    $delivery['result'] = substr(trim((string)($b['result'] ?? '')), 0, 500);
    $delivery['completedAt'] = now_iso();
    $cmd = &$db['minecraftCommands'][$idx]; $target = (string)($cmd['targetServer'] ?? '');
    $expected = $target === 'all' ? (is_array($cmd['expectedServers'] ?? null) ? $cmd['expectedServers'] : []) : [$target];
    $allDone = count($expected) > 0;
    foreach ($expected as $expectedId) if (($cmd['deliveries'][$expectedId]['status'] ?? '') !== 'executed') { $allDone = false; break; }
    if ($allDone) $cmd['status'] = 'completed';
    elseif (!$success && (int)($delivery['attempts'] ?? 0) >= 5) $cmd['status'] = 'failed';
    else $cmd['status'] = 'processing';
    unset($delivery, $cmd); $dbDirty = true; respond(['success' => true]);
}
