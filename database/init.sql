-- ============================================================
-- MySQL Database Schema for Forestry Law Web App
-- Database: ForestryLawDB
-- Converted from MSSQL syntax for Docker MySQL 8.0 container
-- Character Set: utf8mb4 | Collation: utf8mb4_unicode_ci
-- ============================================================

-- Create Database if not exists
CREATE DATABASE IF NOT EXISTS ForestryLawDB
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE ForestryLawDB;

-- ============================================================
-- 1. Users Table
-- ============================================================
CREATE TABLE IF NOT EXISTS `Users` (
    `id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `username` VARCHAR(100) NOT NULL UNIQUE,
    `password` VARCHAR(255) NOT NULL,
    `email` VARCHAR(255) NOT NULL,
    `role` VARCHAR(50) NOT NULL DEFAULT 'client', -- 'admin', 'lawyer', 'staff', 'client'
    `firstName` VARCHAR(100) NULL,
    `lastName` VARCHAR(100) NULL,
    `phoneNumber` VARCHAR(50) NULL,
    `createdAt` DATETIME NOT NULL DEFAULT NOW(),
    `updatedAt` DATETIME NOT NULL DEFAULT NOW() ON UPDATE NOW()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================
-- 2. News Table
-- ============================================================
CREATE TABLE IF NOT EXISTS `News` (
    `id` INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
    `title` VARCHAR(255) NOT NULL,
    `content` TEXT NOT NULL,
    `mediaUrl` VARCHAR(1000) NULL,       -- Metadata for media (image or file links)
    `mediaType` VARCHAR(50) NULL,        -- 'image', 'video', 'pdf', 'none'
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
