-- ============================================================
-- Migration: Thu hồi JWT phiên khi đăng xuất (bảng RevokedSessions)
--
-- Chạy trên database đang chọn, sau init.sql:
--   mysql -u root -p <DB_NAME> < database/migrations/2026_add_revoked_sessions.sql
-- Chạy lại nhiều lần không lỗi và không đổi dữ liệu (CREATE TABLE IF NOT EXISTS).
--
-- Mỗi JWT phiên mang claim `jti` (UUID ngẫu nhiên). POST /api/user/logout và /api/auth/signout ghi
-- `jti` của token vào bảng này; mọi guard và POST /api/auth/session từ chối token có `jti` trong bảng
-- (401 AUTH_SESSION_INVALID), nên token đã đăng xuất không dùng lại được dù chưa hết hạn.
-- `expiresAt` là hạn của chính JWT đó: dòng đã quá hạn không còn tác dụng (jwt.verify đã từ chối
-- token hết hạn) và được xóa mỗi lần có người đăng xuất.
--
-- Backend cần bảng này để kiểm tra phiên: thiếu bảng thì mọi request đã đăng nhập trả 500.
-- JWT cấp trước bản cập nhật này không có `jti` nên bị từ chối: người dùng đăng nhập lại một lần.
-- ============================================================

CREATE TABLE IF NOT EXISTS `RevokedSessions` (
    `jti` CHAR(36) CHARACTER SET ascii COLLATE ascii_bin NOT NULL,
    `userId` INT NOT NULL,
    `expiresAt` DATETIME NOT NULL,
    `revokedAt` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (`jti`),
    INDEX `IX_RevokedSessions_expiresAt` (`expiresAt`),
    INDEX `IX_RevokedSessions_userId` (`userId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
