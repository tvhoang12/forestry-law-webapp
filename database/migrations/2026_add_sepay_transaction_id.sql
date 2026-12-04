-- ============================================================
-- Migration: Mã giao dịch SePay riêng cho mỗi đơn (SubscriptionOrders.sepayTransactionId)
--
-- Chạy trên database đang chọn, sau 2026_add_subscription_tokens_and_proposals.sql (file đó tạo bảng
-- SubscriptionOrders; chưa có bảng thì ALTER báo lỗi, không bỏ qua):
--   mysql -u root -p <DB_NAME> < database/migrations/2026_add_sepay_transaction_id.sql
-- Chạy lại nhiều lần không lỗi và không đổi dữ liệu: cột và chỉ mục chỉ được thêm khi chưa có (MySQL 8
-- không có ADD COLUMN IF NOT EXISTS nên kiểm tra qua information_schema rồi PREPARE).
--
-- sepayTransactionId lưu transaction.transaction_id của IPN SePay đã kích hoạt đơn (ORDER_PAID) hoặc
-- đã hủy đơn đang chờ (TRANSACTION_VOID). Khóa UNIQUE bảo đảm một giao dịch SePay chỉ gắn với một
-- đơn; NULL (đơn chưa thanh toán, đơn kích hoạt trực tiếp) không tính là trùng. So khớp phân biệt
-- hoa thường (utf8mb4_bin), giống cách backend so sánh mã giao dịch.
--
-- Không điền ngược cho đơn cũ: đơn đã kích hoạt trước migration giữ mã giao dịch trong cột notes
-- ('Mã GD SePay: ...'), backend vẫn đọc được để xử lý IPN gửi lại. Định nghĩa cột trùng với
-- SubscriptionService.ensureTablesExist trong backend.
-- ============================================================

SET @col_sepayTransactionId = (SELECT COUNT(*) FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'SubscriptionOrders' AND COLUMN_NAME = 'sepayTransactionId');
SET @query = IF(@col_sepayTransactionId = 0, 'ALTER TABLE `SubscriptionOrders` ADD COLUMN `sepayTransactionId` VARCHAR(100) CHARACTER SET utf8mb4 COLLATE utf8mb4_bin NULL AFTER `paymentMethod`', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;

SET @idx_sepayTransactionId = (SELECT COUNT(*) FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'SubscriptionOrders' AND INDEX_NAME = 'UX_SubscriptionOrders_sepayTransactionId');
SET @query = IF(@idx_sepayTransactionId = 0, 'ALTER TABLE `SubscriptionOrders` ADD UNIQUE INDEX `UX_SubscriptionOrders_sepayTransactionId` (`sepayTransactionId`)', 'SELECT 1');
PREPARE stmt FROM @query; EXECUTE stmt; DEALLOCATE PREPARE stmt;
