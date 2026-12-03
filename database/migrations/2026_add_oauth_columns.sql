-- ============================================================
-- Migration: cột OAuth và chỉ mục tra cứu cho bảng Users
--
-- Chạy trên database đang chọn, không tự chọn database theo tên:
--   mysql -u root -p <DB_NAME> < database/migrations/2026_add_oauth_columns.sql
-- Trong Docker Compose, file được gắn vào /docker-entrypoint-initdb.d/ và chạy trên MYSQL_DATABASE
-- khi volume dữ liệu MySQL còn trống. Chạy lại nhiều lần không lỗi.
--
-- MySQL 8 không có ADD COLUMN IF NOT EXISTS hay CREATE INDEX IF NOT EXISTS (cú pháp
-- MariaDB), nên mỗi bước kiểm tra information_schema rồi mới chạy ALTER/CREATE INDEX.
-- ============================================================

-- Tài khoản đăng nhập bằng Google/GitHub không có mật khẩu.
ALTER TABLE `Users` MODIFY COLUMN `password` VARCHAR(255) NULL;

-- Cột OAuth
SET @exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Users' AND COLUMN_NAME = 'authProvider');
SET @query = IF(@exists = 0, 'ALTER TABLE `Users` ADD COLUMN `authProvider` VARCHAR(50) NOT NULL DEFAULT ''local'' AFTER `email`', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Users' AND COLUMN_NAME = 'providerId');
SET @query = IF(@exists = 0, 'ALTER TABLE `Users` ADD COLUMN `providerId` VARCHAR(255) NULL AFTER `authProvider`', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exists = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Users' AND COLUMN_NAME = 'avatarUrl');
SET @query = IF(@exists = 0, 'ALTER TABLE `Users` ADD COLUMN `avatarUrl` VARCHAR(500) NULL AFTER `phoneNumber`', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- Chỉ mục tra cứu theo nhà cung cấp, email và số điện thoại
SET @exists = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Users' AND INDEX_NAME = 'idx_users_provider');
SET @query = IF(@exists = 0, 'CREATE INDEX `idx_users_provider` ON `Users` (`authProvider`, `providerId`)', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exists = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Users' AND INDEX_NAME = 'idx_users_email');
SET @query = IF(@exists = 0, 'CREATE INDEX `idx_users_email` ON `Users` (`email`)', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @exists = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'Users' AND INDEX_NAME = 'idx_users_phone');
SET @query = IF(@exists = 0, 'CREATE INDEX `idx_users_phone` ON `Users` (`phoneNumber`)', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;
