<?php
declare(strict_types=1);

if (!defined('BINERCRAFT_API_BOOTSTRAPPED')) {
    http_response_code(404);
    exit;
}

function bc_discord_settings(): array {
    global $config;

    $oauth = is_array($config['discord_oauth'] ?? null) ? $config['discord_oauth'] : [];
    $siteUrl = rtrim((string)($config['site_url'] ?? ''), '/');
    $basePath = '/' . trim((string)($config['base_path'] ?? '/bapi'), '/');
    $redirectUri = trim((string)($oauth['redirect_uri'] ?? ''));

    if ($redirectUri === '') {
        $redirectUri = $siteUrl . $basePath . '/api/auth/discord/callback';
    }

    return [
        'client_id' => trim((string)($oauth['client_id'] ?? '')),
        'client_secret' => trim((string)($oauth['client_secret'] ?? '')),
        'redirect_uri' => $redirectUri,
        'configured' => trim((string)($oauth['client_id'] ?? '')) !== ''
            && trim((string)($oauth['client_secret'] ?? '')) !== '',
    ];
}

function bc_discord_state_create(array $payload): string {
    global $config;

    $encoded = b64url((string)json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR));
    $signature = b64url(hash_hmac('sha256', $encoded, (string)$config['auth_secret'], true));
    return $encoded . '.' . $signature;
}

function bc_discord_state_read(string $state): ?array {
    global $config;

    if ($state === '' || strlen($state) > 2048) return null;
    $parts = explode('.', $state);
    if (count($parts) !== 2 || $parts[0] === '' || $parts[1] === '') return null;

    $expected = b64url(hash_hmac('sha256', $parts[0], (string)$config['auth_secret'], true));
    if (!hash_equals($expected, $parts[1])) return null;

    $encoded = strtr($parts[0], '-_', '+/');
    $encoded .= str_repeat('=', (4 - strlen($encoded) % 4) % 4);
    $decoded = base64_decode($encoded, true);
    if (!is_string($decoded)) return null;

    $payload = json_decode($decoded, true);
    if (!is_array($payload)) return null;

    $issuedAt = (int)($payload['iat'] ?? 0);
    if ($issuedAt < time() - 600 || $issuedAt > time() + 30) return null;
    if (!preg_match('/^[a-f0-9]{32}$/', (string)($payload['nonce'] ?? ''))) return null;
    if (!in_array((string)($payload['mode'] ?? ''), ['login', 'link'], true)) return null;
    if (($payload['mode'] ?? '') === 'link' && trim((string)($payload['userId'] ?? '')) === '') return null;

    return $payload;
}

function bc_discord_state_cookie(string $value = '', bool $clear = false): void {
    global $config;

    $basePath = '/' . trim((string)($config['base_path'] ?? '/bapi'), '/');
    $siteUrl = (string)($config['site_url'] ?? '');
    setcookie('bc_discord_oauth_state', $clear ? '' : $value, [
        'expires' => $clear ? time() - 3600 : time() + 600,
        'path' => $basePath . '/api/auth/discord/callback',
        'secure' => str_starts_with($siteUrl, 'https://'),
        'httponly' => true,
        'samesite' => 'Lax',
    ]);
}

function bc_discord_redirect(string $route, array $query = []): void {
    global $config;

    $siteUrl = rtrim((string)($config['site_url'] ?? ''), '/');
    $url = $siteUrl . '/' . ltrim($route, '/');
    if ($query) $url .= '?' . http_build_query($query, '', '&', PHP_QUERY_RFC3986);

    header('Cache-Control: no-store, max-age=0');
    header('Location: ' . $url, true, 302);
    exit;
}

function bc_discord_frontend_error(string $mode, string $error): void {
    $route = $mode === 'link' ? '/settings' : '/login';
    bc_discord_redirect($route, ['discord_error' => $error]);
}

