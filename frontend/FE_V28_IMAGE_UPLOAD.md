# V28 – Admin upload nhiều ảnh

- Thay trường nhập URL ảnh minh họa trong trang Admin bằng trường chọn file ảnh.
- Chọn nhiều ảnh cùng lúc, giới hạn tối đa 10 ảnh, mỗi ảnh tối đa 5 MB.
- Có xem trước ảnh, tên file, dung lượng và nút bỏ ảnh.
- API FE gửi các ảnh dưới field `images` (lặp nhiều lần) và PDF dưới field `pdf` bằng `multipart/form-data`.
- API service giữ nguyên cách gửi JSON khi body không phải FormData.

## Lưu ý tích hợp

Chưa có bằng chứng từ Swagger rằng `POST /api/news` nhận multipart fields `images`/`pdf` hoặc backend lưu nhiều ảnh. Vì yêu cầu không sửa BE/database, FE chỉ gửi theo hợp đồng tạm thời nêu trên; cần backend xác nhận field names, lưu trữ và trả về URL/array URL để ảnh hiển thị với mọi người dùng. Xem trước ảnh hiện tại chỉ tồn tại trên trình duyệt trong lúc tạo bài, không tự chứng minh ảnh đã được lưu.
