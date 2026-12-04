-- ============================================================
-- Migration: Add subscription plans, orders, token tracking, and proposal approvals
--
-- Chạy trên database đang chọn, không tự chọn database theo tên:
--   mysql -u root -p <DB_NAME> < database/migrations/2026_add_subscription_tokens_and_proposals.sql
-- Trong Docker Compose, file được gắn vào /docker-entrypoint-initdb.d/ và chạy trên MYSQL_DATABASE
-- khi volume dữ liệu MySQL còn trống. Chạy lại nhiều lần không lỗi.
--
-- Hạn mức token (tokenQuota) là hạn mức MỖI NGÀY, đặt lại lúc 00:00:00 UTC; chu kỳ gói là 30 ngày.
-- Nội dung seed khớp SubscriptionService.DEFAULT_PLANS trong backend. Seed chỉ thêm gói chưa có;
-- chạy lại không ghi đè giá/hạn mức của gói đã có trong bảng.
-- ============================================================

-- 1. Bảng Cấu hình các gói cước SubscriptionPlans
CREATE TABLE IF NOT EXISTS `SubscriptionPlans` (
    `id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `code` VARCHAR(50) NOT NULL UNIQUE,
    `name` VARCHAR(100) NOT NULL,
    `price` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    `currency` VARCHAR(10) NOT NULL DEFAULT 'VND',
    `billingCycle` VARCHAR(20) NOT NULL DEFAULT 'monthly',
    `tokenQuota` INT NOT NULL DEFAULT 10000,
    `minTokenAsk` INT NOT NULL DEFAULT 50,
    `canProposeContent` BOOLEAN NOT NULL DEFAULT FALSE,
    `description` TEXT NULL,
    `features` JSON NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT TRUE,
    `displayOrder` INT NOT NULL DEFAULT 0,
    `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    `updatedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX `IX_SubscriptionPlans_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed các gói cước chuẩn: Plus, Pro, Max (và Free)
-- Chỉ thêm gói còn thiếu. Gói đã có (theo `code`) giữ nguyên mọi cột: giá, hạn mức, mô tả quản trị
-- viên đã sửa không bị ghi đè khi chạy lại migration. `code` = `code` là câu cập nhật không đổi gì.
INSERT INTO `SubscriptionPlans` (`code`, `name`, `price`, `currency`, `billingCycle`, `tokenQuota`, `minTokenAsk`, `canProposeContent`, `description`, `features`, `isActive`, `displayOrder`)
VALUES
('free', 'Gói Khởi Đầu (Free)', 0.00, 'VND', 'monthly', 10000, 50, FALSE,
 'Trải nghiệm trợ lý pháp luật AI với 10.000 tokens mỗi ngày (reset lúc 00:00:00 UTC)',
 '["10.000 Token AI mỗi ngày (reset lúc 00:00:00 UTC)", "Tra cứu điều khoản Luật Lâm nghiệp", "Trợ lý AI hỏi đáp tiêu chuẩn", "Chặn dưới câu hỏi: 50 token/lượt"]',
 TRUE, 1),
('plus', 'Gói Plus', 49000.00, 'VND', 'monthly', 100000, 50, FALSE,
 'Dành cho cá nhân với 100.000 tokens mỗi ngày (reset lúc 00:00:00 UTC)',
 '["100.000 Token AI mỗi ngày (reset lúc 00:00:00 UTC)", "Trợ lý chuyên gia Qwen 3.5-4B tốc độ cao", "Tra cứu căn cứ pháp lý & trích dẫn văn bản", "Lưu trữ lịch sử chat & văn bản không giới hạn", "Chặn dưới câu hỏi: 50 token/lượt"]',
 TRUE, 2),
('pro', 'Gói Pro', 149000.00, 'VND', 'monthly', 500000, 50, TRUE,
 'Dành cho chuyên viên pháp lý với 500.000 tokens mỗi ngày (reset lúc 00:00:00 UTC)',
 '["500.000 Token AI mỗi ngày (reset lúc 00:00:00 UTC)", "⭐ ĐẶC QUYỀN: Được đề xuất xét duyệt tin tức & tài liệu cho Admin", "Ưu tiên phân tích sâu hồ sơ & quy chuẩn xử phạt", "Phản hồi AI tốc độ cao & hỗ trợ 24/7", "Chặn dưới câu hỏi: 50 token/lượt"]',
 TRUE, 3),
('max', 'Gói Max', 299000.00, 'VND', 'monthly', 2000000, 50, TRUE,
 'Dành cho doanh nghiệp lâm nghiệp với 2.000.000 tokens mỗi ngày (reset lúc 00:00:00 UTC)',
 '["2.000.000 Token AI mỗi ngày (reset lúc 00:00:00 UTC)", "⭐ ĐẶC QUYỀN: Được đề xuất xét duyệt tin tức & tài liệu cho Admin", "Phân tích GraphRAG đa tác tử chuyên sâu", "Tải trích xuất tài liệu pháp lý định dạng cao cấp", "Hỗ trợ riêng qua kênh cố vấn pháp lý chuyên gia", "Chặn dưới câu hỏi: 50 token/lượt"]',
 TRUE, 4)
ON DUPLICATE KEY UPDATE
    `code` = `code`;

-- 2. Bảng Log Mua Gói của User: SubscriptionOrders
CREATE TABLE IF NOT EXISTS `SubscriptionOrders` (
    `id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `orderCode` VARCHAR(100) NOT NULL UNIQUE,
    `userId` INT NOT NULL,
    `planCode` VARCHAR(50) NOT NULL,
    `planName` VARCHAR(100) NOT NULL,
    `amount` DECIMAL(12,2) NOT NULL DEFAULT 0.00,
    `tokensGranted` INT NOT NULL DEFAULT 0,
    `paymentStatus` VARCHAR(50) NOT NULL DEFAULT 'completed',
    `paymentMethod` VARCHAR(50) NOT NULL DEFAULT 'direct_activation',
    `userEmail` VARCHAR(255) NULL,
    `notes` TEXT NULL,
    `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX `IX_SubscriptionOrders_userId` (`userId`),
    INDEX `IX_SubscriptionOrders_orderCode` (`orderCode`),
    CONSTRAINT `FK_SubscriptionOrders_UserId` FOREIGN KEY (`userId`) REFERENCES `Users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Bảng Log Chi Tiết Tiêu Tốn Token: TokenUsageLogs
CREATE TABLE IF NOT EXISTS `TokenUsageLogs` (
    `id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `userId` INT NOT NULL,
    `sessionId` VARCHAR(128) NULL,
    `promptTokens` INT NOT NULL DEFAULT 0,
    `completionTokens` INT NOT NULL DEFAULT 0,
    `totalTokens` INT NOT NULL DEFAULT 0,
    `tokensBefore` INT NOT NULL DEFAULT 0,
    `tokensAfter` INT NOT NULL DEFAULT 0,
    `model` VARCHAR(100) NOT NULL DEFAULT 'Qwen/Qwen3.5-4B',
    `userQuestion` VARCHAR(1000) NULL,
    `createdAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX `IX_TokenUsageLogs_userId` (`userId`),
    CONSTRAINT `FK_TokenUsageLogs_UserId` FOREIGN KEY (`userId`) REFERENCES `Users`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Bổ sung các cột Token & Quyền đề xuất vào bảng UserSubscriptions
SET @col_tokenBalance = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'UserSubscriptions' AND COLUMN_NAME = 'tokenBalance');
SET @query = IF(@col_tokenBalance = 0, 'ALTER TABLE `UserSubscriptions` ADD COLUMN `tokenBalance` INT NOT NULL DEFAULT 10000', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_totalTokensUsed = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'UserSubscriptions' AND COLUMN_NAME = 'totalTokensUsed');
SET @query = IF(@col_totalTokensUsed = 0, 'ALTER TABLE `UserSubscriptions` ADD COLUMN `totalTokensUsed` INT NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_minTokenAsk = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'UserSubscriptions' AND COLUMN_NAME = 'minTokenAsk');
SET @query = IF(@col_minTokenAsk = 0, 'ALTER TABLE `UserSubscriptions` ADD COLUMN `minTokenAsk` INT NOT NULL DEFAULT 50', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_canProposeContent = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'UserSubscriptions' AND COLUMN_NAME = 'canProposeContent');
SET @query = IF(@col_canProposeContent = 0, 'ALTER TABLE `UserSubscriptions` ADD COLUMN `canProposeContent` BOOLEAN NOT NULL DEFAULT FALSE', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_lastResetDate = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'UserSubscriptions' AND COLUMN_NAME = 'lastResetDate');
SET @query = IF(@col_lastResetDate = 0, 'ALTER TABLE `UserSubscriptions` ADD COLUMN `lastResetDate` VARCHAR(10) NULL DEFAULT NULL', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_dailyTokensUsed = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'UserSubscriptions' AND COLUMN_NAME = 'dailyTokensUsed');
SET @query = IF(@col_dailyTokensUsed = 0, 'ALTER TABLE `UserSubscriptions` ADD COLUMN `dailyTokensUsed` INT NOT NULL DEFAULT 0', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_upgradedFromPlan = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'UserSubscriptions' AND COLUMN_NAME = 'upgradedFromPlan');
SET @query = IF(@col_upgradedFromPlan = 0, 'ALTER TABLE `UserSubscriptions` ADD COLUMN `upgradedFromPlan` VARCHAR(50) NULL DEFAULT NULL', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_oldPlanExpiresAt = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'UserSubscriptions' AND COLUMN_NAME = 'oldPlanExpiresAt');
SET @query = IF(@col_oldPlanExpiresAt = 0, 'ALTER TABLE `UserSubscriptions` ADD COLUMN `oldPlanExpiresAt` DATETIME NULL DEFAULT NULL', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 5. Bổ sung các cột Xét Duyệt (Review / Proposal) vào bảng News
SET @col_news_status = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'News' AND COLUMN_NAME = 'status');
SET @query = IF(@col_news_status = 0, 'ALTER TABLE `News` ADD COLUMN `status` VARCHAR(50) NOT NULL DEFAULT \'approved\'', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_news_submittedBy = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'News' AND COLUMN_NAME = 'submittedBy');
SET @query = IF(@col_news_submittedBy = 0, 'ALTER TABLE `News` ADD COLUMN `submittedBy` INT NULL', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_news_submittedByName = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'News' AND COLUMN_NAME = 'submittedByName');
SET @query = IF(@col_news_submittedByName = 0, 'ALTER TABLE `News` ADD COLUMN `submittedByName` VARCHAR(150) NULL', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_news_reviewNote = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'News' AND COLUMN_NAME = 'reviewNote');
SET @query = IF(@col_news_reviewNote = 0, 'ALTER TABLE `News` ADD COLUMN `reviewNote` TEXT NULL', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_news_reviewedAt = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'News' AND COLUMN_NAME = 'reviewedAt');
SET @query = IF(@col_news_reviewedAt = 0, 'ALTER TABLE `News` ADD COLUMN `reviewedAt` DATETIME NULL', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_news_reviewedBy = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'News' AND COLUMN_NAME = 'reviewedBy');
SET @query = IF(@col_news_reviewedBy = 0, 'ALTER TABLE `News` ADD COLUMN `reviewedBy` INT NULL', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

-- 6. Bổ sung các cột Xét Duyệt (Review / Proposal) vào bảng LegalDocuments
SET @col_doc_status = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'LegalDocuments' AND COLUMN_NAME = 'status');
SET @query = IF(@col_doc_status = 0, 'ALTER TABLE `LegalDocuments` ADD COLUMN `status` VARCHAR(50) NOT NULL DEFAULT \'approved\'', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_doc_submittedBy = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'LegalDocuments' AND COLUMN_NAME = 'submittedBy');
SET @query = IF(@col_doc_submittedBy = 0, 'ALTER TABLE `LegalDocuments` ADD COLUMN `submittedBy` INT NULL', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_doc_submittedByName = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'LegalDocuments' AND COLUMN_NAME = 'submittedByName');
SET @query = IF(@col_doc_submittedByName = 0, 'ALTER TABLE `LegalDocuments` ADD COLUMN `submittedByName` VARCHAR(150) NULL', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_doc_reviewNote = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'LegalDocuments' AND COLUMN_NAME = 'reviewNote');
SET @query = IF(@col_doc_reviewNote = 0, 'ALTER TABLE `LegalDocuments` ADD COLUMN `reviewNote` TEXT NULL', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_doc_reviewedAt = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'LegalDocuments' AND COLUMN_NAME = 'reviewedAt');
SET @query = IF(@col_doc_reviewedAt = 0, 'ALTER TABLE `LegalDocuments` ADD COLUMN `reviewedAt` DATETIME NULL', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @col_doc_reviewedBy = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'LegalDocuments' AND COLUMN_NAME = 'reviewedBy');
SET @query = IF(@col_doc_reviewedBy = 0, 'ALTER TABLE `LegalDocuments` ADD COLUMN `reviewedBy` INT NULL', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;