function bc_discord_request_json(string $url, ?array $postFields = null, string $accessToken = ''): array {
    if (!function_exists('curl_init')) {
        throw new RuntimeException('PHP cURL extension is required for Discord OAuth.');
    }

    $headers = ['Accept: application/json', 'User-Agent: BinerCraft-OAuth/1.0'];
    if ($accessToken !== '') $headers[] = 'Authorization: Bearer ' . $accessToken;

    $handle = curl_init($url);
    if ($handle === false) throw new RuntimeException('Could not initialize Discord API request.');

    $options = [
        CURLOPT_RETURNTRANSFER => true,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_CONNECTTIMEOUT => 8,
        CURLOPT_TIMEOUT => 15,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_HTTPHEADER => $headers,
    ];

    if ($postFields !== null) {
        $options[CURLOPT_POST] = true;
        $options[CURLOPT_POSTFIELDS] = http_build_query($postFields, '', '&', PHP_QUERY_RFC3986);
        $options[CURLOPT_HTTPHEADER][] = 'Content-Type: application/x-www-form-urlencoded';
    }

    curl_setopt_array($handle, $options);
    $response = curl_exec($handle);
    $status = (int)curl_getinfo($handle, CURLINFO_HTTP_CODE);
    $curlError = curl_error($handle);
    curl_close($handle);

    if (!is_string($response) || $status < 200 || $status >= 300) {
        throw new RuntimeException('Discord API request failed (HTTP ' . $status . '). ' . $curlError);
    }

    $decoded = json_decode($response, true);
    if (!is_array($decoded)) throw new RuntimeException('Discord API returned invalid JSON.');
    return $decoded;
}

function bc_discord_avatar_url(string $discordId, string $avatarHash): string {
    if ($avatarHash === '') return '';
    $extension = str_starts_with($avatarHash, 'a_') ? 'gif' : 'png';
    return 'https://cdn.discordapp.com/avatars/' . rawurlencode($discordId) . '/'
        . rawurlencode($avatarHash) . '.' . $extension . '?size=256';
}

/* Start Discord sign-in. Account linking requires the current Bearer-authenticated user. */
if ($method === 'GET' && $path === '/api/auth/discord') {
    $settings = bc_discord_settings();
    $mode = strtolower(trim((string)($_GET['mode'] ?? 'login')));
    if (!in_array($mode, ['login', 'link'], true)) fail('Invalid Discord OAuth mode.', 400);

    if (!$settings['configured']) {
        if ($mode === 'link') fail('Discord OAuth is not configured on this server.', 503);
        bc_discord_frontend_error('login', 'config_missing');
    }

    $statePayload = [
        'iat' => time(),
        'nonce' => bin2hex(random_bytes(16)),
        'mode' => $mode,
    ];

    if ($mode === 'link') {
        $auth = current_auth(true);
        $userIndex = find_record('users', (string)($auth['sub'] ?? ''));
        if ($userIndex === null) fail('User not found.', 404);

        $existingDiscordId = (string)($db['users'][$userIndex]['discordId'] ?? '');
        if ($existingDiscordId !== '') fail('A Discord account is already linked. Contact support to change it.', 409);

        $statePayload['userId'] = (string)$db['users'][$userIndex]['id'];
    }

    $state = bc_discord_state_create($statePayload);
    bc_discord_state_cookie($state);
    $params = [
        'client_id' => $settings['client_id'],
        'redirect_uri' => $settings['redirect_uri'],
        'response_type' => 'code',
        'scope' => 'identify email',
        'state' => $state,
    ];
    $authorizeUrl = 'https://discord.com/oauth2/authorize?' . http_build_query($params, '', '&', PHP_QUERY_RFC3986);

    if ($mode === 'link') respond(['url' => $authorizeUrl]);
    header('Cache-Control: no-store, max-age=0');
    header('Location: ' . $authorizeUrl, true, 302);
    exit;
}

