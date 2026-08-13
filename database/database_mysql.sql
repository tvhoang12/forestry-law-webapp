-- ============================================================
-- MySQL Database Schema for Forestry Law Web App
-- Database Name: ForestryLawDB
-- ============================================================

CREATE DATABASE IF NOT EXISTS ForestryLawDB CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE ForestryLawDB;

-- 1. Users Table
CREATE TABLE IF NOT EXISTS Users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(100) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    email VARCHAR(255) NOT NULL,
    role VARCHAR(50) NOT NULL DEFAULT 'client', -- 'admin', 'lawyer', 'staff', 'client'
    firstName VARCHAR(100) NULL,
    lastName VARCHAR(100) NULL,
    phoneNumber VARCHAR(50) NULL,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 2. News Table
CREATE TABLE IF NOT EXISTS News (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    content LONGTEXT NOT NULL,
    mediaUrl VARCHAR(1000) NULL,
    mediaType VARCHAR(50) NULL,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 3. Legal Documents Table
CREATE TABLE IF NOT EXISTS LegalDocuments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    title VARCHAR(255) NOT NULL,
    description LONGTEXT NULL,
    documentNumber VARCHAR(100) NULL,
    issueDate DATETIME NULL,
    fileUrl VARCHAR(1000) NULL,
    fileType VARCHAR(50) NULL DEFAULT 'pdf',
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- 4. Appointments Table
CREATE TABLE IF NOT EXISTS Appointments (
    id INT AUTO_INCREMENT PRIMARY KEY,
    userId INT NULL,
    clientName VARCHAR(255) NOT NULL,
    clientEmail VARCHAR(255) NOT NULL,
    clientPhone VARCHAR(50) NULL,
    lawyerId INT NULL,
    appointmentDate DATETIME NOT NULL,
    description LONGTEXT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'Pending',
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (userId) REFERENCES Users(id) ON DELETE SET NULL,
    FOREIGN KEY (lawyerId) REFERENCES Users(id) ON DELETE SET NULL
);

-- 5. Subscriptions Table
CREATE TABLE IF NOT EXISTS Subscriptions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    userId INT NOT NULL,
    plan VARCHAR(50) NOT NULL DEFAULT 'free',
    dailyLimit INT NOT NULL DEFAULT 5,
    status VARCHAR(50) NOT NULL DEFAULT 'active',
    startDate DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    endDate DATETIME NULL,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (userId) REFERENCES Users(id) ON DELETE CASCADE
);

-- 6. UsageLogs Table
CREATE TABLE IF NOT EXISTS UsageLogs (
    id INT AUTO_INCREMENT PRIMARY KEY,
    userId INT NOT NULL,
    requestDate DATE NOT NULL,
    requestCount INT NOT NULL DEFAULT 1,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_user_date (userId, requestDate),
    FOREIGN KEY (userId) REFERENCES Users(id) ON DELETE CASCADE
);

-- 7. ApiKeys Table
CREATE TABLE IF NOT EXISTS ApiKeys (
    id INT AUTO_INCREMENT PRIMARY KEY,
    developerId INT NOT NULL,
    keyHash VARCHAR(255) NOT NULL UNIQUE,
    keyPrefix VARCHAR(50) NOT NULL,
    name VARCHAR(100) NOT NULL,
    status VARCHAR(50) NOT NULL DEFAULT 'active',
    dailyQuota INT NOT NULL DEFAULT 100,
    createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    FOREIGN KEY (developerId) REFERENCES Users(id) ON DELETE CASCADE
);

-- Seed Initial Admin Account (Password: admin123)
INSERT IGNORE INTO Users (username, password, email, role, firstName, lastName, phoneNumber)
VALUES ('admin', 'admin123', 'admin@forestrylaw.com', 'admin', 'System', 'Admin', '0901234567');
