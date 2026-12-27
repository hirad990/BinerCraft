# راهنمای انتشار BinerCraft

## نیازمندی‌ها
- هاست Apache/cPanel با PHP 8.1 یا جدیدتر و افزونه‌های PDO MySQL (`pdo_mysql`)، JSON، OpenSSL، cURL و mbstring
- فعال بودن `mod_rewrite` و اجازهٔ استفاده از `.htaccess`
- HTTPS برای دامنهٔ `binercraft.ir`

## ساخت خروجی
با هر Push به شاخه‌های `three`، `master` یا `main`، GitHub Actions ساخت Frontend و بررسی Syntax فایل‌های PHP را اجرا می‌کند. Artifact جدید فقط خروجی Frontend را با نام `BinerCraft-frontend-dist` تولید می‌کند؛ این Workflow به‌صورت خودکار روی هاست Deploy نمی‌کند.

Artifact شامل فایل‌های خروجی Frontend است. پوشهٔ `bapi/` باید جداگانه از سورس شاخهٔ `three` در کنار فایل‌های Frontend در `public_html/bapi/` قرار بگیرد. Backend و فایل دیتابیس را با Artifact فرانت‌اند جایگزین نکن.

## نصب روی هاست
1. فایل BinerCraft-frontend-dist.zip را در public_html استخراج کن.
2. فایل‌های Backend شاخه three را در public_html/bapi قرار بده؛ پوشه data و فایل data/.auth-secret را بازنویسی نکن. اطلاعات واقعی دیتابیس را در فایل خصوصی config.local.php یا Environment Variables نگه دار؛ فایل config.local.php.example فقط نمونه است و باید روی هاست به config.local.php کپی و تکمیل شود.
3. فایل bapi/config.local.php را از روی config.local.php.example بساز و db_driver را mariadb قرار بده. مقادیر db_host، db_port، db_name، db_user، db_pass و db_table باید به دیتابیس فعلی اشاره کنند؛ نام جدول binercraft_state است. admin_password را نیز فقط در همین فایل خصوصی با رمز قوی تنظیم کن. فایل config.local.php در Git نادیده گرفته شده و از وب قابل دریافت نیست. کلید JWT در bapi/data/.auth-secret ساخته می‌شود و نباید وارد Git شود.
4. مقدار ZARINPAL_MERCHANT_ID را در Environment Variables هاست تنظیم کن؛ در صورت نبود امکان تنظیم متغیر محیطی، مقدار merchant_id را فقط در فایل تنظیمات خصوصی هاست قرار بده. sandbox فعلاً باید true بماند.
## ورود و اتصال حساب Discord

1. در Discord Developer Portal یک Application بساز و در بخش OAuth2 یک Redirect URL دقیقاً برابر با `https://binercraft.ir/bapi/api/auth/discord/callback` ثبت کن.
2. مقدار Client ID و Client Secret را فقط در تنظیمات خصوصی هاست قرار بده؛ می‌توانی متغیرهای محیطی `DISCORD_CLIENT_ID` و `DISCORD_CLIENT_SECRET` را تنظیم کنی.
3. در صورت نیاز به آدرس سفارشی Callback، متغیر `DISCORD_REDIRECT_URI` را هم تعریف کن. این مقدار باید دقیقاً با Redirect URL ثبت‌شده در Developer Portal یکسان باشد. در غیر این صورت، API آدرس پیش‌فرض بالا را از `site_url` و `base_path` می‌سازد.
4. مجوزهای OAuth موردنیاز `identify` و `email` هستند. فقط ایمیل تأییدشدهٔ Discord برای ساخت حساب یا اتصال خودکار به حساب موجود پذیرفته می‌شود.
5. کاربر می‌تواند از صفحهٔ ورود یا ثبت‌نام با Discord وارد شود؛ اولین ورود یک حساب BinerCraft می‌سازد. کاربران فعلی نیز از «تنظیمات حساب» می‌توانند Discord را به حساب موجود متصل کنند. شناسهٔ Discord به یک حساب BinerCraft محدود است.
6. Client Secret در PHP نگهداری می‌شود و هرگز به مرورگر ارسال نمی‌شود. نتیجهٔ OAuth با state امضاشده بررسی و توکن ورود از یک کد یک‌بارمصرف با اعتبار سه دقیقه‌ای تحویل فرانت‌اند می‌شود.

