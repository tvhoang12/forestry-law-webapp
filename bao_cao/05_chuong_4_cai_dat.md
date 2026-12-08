# CHƯƠNG 4. CÀI ĐẶT VÀ TRIỂN KHAI HỆ THỐNG {#sec:c4}

Chương này trình bày máy chủ, các thành phần đã triển khai và giao diện của hệ thống.

## 4.1. Máy chủ triển khai {#sec:c4-moi-truong}

Toàn bộ hệ thống chạy trên một máy chủ AWS EC2 (đo ngày 08/12/2026):

- Hệ điều hành: Ubuntu 24.04 LTS
- CPU: 4 vCPU AMD EPYC 7R32
- Bộ nhớ: 16 GiB RAM, 8 GiB swap
- GPU: NVIDIA A10G 24 GB
- Ổ đĩa: 100 GB
- Cổng mở ra ngoài: 22 (SSH) và 80 (HTTP, qua Cloudflare tại https://forestrylaw.app/)

## 4.2. Công nghệ và các thành phần trên máy chủ {#sec:c4-thu-vien-moi-truong}

[]{#sec:c4-trien-khai}

Chín dịch vụ chạy bằng Docker 29 và Docker Compose 5; mô hình ngôn ngữ chạy trong container vLLM riêng trên cùng máy chủ:

- **Ứng dụng web:** React 18, đóng gói bằng Vite, phục vụ bằng Nginx 1.31.
- **Backend:** Node.js 20, NestJS 11, mysql2, SDK thanh toán của SePay.
- **Dịch vụ AI:** Python 3.11, FastAPI 0.115, LangGraph 0.2, sentence-transformers 3.4 trên PyTorch 2.6 bản CPU.
- **Mô hình ngôn ngữ:** Qwen3.5-4B phục vụ bằng vLLM 0.35 trên GPU, ngữ cảnh tối đa 16.384 token.
- **MySQL 8.0:** dữ liệu nghiệp vụ.
- **Redis 7.4:** kiểm tra trạng thái kết nối.
- **Milvus 2.4.1**, kèm etcd 3.5 và MinIO: vector của các đoạn văn bản.
- **Neo4j 5.26:** 29 văn bản, 202 chương, 1.065 Điều, 4.787 đoạn và các quan hệ sửa đổi.

## 4.3. Công cụ sử dụng {#sec:c4-cong-cu}

- Visual Studio Code: viết mã cho cả ba thành phần.
- Git và GitHub: quản lý mã nguồn.
- Postman và Swagger: gửi yêu cầu thử tới API.
- Navicat: xem và sửa dữ liệu MySQL.
- Docker: dựng image và chạy hệ thống.
- draw.io: vẽ biểu đồ UML và sơ đồ kiến trúc.

## 4.4. Giao diện hệ thống {#sec:c4-giao-dien}

Ứng dụng web gồm phần dành cho khách, người dùng và phần quản trị. Các hình dưới đây chụp trên bản triển khai.

<!-- Ảnh chụp màn hình lưu vào bao_cao/hinh/man_hinh/ đúng tên tệp ghi dưới đây. -->

[MISSING: ảnh chụp màn hình trang chủ]

![Trang chủ: bản tin chính sách và đường dẫn tới tra cứu, tin tức, chatbot](hinh/man_hinh/c4_trang_chu.png){#fig:c4-trang-chu width=15cm}

[MISSING: ảnh chụp màn hình trang đăng nhập]

![Trang đăng nhập](hinh/man_hinh/c4_dang_nhap.png){#fig:c4-dang-nhap width=15cm}

[MISSING: ảnh chụp màn hình trang tra cứu văn bản]

![Trang tra cứu văn bản pháp luật](hinh/man_hinh/c4_tra_cuu_van_ban.png){#fig:c4-tra-cuu width=15cm}

[MISSING: ảnh chụp màn hình trang chatbot có câu trả lời kèm trích dẫn]

![Trang hỏi đáp với chatbot, câu trả lời kèm trích dẫn](hinh/man_hinh/c4_chatbot.png){#fig:c4-chatbot width=15cm}

[MISSING: ảnh chụp màn hình trang bảng giá]

![Trang bảng giá các gói dịch vụ](hinh/man_hinh/c4_bang_gia.png){#fig:c4-bang-gia width=15cm}

[MISSING: ảnh chụp màn hình trang tài khoản]

![Trang tài khoản](hinh/man_hinh/c4_tai_khoan.png){#fig:c4-tai-khoan width=15cm}

[MISSING: ảnh chụp màn hình bảng điều khiển quản trị]

![Bảng điều khiển quản trị](hinh/man_hinh/c4_qt_dieu_khien.png){#fig:c4-qt-dieu-khien width=15cm}

[MISSING: ảnh chụp màn hình trang quản lý văn bản]

![Trang quản lý văn bản](hinh/man_hinh/c4_qt_van_ban.png){#fig:c4-qt-van-ban width=15cm}

[MISSING: ảnh chụp màn hình trang xét duyệt đề xuất]

![Trang xét duyệt tin tức và văn bản đề xuất](hinh/man_hinh/c4_qt_xet_duyet.png){#fig:c4-qt-xet-duyet width=15cm}
