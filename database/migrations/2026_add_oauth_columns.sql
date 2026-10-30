-- Migration: Add OAuth columns and phone/email indexing to Users table
USE ForestryLawDB;

ALTER TABLE `Users` MODIFY COLUMN `password` VARCHAR(255) NULL;

-- Add OAuth columns if not already existing
ALTER TABLE `Users` 
  ADD COLUMN IF NOT EXISTS `authProvider` VARCHAR(50) NOT NULL DEFAULT 'local' AFTER `email`,
  ADD COLUMN IF NOT EXISTS `providerId` VARCHAR(255) NULL AFTER `authProvider`,
  ADD COLUMN IF NOT EXISTS `avatarUrl` VARCHAR(500) NULL AFTER `phoneNumber`;

-- Indexes for fast lookup by provider, email, and phoneNumber
CREATE INDEX IF NOT EXISTS `idx_users_provider` ON `Users` (`authProvider`, `providerId`);
CREATE INDEX IF NOT EXISTS `idx_users_email` ON `Users` (`email`);
CREATE INDEX IF NOT EXISTS `idx_users_phone` ON `Users` (`phoneNumber`);
