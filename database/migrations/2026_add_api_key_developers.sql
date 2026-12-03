-- ============================================================
-- Migration: bảng Developers cho khóa API (lỗi B2)
--
-- Mỗi khóa API (ApiKeys.developerId) phải thuộc một developer có trong bảng này.
-- developerId CHỈ được tạo trực tiếp trong database; backend không có API nào thêm,
-- sửa hay xóa dòng của bảng Developers.
--
-- Request gọi bằng khóa API chạy dưới quyền tài khoản Users.id = Developers.userId,
-- và không bao giờ mang quyền quản trị.
--
-- Khóa API tạo trước migration này (khi endpoint tạo khóa còn mở cho mọi người)
-- sẽ không dùng được nữa cho tới khi developerId của nó có dòng tương ứng ở đây.
--
-- Chạy trên database đang chọn, không tự chọn database theo tên:
--   mysql -u root -p <DB_NAME> < database/migrations/2026_add_api_key_developers.sql
-- Trong Docker Compose, file được gắn vào /docker-entrypoint-initdb.d/ và chạy trên MYSQL_DATABASE
-- khi volume dữ liệu MySQL còn trống. Chạy lại nhiều lần không lỗi.
-- ============================================================

CREATE TABLE IF NOT EXISTS `Developers` (
    `id` VARCHAR(100) NOT NULL PRIMARY KEY,          -- developerId, ghi trong ApiKeys.developerId
    `userId` INT NOT NULL,                            -- tài khoản sở hữu developer
    `name` VARCHAR(200) NULL,                         -- tên hiển thị (công ty, ứng dụng...)
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',   -- 'active' hoặc 'disabled'
    `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX `IX_Developers_userId` (`userId`),
    CONSTRAINT `FK_Developers_UserId` FOREIGN KEY (`userId`) REFERENCES `Users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Ví dụ tạo developer cho tài khoản có id 15 (chạy tay trong database khi cần):
--   INSERT INTO `Developers` (`id`, `userId`, `name`) VALUES ('dev_congty_abc', 15, 'Công ty ABC');
-- Vô hiệu hóa developer (mọi khóa của developer này bị từ chối ngay):
--   UPDATE `Developers` SET `status` = 'disabled' WHERE `id` = 'dev_congty_abc';
