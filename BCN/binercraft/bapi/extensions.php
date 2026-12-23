<?php
if (!defined('BINERCRAFT_API_BOOTSTRAPPED')) {
    http_response_code(404);
    exit;
}

require_once __DIR__ . '/connector.php';

/* BinerCraft staff RBAC and ZarinPal sandbox extensions.
 * Product prices are stored in Toman and converted to Rial for ZarinPal.
 */
function bc_allowed_permissions(): array {
    return ['tickets.read', 'tickets.reply', 'tickets.manage', 'applications.read', 'applications.review'];
}
function bc_staff_roles(): array {
    return ['support', 'moderator', 'builder', 'developer', 'designer', 'content_creator'];
}
function bc_user_by_id(string $id): ?array {
    global $db;
    foreach (($db['users'] ?? []) as $user) if ((string)($user['id'] ?? '') === $id) return $user;
    return null;
}
function bc_permissions_for_user(array $user): array {
    if (($user['role'] ?? '') === 'admin') return bc_allowed_permissions();
    $permissions = is_array($user['permissions'] ?? null) ? $user['permissions'] : [];

    // Higher-level permissions include the capabilities needed to use them.
    if (in_array('tickets.manage', $permissions, true)) {
        $permissions[] = 'tickets.reply';
        $permissions[] = 'tickets.read';
    }
    if (in_array('tickets.reply', $permissions, true)) $permissions[] = 'tickets.read';
    if (in_array('applications.review', $permissions, true)) $permissions[] = 'applications.read';

    return array_values(array_intersect(bc_allowed_permissions(), array_unique($permissions)));
}
function bc_has_permission(array $auth, string $permission): bool {
    $user = bc_user_by_id((string)($auth['sub'] ?? ''));
    if (!$user) return false;
    if (($user['role'] ?? '') === 'admin') return true;
    if (($user['role'] ?? '') !== 'staff' || ($user['staffStatus'] ?? 'active') !== 'active') return false;
    return in_array($permission, bc_permissions_for_user($user), true);
}
function bc_is_staff_or_admin(array $auth): bool {
    $user = bc_user_by_id((string)($auth['sub'] ?? ''));
    return $user && in_array(($user['role'] ?? ''), ['admin', 'staff'], true)
        && (($user['role'] ?? '') !== 'staff' || ($user['staffStatus'] ?? 'active') === 'active');
}
function bc_require_permission(string $permission): array {
    $auth = current_auth(true);
    if (!bc_has_permission($auth, $permission)) fail('دسترسی لازم برای این عملیات را ندارید.', 403);
    return $auth;
}
function bc_staff_audit(string $actorId, string $targetId, string $action, array $details = []): void {
    global $db, $dbDirty;
    if (!isset($db['staffAudit']) || !is_array($db['staffAudit'])) $db['staffAudit'] = [];
    $db['staffAudit'][] = ['id' => make_id(), 'actorId' => $actorId, 'targetId' => $targetId, 'action' => $action, 'details' => $details, 'createdAt' => now_iso()];
    if (count($db['staffAudit']) > 500) $db['staffAudit'] = array_slice($db['staffAudit'], -500);
    $dbDirty = true;
}