/* Discord redirects here after consent. The OAuth code is exchanged server-side only. */
if ($method === 'GET' && $path === '/api/auth/discord/callback') {
    $settings = bc_discord_settings();
    $rawState = (string)($_GET['state'] ?? '');
    $state = bc_discord_state_read($rawState);
    $mode = (string)($state['mode'] ?? 'login');
    $stateCookie = (string)($_COOKIE['bc_discord_oauth_state'] ?? '');

    if (!$settings['configured']) {
        bc_discord_state_cookie('', true);
        bc_discord_frontend_error($mode, 'config_missing');
    }
    if ($state === null || $stateCookie === '' || !hash_equals($stateCookie, $rawState)) {
        bc_discord_state_cookie('', true);
        bc_discord_frontend_error($mode, 'invalid_state');
    }
    bc_discord_state_cookie('', true);

    if (isset($_GET['error'])) {
        bc_discord_frontend_error($mode, 'cancelled');
    }

    $authorizationCode = trim((string)($_GET['code'] ?? ''));
    if ($authorizationCode === '' || strlen($authorizationCode) > 2048) {
        bc_discord_frontend_error($mode, 'missing_code');
    }

    try {
        $tokenResponse = bc_discord_request_json('https://discord.com/api/oauth2/token', [
            'client_id' => $settings['client_id'],
            'client_secret' => $settings['client_secret'],
            'grant_type' => 'authorization_code',
            'code' => $authorizationCode,
            'redirect_uri' => $settings['redirect_uri'],
        ]);

        $accessToken = trim((string)($tokenResponse['access_token'] ?? ''));
        if ($accessToken === '') throw new RuntimeException('Discord did not return an access token.');

        $discordUser = bc_discord_request_json('https://discord.com/api/v10/users/@me', null, $accessToken);
    } catch (Throwable $exception) {
        error_log('[BinerCraft Discord OAuth] ' . $exception->getMessage());
        bc_discord_frontend_error($mode, 'provider_failed');
    }

    $discordId = trim((string)($discordUser['id'] ?? ''));
    $discordEmail = strtolower(trim((string)($discordUser['email'] ?? '')));
    if (!preg_match('/^\d{15,22}$/', $discordId)) bc_discord_frontend_error($mode, 'invalid_profile');
    if (($discordUser['verified'] ?? false) !== true || !filter_var($discordEmail, FILTER_VALIDATE_EMAIL)) {
        bc_discord_frontend_error($mode, 'email_not_verified');
    }

    if ($mode === 'link') {
        $linkUserIndex = find_record('users', (string)($state['userId'] ?? ''));
        if ($linkUserIndex === null) bc_discord_frontend_error('link', 'account_missing');

        foreach ($db['users'] as $otherIndex => $otherUser) {
            if ($otherIndex !== $linkUserIndex && (string)($otherUser['discordId'] ?? '') === $discordId) {
                bc_discord_frontend_error('link', 'account_conflict');
            }
        }

        $currentDiscordId = (string)($db['users'][$linkUserIndex]['discordId'] ?? '');
        if ($currentDiscordId !== '' && !hash_equals($currentDiscordId, $discordId)) {
            bc_discord_frontend_error('link', 'already_linked');
        }

        $db['users'][$linkUserIndex]['discordId'] = $discordId;
        $dbDirty = true;
        save_db();
        bc_discord_redirect('/settings', ['discord' => 'linked']);
    }

    $userIndex = null;
    foreach ($db['users'] as $index => $candidate) {
        if ((string)($candidate['discordId'] ?? '') === $discordId) {
            $userIndex = $index;
            break;
        }
    }

    if ($userIndex === null) {
        // Only a Discord-verified email may be used to connect an existing BinerCraft account.
        $emailIndex = user_index($discordEmail);
        if ($emailIndex !== null) {
            $linkedDiscordId = (string)($db['users'][$emailIndex]['discordId'] ?? '');
            if ($linkedDiscordId !== '' && !hash_equals($linkedDiscordId, $discordId)) {
                bc_discord_frontend_error('login', 'account_conflict');
            }

            $db['users'][$emailIndex]['discordId'] = $discordId;
            $dbDirty = true;
            $userIndex = $emailIndex;
        } else {
            $discordUsername = trim((string)($discordUser['username'] ?? ''));
            $baseUsername = preg_replace('/[^a-zA-Z0-9_-]/', '', $discordUsername) ?: '';
            if (strlen($baseUsername) < 3) $baseUsername = 'discord' . substr($discordId, -6);
            $baseUsername = substr($baseUsername, 0, 24);

            $username = $baseUsername;
            $suffix = substr(hash('sha256', $discordId), 0, 6);
            $attempt = 0;
            while (user_index($username) !== null) {
                $attempt++;
                $candidateSuffix = $attempt === 1 ? $suffix : substr(hash('sha256', $discordId . ':' . $attempt), 0, 6);
                $username = substr($baseUsername, 0, 24) . '_' . $candidateSuffix;
                if ($attempt > 20) bc_discord_frontend_error('login', 'username_conflict');
            }

            $displayName = trim((string)($discordUser['global_name'] ?? ''));
            if ($displayName === '') $displayName = $discordUsername !== '' ? $discordUsername : $username;

            $newUser = [
                'id' => make_id(),
                'username' => $username,
                'email' => $discordEmail,
                'displayName' => mb_substr($displayName, 0, 80, 'UTF-8'),
                'role' => 'user',
                'wallet' => 0,
                'avatar' => bc_discord_avatar_url($discordId, (string)($discordUser['avatar'] ?? '')),
                'passwordHash' => password_hash(bin2hex(random_bytes(32)), PASSWORD_DEFAULT),
                'discordId' => $discordId,
                'createdAt' => now_iso(),
            ];

            $db['users'][] = $newUser;
            $dbDirty = true;
            $userIndex = count($db['users']) - 1;
        }
    }

    $user = $db['users'][$userIndex];
    $db['discordAuthCodes'] = array_values(array_filter(
        is_array($db['discordAuthCodes'] ?? null) ? $db['discordAuthCodes'] : [],
        static fn($entry) => is_array($entry) && (int)($entry['expiresAt'] ?? 0) > time()
    ));

    $handoffCode = bin2hex(random_bytes(32));
    $db['discordAuthCodes'][] = [
        'codeHash' => hash('sha256', $handoffCode),
        'userId' => (string)$user['id'],
        'expiresAt' => time() + 180,
    ];
    $dbDirty = true;
    save_db();

    bc_discord_redirect('/login', ['discord_code' => $handoffCode]);
}

