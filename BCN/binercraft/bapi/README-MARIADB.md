# BinerCraft PHP API — MariaDB mode

The API keeps its existing `/api/...` route contract under the `/bapi` prefix. MariaDB mode is enabled in `config.php` with `db_driver => 'mariadb'`.

## cPanel setup

1. Create a MariaDB database and a database user in cPanel. Assign the user all privileges on that database.
2. Make sure the active PHP version has `pdo_mysql` enabled.
3. Set `db_host`, `db_port`, `db_name`, `db_user`, and `db_pass` in `config.php`. cPanel often prefixes the database and username with the account name.
4. Set a strong `admin_password`. The initial administrator username is `hirad990`.
5. Keep `data/.auth-secret` and any existing `data/db.json` file. Do not commit either file.
6. Open `/bapi/api/health`; it should return `status: ok` and `database: mariadb`.

On the first MariaDB request, the API creates the `binercraft_state` table. If a live `data/db.json` file already exists on the host, its content is imported into that table once. After that, MariaDB is the active store. The sample `data/db.example.json` is used only when no live `data/db.json` exists and the MariaDB table has not been created yet.

## Storage model note

This version uses a transactional JSON-state payload in a MariaDB `LONGTEXT` column to preserve the existing PHP API data model and avoid breaking current endpoints during the storage migration. It is MariaDB-backed, but it is not a normalized relational schema with separate SQL columns/tables for every resource. Write requests run in a transaction.

## Authentication hotfix

`/.htaccess` forwards the `Authorization` header for Apache/cPanel PHP-CGI and PHP-FPM configurations. Do not omit this file when updating the API; otherwise protected endpoints may return 401 even when the browser has a token.

## Existing accounts

The bootstrap administrator receives the password from `admin_password`. Old Node.js `scrypt` hashes are not automatically compatible with PHP `password_verify`; those accounts need a password reset or a separate one-time migration of their legacy hashes. This package does not include an email-based password-reset flow.