/* Staff directory and role management. */
if ($method === 'GET' && $path === '/api/staff') {
    require_admin();
    $members = array_values(array_filter($db['users'], fn($u) => ($u['role'] ?? '') === 'staff'));
    usort($members, fn($a, $b) => strcmp((string)($a['username'] ?? ''), (string)($b['username'] ?? '')));
    respond(array_map('safe_user', $members));
}
if ($method === 'POST' && $path === '/api/staff') {
    $actor = require_admin();
    $id = trim((string)($b['userId'] ?? ''));
    $index = find_record('users', $id);
    if ($index === null) fail('کاربر موردنظر پیدا نشد.', 404);
    if (($db['users'][$index]['role'] ?? '') === 'admin') fail('حساب مدیر را نمی‌توان به عضو تیم تبدیل کرد.', 400);
    $staffRole = (string)($b['staffRole'] ?? 'support');
    if (!in_array($staffRole, bc_staff_roles(), true)) fail('نقش تیمی نامعتبر است.');
    $permissions = is_array($b['permissions'] ?? null) ? array_values(array_unique(array_intersect(bc_allowed_permissions(), $b['permissions']))) : [];
    if (!$permissions && $staffRole === 'support') $permissions = ['tickets.read', 'tickets.reply', 'tickets.manage'];
    $db['users'][$index]['role'] = 'staff';
    $db['users'][$index]['staffRole'] = $staffRole;
    $db['users'][$index]['permissions'] = $permissions;
    $db['users'][$index]['staffStatus'] = 'active';
    $db['users'][$index]['staffCreatedAt'] = $db['users'][$index]['staffCreatedAt'] ?? now_iso();
    $db['users'][$index]['staffUpdatedAt'] = now_iso();
    $dbDirty = true;
    bc_staff_audit((string)$actor['sub'], $id, 'staff.created', ['staffRole' => $staffRole, 'permissions' => $permissions]);
    respond(safe_user($db['users'][$index]), 201);
}
if (($staffId = route_id('/api/staff/:id', $path)) !== null && $method === 'PATCH') {
    $actor = require_admin();
    $index = find_record('users', $staffId);
    if ($index === null || ($db['users'][$index]['role'] ?? '') !== 'staff') fail('عضو تیم پیدا نشد.', 404);
    if (isset($b['staffRole'])) {
        $role = (string)$b['staffRole'];
        if (!in_array($role, bc_staff_roles(), true)) fail('نقش تیمی نامعتبر است.');
        $db['users'][$index]['staffRole'] = $role;
    }
    if (isset($b['permissions'])) {
        if (!is_array($b['permissions'])) fail('فهرست دسترسی‌ها نامعتبر است.');
        $db['users'][$index]['permissions'] = array_values(array_unique(array_intersect(bc_allowed_permissions(), $b['permissions'])));
    }
    if (isset($b['staffStatus'])) {
        $status = (string)$b['staffStatus'];
        if (!in_array($status, ['active', 'suspended'], true)) fail('وضعیت عضو تیم نامعتبر است.');
        $db['users'][$index]['staffStatus'] = $status;
    }
    $db['users'][$index]['staffUpdatedAt'] = now_iso();
    $dbDirty = true;
    bc_staff_audit((string)$actor['sub'], $staffId, 'staff.updated', [
        'staffRole' => $db['users'][$index]['staffRole'] ?? null,
        'permissions' => $db['users'][$index]['permissions'] ?? [],
        'staffStatus' => $db['users'][$index]['staffStatus'] ?? 'active',
    ]);
    respond(safe_user($db['users'][$index]));
}
if (($staffId = route_id('/api/staff/:id', $path)) !== null && $method === 'DELETE') {
    $actor = require_admin();
    $index = find_record('users', $staffId);
    if ($index === null || ($db['users'][$index]['role'] ?? '') !== 'staff') fail('عضو تیم پیدا نشد.', 404);
    $db['users'][$index]['role'] = 'user';
    unset($db['users'][$index]['staffRole'], $db['users'][$index]['permissions'], $db['users'][$index]['staffStatus'], $db['users'][$index]['staffUpdatedAt']);
    $dbDirty = true;
    bc_staff_audit((string)$actor['sub'], $staffId, 'staff.revoked');
    respond(['success' => true]);
}
if ($method === 'GET' && $path === '/api/staff/me') {
    $auth = current_auth(true);
    if (!bc_is_staff_or_admin($auth)) fail('این حساب عضو تیم نیست یا دسترسی آن تعلیق شده است.', 403);
    $user = bc_user_by_id((string)$auth['sub']);
    respond(['user' => safe_user($user), 'permissions' => bc_permissions_for_user($user), 'staffRoles' => bc_staff_roles()]);
}
if ($method === 'GET' && $path === '/api/staff/summary') {
    $auth = current_auth(true);
    if (!bc_is_staff_or_admin($auth)) fail('دسترسی اعضای تیم لازم است.', 403);
    $permissions = bc_permissions_for_user(bc_user_by_id((string)$auth['sub']));
    $ticketCount = in_array('tickets.read', $permissions, true)
        ? count(array_filter($db['tickets'] ?? [], fn($t) => !in_array(($t['status'] ?? 'open'), ['closed', 'resolved'], true))) : null;
    $applicationCount = in_array('applications.read', $permissions, true)
        ? count(array_filter($db['applications'] ?? [], fn($a) => in_array(($a['status'] ?? 'pending'), ['pending', 'reviewing'], true))) : null;
    respond(['openTickets' => $ticketCount, 'pendingApplications' => $applicationCount]);
}
if ($method === 'GET' && $path === '/api/staff/audit') {
    require_admin();
    respond(array_reverse($db['staffAudit'] ?? []));
}

