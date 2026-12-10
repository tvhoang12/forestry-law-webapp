-- ============================================================
-- Migration: Ảnh thumbnail riêng cho bài viết tin tức (News.thumbnailUrl)
--
-- Chạy trên database đang chọn:
--   mysql -u root -p <DB_NAME> < database/migrations/2026_add_news_thumbnail.sql
-- Chạy lại nhiều lần không lỗi: cột chỉ được thêm khi chưa có. Backend (NewsService.ensureTablesAndSeed)
-- cũng tự thêm cột này khi khởi động, nên file này chỉ cần cho database dựng tay.
--
-- thumbnailUrl là ảnh quản trị viên tải lên ở trang Quản lý bài báo, dùng làm ảnh của thẻ tin tức
-- (news-feature-spotlight, news-card). NULL thì trang tin tức dùng mediaUrl như trước.
-- ============================================================

SET @col_news_thumbnailUrl = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'News' AND COLUMN_NAME = 'thumbnailUrl');
SET @query = IF(@col_news_thumbnailUrl = 0, 'ALTER TABLE `News` ADD COLUMN `thumbnailUrl` VARCHAR(1000) NULL', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;