/* Exchange a short-lived, single-use handoff code for the normal BinerCraft JWT. */
if ($method === 'POST' && $path === '/api/auth/discord/exchange') {
    $handoffCode = trim((string)($b['code'] ?? ''));
    if (!preg_match('/^[a-f0-9]{64}$/', $handoffCode)) fail('Discord sign-in code is invalid or expired.', 401);

    $codeHash = hash('sha256', $handoffCode);
    $codeIndex = null;
    foreach (($db['discordAuthCodes'] ?? []) as $index => $entry) {
        if (is_array($entry) && hash_equals((string)($entry['codeHash'] ?? ''), $codeHash)) {
            $codeIndex = $index;
            break;
        }
    }
    if ($codeIndex === null) fail('Discord sign-in code is invalid or expired.', 401);

    $entry = $db['discordAuthCodes'][$codeIndex];
    array_splice($db['discordAuthCodes'], $codeIndex, 1);
    $userIndex = find_record('users', (string)($entry['userId'] ?? ''));
    $dbDirty = true;
    save_db();

    if ($userIndex === null || (int)($entry['expiresAt'] ?? 0) <= time()) {
        fail('Discord sign-in code is invalid or expired.', 401);
    }

    $user = $db['users'][$userIndex];
    respond(['user' => safe_user($user), 'token' => create_token($user)]);
}