5. از مسیر https://binercraft.ir/bapi/api/health پاسخ status: ok و database: mariadb را بررسی کن. اگر API پاسخ 503 داد، مقدار diagnostic در پاسخ JSON را بررسی کن: DB_CONFIG_INCOMPLETE یعنی تنظیمات خصوصی ناقص است، DB_AUTH_FAILED یعنی نام کاربری/رمز دیتابیس رد شده، DB_DATABASE_NOT_FOUND یعنی نام دیتابیس اشتباه است، DB_PERMISSION_DENIED یعنی کاربر مجوز کافی ندارد، DB_HOST_UNREACHABLE یعنی اتصال به میزبان دیتابیس برقرار نمی‌شود و DB_SCHEMA_MISMATCH یعنی ساختار جدول با مدل مورد انتظار سازگار نیست. سپس تست‌های ورود، پنل مدیریت و سفارش آزمایشی را انجام بده.

## ورود مدیریت
نام کاربری اولیه در `config.php` برابر `hirad990` است. رمز ورود همان مقداری است که در `admin_password` تنظیم می‌کنی.

## ذخیره‌سازی MariaDB
MariaDB منبع اصلی داده است. API در اولین اجرا جدول `binercraft_state` را با ستون `payload` از نوع `LONGTEXT` ایجاد می‌کند و وضعیت برنامه را در ردیف `id=1` به‌صورت تراکنشی نگه می‌دارد. اگر جدول هنوز ردیف نداشته باشد، دادهٔ موجود `bapi/data/db.json` فقط برای مقداردهی اولیه وارد می‌شود؛ پس از آن خواندن و نوشتن‌ها از MariaDB انجام می‌شوند. پیش از Deploy از دیتابیس در cPanel یا phpMyAdmin خروجی پشتیبان بگیر. فایل `config.php` و رمزهای MariaDB را در GitHub قرار نده.

## نکتهٔ پرداخت
اتصال بله در این نسخه فقط URL پرداخت تنظیم‌شده را به فرانت‌اند تحویل می‌دهد؛ این پیاده‌سازی جایگزین API رسمی ایجاد فاکتور، تأیید تراکنش و Callback امضاشدهٔ درگاه نیست. تا زمان تکمیل اتصال رسمی، پرداخت واقعی بله را فعال نکن.

## مهاجرت حساب‌های نسخهٔ Node.js
فایل دادهٔ همراه سورس ارسالی، برای کاربران اولیه رمز هش‌شده ندارد. نسخهٔ Node قبلی برای رمزهای ثبت‌شده از `scrypt` استفاده می‌کرد و PHP این بسته آن قالب قدیمی را خودکار تأیید نمی‌کند؛ بنابراین اگر دیتابیس واقعی هاست شامل حساب‌های ساخته‌شده در نسخهٔ Node است، پیش از جایگزینی دیتابیس برای آن حساب‌ها فرایند بازنشانی رمز لازم است. فایل `db.json` قبلی را بدون بررسی و پشتیبان‌گیری روی دادهٔ جدید کپی نکن. نشست‌های قبلی نیز پس از مهاجرت باید دوباره وارد شوند.


## کارکنان و سطح دسترسی

- مدیر از بخش مدیریت، تب «اعضای تیم» را باز می‌کند و کاربر موجود را به Staff تبدیل می‌کند.
- هر عضو تیم یک سمت (support، moderator، builder، developer، designer یا content_creator) و مجوزهای مستقل دارد.
- مجوزهای عملیاتی شامل مشاهده، پاسخ و مدیریت تیکت‌ها و مشاهده و بررسی درخواست‌های عضویت است.
- مسیر پنل کارکنان: /staff. تعلیق عضو تیم دسترسی API او را مسدود می‌کند.
- تغییرات نقش و مجوزها در گزارش Staff ثبت می‌شود.

## زرین‌پال Sandbox

- از REST API نسخه ۴ استفاده می‌شود: درخواست در /pg/v4/payment/request.json و تأیید در /pg/v4/payment/verify.json.
- آدرس پرداخت Sandbox از دامنه sandbox.zarinpal.com استفاده می‌کند.
- قیمت‌های سایت به تومان ذخیره می‌شوند؛ مبلغ ارسالی به درگاه به ریال (ضربدر ۱۰) تبدیل می‌شود.
- callback تنها پس از تأیید سمت سرور سفارش را paid می‌کند؛ از پارامتر بازگشت مرورگر به‌تنهایی برای تأیید خرید استفاده نمی‌شود.
- تا زمان تنظیم Merchant ID معتبر Sandbox و تست موفق callback/verify، پرداخت واقعی را فعال نکن.