/* Ticket queue permissions. Ordinary users still see and update their own tickets. */
if ($method === 'GET' && $path === '/api/tickets') {
    $auth = current_auth(true);
    $canReadAll = bc_has_permission($auth, 'tickets.read');
    $rows = $db['tickets'] ?? [];
    if (!$canReadAll) $rows = array_values(array_filter($rows, fn($t) => (string)($t['userId'] ?? '') === (string)$auth['sub']));
    usort($rows, fn($a, $b) => strcmp((string)($b['updatedAt'] ?? $b['createdAt'] ?? ''), (string)($a['updatedAt'] ?? $a['createdAt'] ?? '')));
    respond($rows);
}
if (($ticketId = route_id('/api/tickets/:id', $path)) !== null && $method === 'PATCH') {
    $auth = current_auth(true);
    $index = find_record('tickets', $ticketId);
    if ($index === null) fail('تیکت پیدا نشد.', 404);
    $ticket = &$db['tickets'][$index];
    $user = bc_user_by_id((string)$auth['sub']);
    $isOwner = (string)($ticket['userId'] ?? '') === (string)$auth['sub'];
    $isAdmin = ($user['role'] ?? '') === 'admin';
    $canReply = bc_has_permission($auth, 'tickets.reply');
    $canManage = bc_has_permission($auth, 'tickets.manage');
    if (!$isOwner && !$canReply) fail('اجازه دسترسی به این تیکت را ندارید.', 403);
    if ((isset($b['status']) || isset($b['priority'])) && !$canManage) fail('اجازه تغییر وضعیت تیکت را ندارید.', 403);
    if (isset($b['status'])) {
        $status = (string)$b['status'];
        if (!in_array($status, ['open', 'pending', 'resolved', 'closed'], true)) fail('وضعیت تیکت نامعتبر است.');
        $ticket['status'] = $status;
    }
    if (isset($b['priority'])) {
        $priority = (string)$b['priority'];
        if (!in_array($priority, ['low', 'normal', 'high'], true)) fail('اولویت تیکت نامعتبر است.');
        $ticket['priority'] = $priority;
    }
    if (trim((string)($b['message'] ?? '')) !== '') {
        $sender = $isAdmin ? 'admin' : ($canReply ? 'staff' : 'user');
        $entry = ['id' => make_id(), 'sender' => $sender, 'message' => trim((string)$b['message']), 'createdAt' => now_iso()];
        if (!isset($ticket['messages']) || !is_array($ticket['messages'])) $ticket['messages'] = [];
        $ticket['messages'][] = $entry;
        $ticket['replies'] = $ticket['messages'];
        $ticket['updatedAt'] = now_iso();
        add_notification($sender === 'user' ? 'پاسخ جدید به تیکت' : 'پاسخ پشتیبانی', $sender === 'user' ? 'کاربر به تیکت «' . ($ticket['subject'] ?? '') . '» پاسخ داد.' : 'تیم پشتیبانی به تیکت «' . ($ticket['subject'] ?? '') . '» پاسخ داد.', (string)($ticket['userId'] ?? ''), 'support');
    }
    $dbDirty = true;
    $result = $ticket;
    unset($ticket);
    respond($result);
}

