-- ============================================================
-- MySQL Database Schema for Forestry Law Web App
-- Converted from MSSQL syntax for Docker MySQL 8.0 container
-- Character Set: utf8mb4 | Collation: utf8mb4_unicode_ci
--
-- Script không tạo hay chọn database theo tên cố định: các bảng được tạo trong database
-- đang chọn (DB_NAME). Trong Docker Compose đó là MYSQL_DATABASE; chạy tay thì:
--   mysql -u root -p <DB_NAME> < database/init.sql
-- Sau init.sql phải chạy các file trong database/migrations/ theo thứ tự ở docker-compose.yml.
-- ============================================================

-- ============================================================
-- 1. Users Table
-- ============================================================
CREATE TABLE IF NOT EXISTS `Users` (
    `id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `username` VARCHAR(100) NOT NULL UNIQUE,
    `password` VARCHAR(255) NULL,
    `email` VARCHAR(255) NOT NULL,
    `authProvider` VARCHAR(50) NOT NULL DEFAULT 'local',
    `providerId` VARCHAR(255) NULL,
    `role` VARCHAR(50) NOT NULL DEFAULT 'client', -- 'admin', 'lawyer', 'staff', 'client'
    `firstName` VARCHAR(100) NULL,
    `lastName` VARCHAR(100) NULL,
    `phoneNumber` VARCHAR(50) NULL,
    `avatarUrl` VARCHAR(500) NULL,
    `createdAt` DATETIME NOT NULL DEFAULT NOW(),
    `updatedAt` DATETIME NOT NULL DEFAULT NOW() ON UPDATE NOW(),
    INDEX `idx_users_provider` (`authProvider`, `providerId`),
    INDEX `idx_users_email` (`email`),
    INDEX `idx_users_phone` (`phoneNumber`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- ============================================================
-- 2. News Table
-- ============================================================
CREATE TABLE IF NOT EXISTS `News` (
    `id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `title` VARCHAR(255) NOT NULL,
    `content` LONGTEXT NOT NULL,
    `mediaUrl` VARCHAR(1000) NULL,       -- Metadata for media (image or file links)
    `mediaType` VARCHAR(50) NULL,        -- 'image', 'video', 'pdf', 'none'
    `categoryName` VARCHAR(150) NULL,
    `media` JSON NULL,                   -- Array of media metadata items (JSON)
    `thumbnailUrl` VARCHAR(1000) NULL,   -- Ảnh thumbnail hiển thị ở thẻ tin tức
    `createdAt` DATETIME NOT NULL DEFAULT NOW(),
    `updatedAt` DATETIME NOT NULL DEFAULT NOW() ON UPDATE NOW()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 3. Legal Documents Table
-- ============================================================
CREATE TABLE IF NOT EXISTS `LegalDocuments` (
    `id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `title` VARCHAR(255) NOT NULL,
    `description` TEXT NULL,
    `documentNumber` VARCHAR(100) NULL,  -- Legal code/number
    `issueDate` DATETIME NULL,
    `fileUrl` VARCHAR(1000) NULL,        -- Metadata for downloading files (PDF path)
    `fileType` VARCHAR(50) NULL DEFAULT 'pdf',
    `createdAt` DATETIME NOT NULL DEFAULT NOW(),
    `updatedAt` DATETIME NOT NULL DEFAULT NOW() ON UPDATE NOW()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 4. Appointments Table
-- ============================================================
CREATE TABLE IF NOT EXISTS `Appointments` (
    `id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `userId` INT NULL,
    `clientName` VARCHAR(255) NOT NULL,
    `clientEmail` VARCHAR(255) NOT NULL,
    `clientPhone` VARCHAR(50) NULL,
    `lawyerId` INT NULL,
    `appointmentDate` DATETIME NOT NULL,
    `description` TEXT NULL,
    `status` VARCHAR(50) NOT NULL DEFAULT 'Pending', -- 'Pending', 'Approved', 'Cancelled', 'Completed'
    `createdAt` DATETIME NOT NULL DEFAULT NOW(),
    `updatedAt` DATETIME NOT NULL DEFAULT NOW() ON UPDATE NOW(),
    CONSTRAINT `FK_Appointments_UserId` FOREIGN KEY (`userId`) REFERENCES `Users`(`id`) ON DELETE SET NULL,
    CONSTRAINT `FK_Appointments_LawyerId` FOREIGN KEY (`lawyerId`) REFERENCES `Users`(`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- AI Training & RAG Database Tables
-- ============================================================

-- ============================================================
-- 5. Documents Table (Legal Documents for AI)
-- ============================================================
DROP TABLE IF EXISTS `Points`;
DROP TABLE IF EXISTS `LegalUnits`;
DROP TABLE IF EXISTS `Clauses`;
DROP TABLE IF EXISTS `Articles`;
DROP TABLE IF EXISTS `Sections`;
DROP TABLE IF EXISTS `Chapters`;
DROP TABLE IF EXISTS `Documents`;

CREATE TABLE `Documents` (
    `DocID` VARCHAR(50) NOT NULL,
    `Title` VARCHAR(500) NOT NULL,
    `EffectiveDate` DATE NULL,
    `Status` VARCHAR(100) NOT NULL DEFAULT 'Còn hiệu lực',
    PRIMARY KEY (`DocID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 6. Chapters Table
-- ============================================================
CREATE TABLE `Chapters` (
    `ChapterID` INT NOT NULL AUTO_INCREMENT,
    `DocID` VARCHAR(50) NOT NULL,
    `ChapterNumber` VARCHAR(10) NULL,
    `ChapterTitle` VARCHAR(500) NULL,
    PRIMARY KEY (`ChapterID`),
    INDEX `IX_Chapters_DocID` (`DocID`),
    CONSTRAINT `FK_Chapters_DocID` FOREIGN KEY (`DocID`) REFERENCES `Documents`(`DocID`)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 7. Sections Table
-- ============================================================
CREATE TABLE `Sections` (
    `SectionID` INT NOT NULL AUTO_INCREMENT,
    `ChapterID` INT NOT NULL,
    `SectionNumber` VARCHAR(10) NULL,
    `SectionTitle` VARCHAR(500) NULL,
    PRIMARY KEY (`SectionID`),
    INDEX `IX_Sections_ChapterID` (`ChapterID`),
    CONSTRAINT `FK_Sections_ChapterID` FOREIGN KEY (`ChapterID`) REFERENCES `Chapters`(`ChapterID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 8. Articles Table
-- ============================================================
CREATE TABLE `Articles` (
    `ArticleID` INT NOT NULL AUTO_INCREMENT,
    `SectionID` INT NULL,
    `ChapterID` INT NULL,
    `ParentType` VARCHAR(20) NULL,
    `ArticleNumber` VARCHAR(20) NULL,
    `ArticleTitle` VARCHAR(500) NULL,
    `FullContent` TEXT NULL,
    PRIMARY KEY (`ArticleID`),
    INDEX `IX_Articles_Parent` (`SectionID`, `ChapterID`, `ParentType`),
    CONSTRAINT `FK_Articles_Sections` FOREIGN KEY (`SectionID`) REFERENCES `Sections`(`SectionID`),
    CONSTRAINT `FK_Articles_Chapters` FOREIGN KEY (`ChapterID`) REFERENCES `Chapters`(`ChapterID`),
    CONSTRAINT `CK_Articles_ParentType` CHECK (
        (`ParentType` IS NULL) OR
        (`ParentType` = 'SECTION' AND `SectionID` IS NOT NULL AND `ChapterID` IS NULL) OR
        (`ParentType` = 'CHAPTER' AND `ChapterID` IS NOT NULL AND `SectionID` IS NULL)
    )
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 9. Clauses Table
-- ============================================================
CREATE TABLE `Clauses` (
    `ClauseID` INT NOT NULL AUTO_INCREMENT,
    `ArticleID` INT NOT NULL,
    `ClauseNumber` VARCHAR(10) NULL,
    `RawContent` TEXT NULL,
    `EmbeddingContext` TEXT NULL,
    PRIMARY KEY (`ClauseID`),
    INDEX `IX_Clauses_ArticleID` (`ArticleID`),
    CONSTRAINT `FK_Clauses_ArticleID` FOREIGN KEY (`ArticleID`) REFERENCES `Articles`(`ArticleID`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 10. Points Table
-- ============================================================
CREATE TABLE `Points` (
    `PointID` INT NOT NULL AUTO_INCREMENT,
    `ClauseID` INT NOT NULL,
    `PointLetter` VARCHAR(10) NULL,
    `RawContent` TEXT NULL,
    `EmbeddingContext` TEXT NULL,
    PRIMARY KEY (`PointID`),
    INDEX `IX_Points_ClauseID` (`ClauseID`),
    CONSTRAINT `FK_Points_ClauseID` FOREIGN KEY (`ClauseID`) REFERENCES `Clauses`(`ClauseID`)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 11. LegalUnits Table
-- ============================================================
CREATE TABLE `LegalUnits` (
    `UnitID` INT NOT NULL AUTO_INCREMENT,
    `ArticleID` INT NOT NULL,
    `ClauseNumber` VARCHAR(10) NULL,
    `PointLetter` VARCHAR(10) NULL,
    `RawContent` TEXT NULL,
    `EmbeddingContext` TEXT NULL,
    PRIMARY KEY (`UnitID`),
    INDEX `IX_LegalUnits_Article` (`ArticleID`),
    CONSTRAINT `FK_LegalUnits_ArticleID` FOREIGN KEY (`ArticleID`) REFERENCES `Articles`(`ArticleID`)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- Status Index for Documents
-- ============================================================
CREATE INDEX `IX_Documents_Status` ON `Documents` (`Status`);

-- ============================================================
-- 12. LegalChunks Table (Full-Text & Relational Search for AI Chatbot)
-- ============================================================
CREATE TABLE IF NOT EXISTS `LegalChunks` (
    `id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `docId` VARCHAR(50) NOT NULL DEFAULT 'luatlamnghiep_2026',
    `chapter` VARCHAR(255) NOT NULL,
    `article` VARCHAR(500) NOT NULL,
    `clauseId` VARCHAR(100) NOT NULL,
    `searchText` MEDIUMTEXT NOT NULL,
    `parentContext` MEDIUMTEXT NOT NULL,
    `createdAt` DATETIME NOT NULL DEFAULT NOW(),
    INDEX `IX_LegalChunks_docId` (`docId`),
    INDEX `IX_LegalChunks_chapter` (`chapter`),
    INDEX `IX_LegalChunks_article` (`article`(255)),
    FULLTEXT `FT_LegalChunks_content` (`searchText`, `parentContext`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 13. Subscriptions & ApiKeys Tables
-- ============================================================
CREATE TABLE IF NOT EXISTS `UserSubscriptions` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `userId` INT NOT NULL UNIQUE,
    `plan` VARCHAR(20) NOT NULL DEFAULT 'free',
    `planType` VARCHAR(20) NOT NULL DEFAULT 'personal',
    `monthlyPrice` DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    `dailyQueryLimit` INT NOT NULL DEFAULT 10,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `startDate` DATETIME DEFAULT CURRENT_TIMESTAMP,
    `expiresAt` DATETIME NULL,
    `createdAt` DATETIME DEFAULT CURRENT_TIMESTAMP,
    `updatedAt` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX `IX_UserSubscriptions_userId` (`userId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `UserDailyUsage` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `userId` INT NOT NULL,
    `usageDate` DATE NOT NULL,
    `queryCount` INT NOT NULL DEFAULT 0,
    `updatedAt` DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT `UQ_User_UsageDate` UNIQUE(`userId`, `usageDate`),
    INDEX `IX_UserDailyUsage_user_date` (`userId`, `usageDate`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ApiKeys` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `developerId` VARCHAR(100) NOT NULL,
    `name` VARCHAR(200) NOT NULL,
    `keyPrefix` VARCHAR(50) NOT NULL,
    `keyHash` VARCHAR(64) NOT NULL UNIQUE,
    `status` VARCHAR(20) NOT NULL DEFAULT 'active',
    `expiresAt` DATETIME NULL,
    `lastUsedAt` DATETIME NULL,
    `createdAt` DATETIME DEFAULT CURRENT_TIMESTAMP,
    `revokedAt` DATETIME NULL,
    INDEX `IX_ApiKeys_keyHash` (`keyHash`),
    INDEX `IX_ApiKeys_developerId` (`developerId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ApiKeyLogs` (
    `id` INT AUTO_INCREMENT PRIMARY KEY,
    `keyId` INT NOT NULL,
    `endpoint` VARCHAR(255) NOT NULL,
    `ipAddress` VARCHAR(50) NULL,
    `userAgent` VARCHAR(255) NULL,
    `statusCode` INT NOT NULL,
    `timestamp` DATETIME DEFAULT CURRENT_TIMESTAMP,
    INDEX `IX_ApiKeyLogs_keyId` (`keyId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
-- ============================================================
-- Migration: Add user activity and saved data tables
-- Tables: UserSavedNews, UserNewsHistory, UserSavedDocuments, UserDocumentHistory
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
