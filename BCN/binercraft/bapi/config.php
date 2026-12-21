<?php
/**
 * BinerCraft API configuration.
 * PHP 8.1+ with PDO MySQL, JSON and OpenSSL is required.
 * Keep production credentials in cPanel environment variables or this host-only file.
 */
return [
    'base_path' => '/bapi',
    'site_url' => 'https://binercraft.ir',
    'data_file' => __DIR__ . '/data/db.json',

    // MariaDB is the primary production storage. The API creates binercraft_state automatically.
    'db_driver' => getenv('DB_DRIVER') ?: 'mariadb',
    'db_host' => getenv('DB_HOST') ?: 'localhost',
    'db_port' => (int)(getenv('DB_PORT') ?: 3306),
    'db_name' => getenv('DB_NAME') ?: '',
    'db_user' => getenv('DB_USER') ?: '',
    'db_pass' => getenv('DB_PASS') ?: (getenv('DB_PASSWORD') ?: ''),
    'db_table' => getenv('DB_TABLE') ?: 'binercraft_state',

    'auth_secret' => '',
    'token_ttl' => 43200,
    'admin_username' => getenv('ADMIN_USERNAME') ?: 'hirad990',
    'admin_password' => getenv('ADMIN_PASSWORD') ?: '',
    'timezone' => 'Asia/Tehran',
    'bale_payment_url' => '',

    // Keep sandbox enabled while testing. Set ZARINPAL_MERCHANT_ID on the host.
    'zarinpal' => [
        'sandbox' => true,
        'merchant_id' => getenv('ZARINPAL_MERCHANT_ID') ?: '',
    ],
    'allowed_origins' => [
        'https://binercraft.ir',
        'https://www.binercraft.ir',
        'http://localhost:5173',
        'http://127.0.0.1:5173',
    ],
];