/* Only staff with review permissions may see or process the team application queue. */
if ($method === 'GET' && $path === '/api/applications') {
    bc_require_permission('applications.read');
    $rows = $db['applications'] ?? [];
    usort($rows, fn($a, $b) => strcmp((string)($b['createdAt'] ?? ''), (string)($a['createdAt'] ?? '')));
    respond($rows);
}
if (($applicationId = route_id('/api/applications/:id', $path)) !== null && $method === 'PATCH') {
    $actor = bc_require_permission('applications.review');
    $index = find_record('applications', $applicationId);
    if ($index === null) fail('درخواست پیدا نشد.', 404);
    if (isset($b['status'])) {
        $status = (string)$b['status'];
        if (!in_array($status, ['pending', 'reviewing', 'accepted', 'rejected'], true)) fail('وضعیت درخواست نامعتبر است.');
        $db['applications'][$index]['status'] = $status;
    }
    if (($db['applications'][$index]['status'] ?? '') === 'accepted') {
        $appUserId = (string)($db['applications'][$index]['userId'] ?? '');
        $userIndex = find_record('users', $appUserId);
        if ($userIndex !== null && ($db['users'][$userIndex]['role'] ?? '') === 'user') {
            $position = strtolower(trim((string)($db['applications'][$index]['position'] ?? '')));
            $roleMap = [
                'helper' => 'support',
                'support' => 'support',
                'moderator' => 'moderator',
                'builder' => 'builder',
                'developer' => 'developer',
                'designer' => 'designer',
                'content creator' => 'content_creator',
                'content_creator' => 'content_creator',
            ];
            $staffRole = $roleMap[$position] ?? 'support';
            $permissions = in_array($staffRole, ['support', 'moderator'], true)
                ? ['tickets.read', 'tickets.reply', 'tickets.manage'] : [];
            $db['users'][$userIndex]['role'] = 'staff';
            $db['users'][$userIndex]['staffRole'] = $staffRole;
            $db['users'][$userIndex]['permissions'] = $permissions;
            $db['users'][$userIndex]['staffStatus'] = 'active';
            $db['users'][$userIndex]['staffCreatedAt'] = now_iso();
            $db['users'][$userIndex]['staffUpdatedAt'] = now_iso();
            bc_staff_audit((string)$actor['sub'], $appUserId, 'staff.created.from_application', [
                'applicationId' => $applicationId, 'staffRole' => $staffRole, 'permissions' => $permissions,
            ]);
        }
    }
    if (isset($b['staffNote'])) $db['applications'][$index]['staffNote'] = mb_substr(trim((string)$b['staffNote']), 0, 3000);
    $db['applications'][$index]['updatedAt'] = now_iso();
    $dbDirty = true;
    add_notification('وضعیت درخواست عضویت تغییر کرد', 'وضعیت درخواست شما به «' . (string)($db['applications'][$index]['status'] ?? '') . '» تغییر یافت.' . (!empty($b['staffNote']) ? ' یادداشت تیم: ' . (string)$b['staffNote'] : ''), (string)$db['applications'][$index]['userId'], 'application');
    bc_staff_audit((string)$actor['sub'], (string)$db['applications'][$index]['userId'], 'application.reviewed', ['applicationId' => $applicationId, 'status' => $db['applications'][$index]['status']]);
    respond($db['applications'][$index]);
}

