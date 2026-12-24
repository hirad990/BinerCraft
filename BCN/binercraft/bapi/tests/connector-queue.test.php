<?php
declare(strict_types=1);

define('BINERCRAFT_API_BOOTSTRAPPED', true);

$config = ['connector_secret' => 'test-only'];
$db = [];
$dbDirty = false;
$method = 'GET';
$path = '/__connector_queue_test__';
$b = [];

function respond($data = null, int $status = 200): void {
    throw new RuntimeException('Unexpected API response in connector queue test: ' . $status);
}
function fail(string $message, int $status = 400, array $extra = []): void {
    throw new RuntimeException('Unexpected API failure in connector queue test: ' . $message);
}
function now_iso(): string {
    return '2026-12-24T00:00:00+00:00';
}
function make_id(): string {
    return bin2hex(random_bytes(16));
}
function find_record(string $table, string $id): ?int {
    global $db;
    foreach (($db[$table] ?? []) as $index => $row) {
        if ((string)($row['id'] ?? '') === $id) return $index;
    }
    return null;
}

require_once dirname(__DIR__) . '/connector.php';

function check(bool $condition, string $message): void {
    if (!$condition) throw new RuntimeException($message);
}

// A verified payment must move its queued delivery out of waiting_payment.
$db = [
    'minecraftCommands' => [
        ['id' => 'cmd-paid', 'orderId' => 'order-paid', 'status' => 'waiting_payment'],
        ['id' => 'cmd-other', 'orderId' => 'order-other', 'status' => 'waiting_payment'],
    ],
];
$dbDirty = false;
bc_minecraft_activate_order('order-paid');
check($db['minecraftCommands'][0]['status'] === 'pending', 'Paid command was not activated.');
check($db['minecraftCommands'][1]['status'] === 'waiting_payment', 'Activation changed an unrelated order.');
check($dbDirty, 'Activation did not mark the database as dirty.');

// Recover deliveries left behind by the earlier broken by-reference foreach.
$db = [
    'orders' => [[
        'id' => 'old-paid-order',
        'paymentProvider' => 'zarinpal',
        'paymentStatus' => 'verified',
        'status' => 'paid',
    ]],
    'minecraftCommands' => [[
        'id' => 'cmd-old-paid',
        'orderId' => 'old-paid-order',
        'status' => 'waiting_payment',
    ]],
];
$dbDirty = false;
bc_minecraft_recover_paid_orders();
check($db['minecraftCommands'][0]['status'] === 'pending', 'Previously verified order was not recovered.');

// "All Paper servers" must wait for Velocity's backend list instead of
// silently assigning the entire delivery to whichever Paper polls first.
$db = [
    'minecraftServers' => [],
    'minecraftCommands' => [[
        'id' => 'cmd-all',
        'orderId' => 'order-all',
        'productId' => 'rank-vip',
        'playerUuid' => '00000000-0000-0000-0000-000000000001',
        'playerUsername' => 'TestPlayer',
        'targetServer' => 'all',
        'expectedServers' => [],
        'command' => 'lp user TestPlayer parent set vip',
        'deliveries' => [],
        'status' => 'pending',
    ]],
];
$dbDirty = false;
$claimedWithoutDiscovery = bc_minecraft_claim_commands('survival');
check($claimedWithoutDiscovery === [], 'All-server delivery was claimed before backend discovery.');
check($db['minecraftCommands'][0]['expectedServers'] === [], 'Missing backend list was replaced by one arbitrary server.');

$db['minecraftServers'] = [
    ['id' => 'survival', 'name' => 'Survival'],
    ['id' => 'skyblock', 'name' => 'SkyBlock'],
];
$claimedSurvival = bc_minecraft_claim_commands('survival');
$claimedSkyblock = bc_minecraft_claim_commands('skyblock');
check(count($claimedSurvival) === 1, 'Survival did not receive its all-server delivery.');
check(count($claimedSkyblock) === 1, 'SkyBlock did not receive its all-server delivery.');
check($db['minecraftCommands'][0]['expectedServers'] === ['survival', 'skyblock'], 'Expected backend list was not persisted.');
check(bc_minecraft_claim_commands('survival') === [], 'The same backend claimed the same in-flight delivery twice.');

echo "BinerConnector queue tests passed.\n";
