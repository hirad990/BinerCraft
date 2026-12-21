<?php
/**
 * BinerCraft API configuration
 * Edit this file after uploading the deployment package.
 * Requires PHP 8.1+ with JSON and OpenSSL enabled.
 */
return [
    'base_path' => '/bapi',
    'site_url' => 'https://binercraft.ir',
    'data_file' => __DIR__ . '/data/db.json',
    'auth_secret' => '', // Generated automatically and stored in the protected data directory.
    'token_ttl' => 43200,
    'admin_username' => 'hirad990',
    'admin_password' => '', // Set a strong password here before using /admin.
    'timezone' => 'Asia/Tehran',
    'bale_payment_url' => '',
    'allowed_origins' => [
        'https://binercraft.ir',
        'https://www.binercraft.ir',
        'http://localhost:5173',
        'http://127.0.0.1:5173',
    ],
];