/* ZarinPal REST v4 payment helpers. */
function bc_zarinpal_http(string $url, array $payload): array {
    if (!function_exists('curl_init')) return ['ok' => false, 'message' => 'PHP cURL extension is required.'];
    $json = json_encode($payload, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    if ($json === false) return ['ok' => false, 'message' => 'Could not encode payment request.'];
    $curl = curl_init($url);
    curl_setopt_array($curl, [
        CURLOPT_POST => true, CURLOPT_POSTFIELDS => $json, CURLOPT_RETURNTRANSFER => true,
        CURLOPT_HTTPHEADER => ['Content-Type: application/json', 'Accept: application/json', 'User-Agent: BinerCraft/2.0 ZarinPal-v4'],
        CURLOPT_CONNECTTIMEOUT => 8, CURLOPT_TIMEOUT => 20, CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2,
    ]);
    $raw = curl_exec($curl);
    $curlError = curl_error($curl);
    $httpCode = (int)curl_getinfo($curl, CURLINFO_HTTP_CODE);
    curl_close($curl);
    if ($raw === false) return ['ok' => false, 'message' => $curlError ?: 'Payment provider connection failed.'];
    $data = json_decode((string)$raw, true);
    if (!is_array($data)) return ['ok' => false, 'message' => 'Payment provider returned an invalid response.', 'httpCode' => $httpCode];
    return ['ok' => $httpCode >= 200 && $httpCode < 300, 'httpCode' => $httpCode, 'data' => $data];
}
function bc_payment_result_redirect(string $status, string $orderId, string $message = ''): void {
    global $config;
    $siteUrl = rtrim((string)($config['site_url'] ?? 'https://binercraft.ir'), '/');
    $query = http_build_query(['status' => $status, 'order' => $orderId, 'message' => $message]);
    header('Location: ' . $siteUrl . '/payment/result?' . $query, true, 303);
    exit;
}

if ($method === 'POST' && $path === '/api/payments/zarinpal/request') {
    $auth = current_auth(true);
    $gateway = is_array($config['zarinpal'] ?? null) ? $config['zarinpal'] : [];
    $sandbox = ($gateway['sandbox'] ?? true) !== false;
    if (!$sandbox) fail('این نسخه برای محیط Sandbox تنظیم شده است؛ فعال‌سازی درگاه واقعی جداگانه لازم است.', 503);
    $merchantId = trim((string)($gateway['merchant_id'] ?? ''));
    if ($merchantId === '') fail('شناسه پذیرنده Sandbox تنظیم نشده است. مقدار ZARINPAL_MERCHANT_ID را در تنظیمات PHP قرار دهید.', 503);

    $items = is_array($b['items'] ?? null) ? $b['items'] : [];
    if (!$items) fail('سبد خرید خالی است.');
    $normalized = [];
    $subtotal = 0.0;
    foreach ($items as $item) {
        $productId = trim((string)($item['productId'] ?? ''));
        $product = null;
        foreach ($db['products'] as $candidate) {
            if ((string)($candidate['id'] ?? '') === $productId && ($candidate['active'] ?? true) !== false) { $product = $candidate; break; }
        }
        if (!$product) fail('یکی از محصولات سبد خرید معتبر نیست.', 404);
        $quantity = (int)($item['quantity'] ?? 1);
        if ($quantity < 1 || $quantity > 100) fail('تعداد محصول نامعتبر است.');
        $unitPrice = max(0, (float)($product['price'] ?? 0));
        $subtotal += $unitPrice * $quantity;
        $normalized[] = ['id' => make_id(), 'productId' => $productId, 'name' => (string)($product['name'] ?? ''), 'price' => $unitPrice, 'quantity' => $quantity];
    }
    bc_minecraft_require_linked($normalized, (string)$auth['sub']);
    $discountCode = strtoupper(trim((string)($b['discountCode'] ?? '')));
    $discountAmount = 0.0;
    if ($discountCode !== '') {
        $discountIndex = null;
        foreach ($db['discounts'] as $i => $discount) {
            if (strtoupper((string)($discount['code'] ?? '')) !== $discountCode || ($discount['active'] ?? true) === false) continue;
            if (!empty($discount['expiryDate']) && $discount['expiryDate'] < date('Y-m-d')) continue;
            if (!empty($discount['maxUses']) && (int)($discount['usedCount'] ?? 0) >= (int)$discount['maxUses']) continue;
            $value = max(0, (float)($discount['discount'] ?? 0));
            $discountAmount = strtolower((string)($discount['type'] ?? 'fixed')) === 'percent'
                ? $subtotal * min(100, $value) / 100 : min($subtotal, $value);
            $discountIndex = $i;
            break;
        }
        if ($discountIndex === null) fail('کد تخفیف معتبر نیست یا منقضی شده است.', 404);
    }
    $totalToman = max(0, (int)round($subtotal - $discountAmount));
    if ($totalToman < 100) fail('مبلغ سفارش برای پرداخت معتبر نیست.');
    $orderId = make_id();
    $amountRial = $totalToman * 10;
    $db['orders'][] = [
        'id' => $orderId, 'userId' => (string)$auth['sub'], 'username' => (string)$auth['username'],
        'subtotal' => $subtotal, 'discount' => $discountAmount, 'discountCode' => $discountCode ?: null,
        'total' => $totalToman, 'amountToman' => $totalToman, 'amountRial' => $amountRial,
        'status' => 'pending_payment', 'paymentStatus' => 'pending', 'paymentMethod' => 'zarinpal_sandbox',
        'paymentProvider' => 'zarinpal', 'authority' => '', 'paymentRef' => null,
        'items' => $normalized, 'createdAt' => now_iso(), 'updatedAt' => now_iso(),
    ];
    bc_minecraft_queue_order($normalized, (string)$auth['sub'], $orderId, 'waiting_payment');
    $dbDirty = true;
    save_db();

    $base = 'https://sandbox.zarinpal.com';
    $callback = rtrim((string)($config['site_url'] ?? 'https://binercraft.ir'), '/') . rtrim((string)($config['base_path'] ?? '/bapi'), '/') . '/api/payments/zarinpal/callback';
    $payload = [
        'merchant_id' => $merchantId, 'amount' => $amountRial, 'callback_url' => $callback,
        'description' => 'BinerCraft order ' . substr($orderId, -8), 'metadata' => ['order_id' => $orderId],
    ];
    $email = (string)($b['email'] ?? '');
    if ($email !== '' && filter_var($email, FILTER_VALIDATE_EMAIL)) $payload['metadata']['email'] = $email;
    $response = bc_zarinpal_http($base . '/pg/v4/payment/request.json', $payload);
    $providerData = $response['data'] ?? [];
    $code = (int)($providerData['data']['code'] ?? 0);
    $authority = (string)($providerData['data']['authority'] ?? '');
    if (!$response['ok'] || $code !== 100 || $authority === '') {
        $index = find_record('orders', $orderId);
        if ($index !== null) {
            $db['orders'][$index]['status'] = 'payment_request_failed';
            $db['orders'][$index]['paymentStatus'] = 'failed';
            $db['orders'][$index]['providerError'] = (string)($providerData['errors']['message'] ?? $response['message'] ?? 'ZarinPal request failed');
            $db['orders'][$index]['updatedAt'] = now_iso();
            $dbDirty = true;
        }
        fail('ساخت درخواست پرداخت در زرین‌پال ناموفق بود. تنظیمات Sandbox و پاسخ درگاه را بررسی کنید.', 502, ['providerCode' => $providerData['errors']['code'] ?? $code]);
    }
    $index = find_record('orders', $orderId);
    $db['orders'][$index]['authority'] = $authority;
    $db['orders'][$index]['updatedAt'] = now_iso();
    $dbDirty = true;
    respond(['success' => true, 'orderId' => $orderId, 'paymentUrl' => $base . '/pg/StartPay/' . rawurlencode($authority), 'amountToman' => $totalToman, 'sandbox' => true]);
}

if ($method === 'GET' && $path === '/api/payments/zarinpal/callback') {
    $authority = trim((string)($_GET['Authority'] ?? $_GET['authority'] ?? ''));
    $status = strtoupper(trim((string)($_GET['Status'] ?? $_GET['status'] ?? '')));
    if ($authority === '') bc_payment_result_redirect('failed', '', 'شناسه پیگیری پرداخت دریافت نشد.');
    $orderIndex = null;
    foreach ($db['orders'] as $i => $order) {
        if (($order['paymentProvider'] ?? '') === 'zarinpal' && (string)($order['authority'] ?? '') !== '' && hash_equals((string)$order['authority'], $authority)) { $orderIndex = $i; break; }
    }
    if ($orderIndex === null) bc_payment_result_redirect('failed', '', 'سفارش مرتبط با پرداخت پیدا نشد.');
    $orderId = (string)$db['orders'][$orderIndex]['id'];
    if (($db['orders'][$orderIndex]['paymentStatus'] ?? '') === 'verified') bc_payment_result_redirect('success', $orderId);
    if ($status !== 'OK') {
        $db['orders'][$orderIndex]['status'] = 'payment_cancelled';
        $db['orders'][$orderIndex]['paymentStatus'] = 'cancelled';
        $db['orders'][$orderIndex]['updatedAt'] = now_iso();
        $dbDirty = true;
        bc_payment_result_redirect('failed', $orderId, 'پرداخت توسط کاربر تکمیل نشد.');
    }
    $gateway = is_array($config['zarinpal'] ?? null) ? $config['zarinpal'] : [];
    $merchantId = trim((string)($gateway['merchant_id'] ?? ''));
    $amountRial = (int)($db['orders'][$orderIndex]['amountRial'] ?? 0);
    $verification = bc_zarinpal_http('https://sandbox.zarinpal.com/pg/v4/payment/verify.json', [
        'merchant_id' => $merchantId, 'amount' => $amountRial, 'authority' => $authority,
    ]);
    $verifyData = $verification['data'] ?? [];
    $verifyCode = (int)($verifyData['data']['code'] ?? 0);
    if (!$verification['ok'] || !in_array($verifyCode, [100, 101], true)) {
        $db['orders'][$orderIndex]['status'] = 'payment_verification_failed';
        $db['orders'][$orderIndex]['paymentStatus'] = 'failed';
        $db['orders'][$orderIndex]['providerError'] = (string)($verifyData['errors']['message'] ?? $verification['message'] ?? 'Payment verification failed');
        $db['orders'][$orderIndex]['updatedAt'] = now_iso();
        $dbDirty = true;
        bc_payment_result_redirect('failed', $orderId, 'تأیید پرداخت ناموفق بود. سفارش پرداخت‌شده ثبت نشد.');
    }
    $order = &$db['orders'][$orderIndex];
    $order['status'] = 'paid';
    $order['paymentStatus'] = 'verified';
    $order['paymentRef'] = (string)($verifyData['data']['ref_id'] ?? '');
    $order['verifiedAt'] = now_iso();
    $order['updatedAt'] = now_iso();
    $reference = (string)($order['paymentRef'] ?: $authority);
    $alreadyRecorded = false;
    foreach (($db['transactions'] ?? []) as $transaction) {
        if ((string)($transaction['referenceCode'] ?? '') === $reference) { $alreadyRecorded = true; break; }
    }
    if (!$alreadyRecorded) {
        $db['transactions'][] = [
            'id' => make_id(), 'userId' => (string)$order['userId'], 'amount' => (float)$order['total'],
            'type' => 'purchase', 'status' => 'completed', 'referenceCode' => $reference,
            'paymentMethod' => 'zarinpal_sandbox', 'createdAt' => now_iso(),
        ];
    }
    if ($discountCode = (string)($order['discountCode'] ?? '')) {
        foreach ($db['discounts'] as &$discountRow) {
            if (strtoupper((string)($discountRow['code'] ?? '')) === $discountCode) {
                $discountRow['usedCount'] = (int)($discountRow['usedCount'] ?? 0) + 1;
                break;
            }
        }
        unset($discountRow);
    }
    $productIds = array_map(fn($item) => (string)($item['productId'] ?? ''), $order['items'] ?? []);
    $db['cart'] = array_values(array_filter($db['cart'] ?? [], fn($item) =>
        (string)($item['userId'] ?? '') !== (string)$order['userId'] ||
        !in_array((string)($item['productId'] ?? ''), $productIds, true)
    ));
    add_notification('پرداخت سفارش تأیید شد', 'سفارش ' . substr($orderId, -8) . ' با موفقیت پرداخت شد.', (string)$order['userId'], 'order');
    unset($order);
    bc_minecraft_activate_order($orderId);
    $dbDirty = true;
    bc_payment_result_redirect('success', $orderId);
}
