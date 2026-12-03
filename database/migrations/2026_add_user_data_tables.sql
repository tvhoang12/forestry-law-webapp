-- ============================================================
-- Migration: Add user activity and saved data tables
-- Tables: UserSavedNews, UserNewsHistory, UserSavedDocuments, UserDocumentHistory
--
-- Chạy trên database đang chọn, không tự chọn database theo tên:
--   mysql -u root -p <DB_NAME> < database/migrations/2026_add_user_data_tables.sql
-- Trong Docker Compose, file được gắn vào /docker-entrypoint-initdb.d/ và chạy trên MYSQL_DATABASE
-- khi volume dữ liệu MySQL còn trống. Chạy lại nhiều lần không lỗi.
-- ============================================================

-- 1. Bảng Bài viết tin tức đã lưu của người dùng
CREATE TABLE IF NOT EXISTS `UserSavedNews` (
    `id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `userId` INT NOT NULL,
    `newsId` INT NOT NULL,
    `createdAt` DATETIME NOT NULL DEFAULT NOW(),
    CONSTRAINT `UQ_UserSavedNews_user_news` UNIQUE (`userId`, `newsId`),
    INDEX `IX_UserSavedNews_userId` (`userId`),
    INDEX `IX_UserSavedNews_newsId` (`newsId`),
    CONSTRAINT `FK_UserSavedNews_UserId` FOREIGN KEY (`userId`) REFERENCES `Users`(`id`) ON DELETE CASCADE,
    CONSTRAINT `FK_UserSavedNews_NewsId` FOREIGN KEY (`newsId`) REFERENCES `News`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Bảng Lịch sử xem bài viết tin tức của người dùng
CREATE TABLE IF NOT EXISTS `UserNewsHistory` (
    `id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `userId` INT NOT NULL,
    `newsId` INT NOT NULL,
    `viewedAt` DATETIME NOT NULL DEFAULT NOW() ON UPDATE NOW(),
    CONSTRAINT `UQ_UserNewsHistory_user_news` UNIQUE (`userId`, `newsId`),
    INDEX `IX_UserNewsHistory_userId` (`userId`),
    INDEX `IX_UserNewsHistory_newsId` (`newsId`),
    CONSTRAINT `FK_UserNewsHistory_UserId` FOREIGN KEY (`userId`) REFERENCES `Users`(`id`) ON DELETE CASCADE,
    CONSTRAINT `FK_UserNewsHistory_NewsId` FOREIGN KEY (`newsId`) REFERENCES `News`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Bảng Văn bản pháp luật đã lưu của người dùng
CREATE TABLE IF NOT EXISTS `UserSavedDocuments` (
    `id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `userId` INT NOT NULL,
    `documentId` INT NOT NULL,
    `createdAt` DATETIME NOT NULL DEFAULT NOW(),
    CONSTRAINT `UQ_UserSavedDocs_user_doc` UNIQUE (`userId`, `documentId`),
    INDEX `IX_UserSavedDocs_userId` (`userId`),
    INDEX `IX_UserSavedDocs_docId` (`documentId`),
    CONSTRAINT `FK_UserSavedDocs_UserId` FOREIGN KEY (`userId`) REFERENCES `Users`(`id`) ON DELETE CASCADE,
    CONSTRAINT `FK_UserSavedDocs_DocId` FOREIGN KEY (`documentId`) REFERENCES `LegalDocuments`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Bảng Lịch sử xem văn bản pháp luật của người dùng
CREATE TABLE IF NOT EXISTS `UserDocumentHistory` (
    `id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `userId` INT NOT NULL,
    `documentId` INT NOT NULL,
    `viewedAt` DATETIME NOT NULL DEFAULT NOW() ON UPDATE NOW(),
    CONSTRAINT `UQ_UserDocHistory_user_doc` UNIQUE (`userId`, `documentId`),
    INDEX `IX_UserDocHistory_userId` (`userId`),
    INDEX `IX_UserDocHistory_docId` (`documentId`),
    CONSTRAINT `FK_UserDocHistory_UserId` FOREIGN KEY (`userId`) REFERENCES `Users`(`id`) ON DELETE CASCADE,
    CONSTRAINT `FK_UserDocHistory_DocId` FOREIGN KEY (`documentId`) REFERENCES `LegalDocuments`(`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

