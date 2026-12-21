-- BinerCraft MariaDB storage table.
-- The PHP API creates this table automatically on first request.
-- This file is provided for DBAs who prefer to provision it manually.
CREATE TABLE IF NOT EXISTS `binercraft_state` (
  `id` TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  `payload` LONGTEXT NOT NULL,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
