<?php
declare(strict_types=1);

/**
 * Public-safe BinerCraft API defaults.
 *
 * Host-specific credentials belong in config.local.php or environment variables.
 * Environment variables take precedence over config.local.php.
 */
$defaults = [
    'base_path' => '/bapi',
    'site_url' => 'https://binercraft.ir',
    'data_file' => __DIR__ . '/data/db.json',

    'db_driver' => 'mariadb',
    'db_host' => 'localhost',
    'db_port' => 3306,
    'db_name' => '',
    'db_user' => '',
    'db_pass' => '',
    'db_table' => 'binercraft_state',

    'auth_secret' => '',
    'connector_secret' => '',
    'discord_oauth' => [
        'client_id' => '',
        'client_secret' => '',
        'redirect_uri' => '',
    ],
    'token_ttl' => 43200,
    'admin_username' => 'hirad990',
    'admin_password' => '',
    'timezone' => 'Asia/Tehran',
    'bale_payment_url' => '',
    'zarinpal' => [
        'sandbox' => true,
        'merchant_id' => '',
    ],
    'allowed_origins' => [
        'https://binercraft.ir',
        'https://www.binercraft.ir',
        'http://localhost:5173',
        'http://127.0.0.1:5173',
    ],
];

// Preserve the established cPanel/MariaDB credentials in a host-only override file.
$localConfig = [];
$localConfigPath = __DIR__ . '/config.local.php';
if (is_file($localConfigPath) && is_readable($localConfigPath)) {
    $loadedConfig = require $localConfigPath;
    if (!is_array($loadedConfig)) {
        throw new RuntimeException('config.local.php must return a PHP array.');
    }
    $localConfig = $loadedConfig;
}

$config = array_replace_recursive($defaults, $localConfig);

$environmentMap = [
    'base_path' => 'API_BASE_PATH',
    'site_url' => 'SITE_URL',
    'db_driver' => 'DB_DRIVER',
    'db_host' => 'DB_HOST',
    'db_port' => 'DB_PORT',
    'db_name' => 'DB_NAME',
    'db_user' => 'DB_USER',
    'db_pass' => 'DB_PASS',
    'db_table' => 'DB_TABLE',
    'auth_secret' => 'AUTH_SECRET',
    'connector_secret' => 'BINERCONNECTOR_SECRET',
    'discord_oauth.client_id' => 'DISCORD_CLIENT_ID',
    'discord_oauth.client_secret' => 'DISCORD_CLIENT_SECRET',
    'discord_oauth.redirect_uri' => 'DISCORD_REDIRECT_URI',
    'admin_username' => 'ADMIN_USERNAME',
    'admin_password' => 'ADMIN_PASSWORD',
    'zarinpal.merchant_id' => 'ZARINPAL_MERCHANT_ID',
];

foreach ($environmentMap as $key => $environmentName) {
    $value = getenv($environmentName);
    if ($value === false || trim((string)$value) === '') {
        continue;
    }

    if ($key === 'db_port') {
        $value = (int)$value;
    }

    if (str_contains($key, '.')) {
        [$parent, $child] = explode('.', $key, 2);
        if (!isset($config[$parent]) || !is_array($config[$parent])) {
            $config[$parent] = [];
        }
        $config[$parent][$child] = $value;
    } else {
        $config[$key] = $value;
    }
}

// Support both common cPanel names for the database password.
if (($password = getenv('DB_PASSWORD')) !== false && trim($password) !== '' && (getenv('DB_PASS') === false || trim((string)getenv('DB_PASS')) === '')) {
    $config['db_pass'] = $password;
}

return $config;
