# 🌲 Lâm Luật - Forestry Law Portal (Frontend)

Đây là mã nguồn Frontend của ứng dụng tra cứu luật lâm nghiệp **Forestry Law Portal**, được xây dựng trên nền tảng **React (v18)** và công cụ build **Vite**.

---

## 📂 1. Cấu Trúc Thư Mục & Vai Trò Các Thành Phần

Dưới đây là sơ đồ cấu trúc thư mục chính của Frontend và tác dụng chi tiết của từng phần:

```text
frontend/
├── public/              # Tài nguyên tĩnh công khai (hình ảnh, favicon...)
├── src/                 # Thư mục mã nguồn chính
│   ├── components/      # Các Component dùng chung toàn bộ ứng dụng
│   │   ├── Navbar.jsx   # Thanh điều hướng phía trên (Navigation Bar)
│   │   └── Footer.jsx   # Chân trang (Footer)
│   │
│   ├── features/        # Các Module/Chức năng nghiệp vụ chi tiết
│   │   ├── account/     # Quản lý tài khoản người dùng
│   │   ├── appointments/# Đặt lịch hẹn/tư vấn pháp lý
│   │   ├── auth/        # Xác thực đăng nhập, đăng ký, phân quyền
│   │   ├── chatbot/     # Hộp thoại tư vấn pháp lý tự động với AI
│   │   ├── documents/   # Tra cứu, lưu trữ và xem văn bản pháp luật
│   │   ├── news/        # Tin tức, sự kiện về luật lâm nghiệp
│   │   ├── subscription/# Quản lý các gói thành viên/dịch vụ nâng cao
│   │   └── user/        # Quản lý hồ sơ và lịch sử hoạt động cá nhân
│   │
│   ├── pages/           # Các Trang hiển thị chính (Route-level components)
│   │   ├── Home.jsx           # Trang chủ (Tìm kiếm, Giới thiệu, Tin tức)
│   │   └── AdminDashboard.jsx # Bảng điều khiển quản trị (quản lý văn bản, lịch hẹn...)
│   │
│   ├── services/        # Các tầng dịch vụ xử lý dữ liệu & kết nối ngoài
│   │   └── api.js       # HTTP Client tập trung (sử dụng Fetch API để gọi backend, đính kèm JWT)
│   │
│   ├── App.jsx          # Cấu hình Route chính của ứng dụng
│   ├── index.css        # Thiết kế giao diện toàn cục (Tailwind/CSS tokens & styling)
│   └── main.jsx         # Điểm khởi chạy của ứng dụng React (Entry point)
│
├── .env.example         # File mẫu cấu hình biến môi trường
├── Dockerfile           # Cấu hình containerization để deploy production
├── nginx.conf           # Cấu hình Web Server Nginx cho môi trường Production
├── package.json         # Khai báo thư viện phụ thuộc và scripts chạy dự án
└── vite.config.js       # Cấu hình bundler Vite (chứa thiết lập Proxy kết nối với Backend)
```

---

## ⚙️ 2. Hướng Dẫn Cài Đặt & Chạy Ứng Dụng Chạy Local

### Bước 1: Cài đặt thư viện phụ thuộc
Mở terminal tại thư mục `frontend` và chạy lệnh:
```bash
npm install
```

### Bước 2: Chạy ở chế độ Phát Triển (Development)
Chạy server phát triển cục bộ:
```bash
npm run dev
```
Ứng dụng sẽ hoạt động tại địa chỉ mặc định: [http://localhost:5173](http://localhost:5173).

### Bước 3: Build Production
Để đóng gói ứng dụng cho môi trường chạy chính thức:
```bash
npm run build
```
Mã nguồn sau khi build sẽ nằm trong thư mục `dist`.

---

## 🔌 3. Cách Kết Nối Frontend Với Backend (BE)

Frontend kết nối với NestJS Backend thông qua 2 cơ chế chính phụ thuộc vào môi trường chạy:

### A. Trong môi trường Phát triển (Vite Dev Server Proxy)
Để tránh lỗi **CORS (Cross-Origin Resource Sharing)** và không cần thiết lập URL tuyệt đối trong code, Vite được cấu hình Proxy tại file [`vite.config.js`](file:///c:/Users/hh950/Documents/Nodejs/forrestry_law_webapp/frontend/vite.config.js):
- Mọi yêu cầu HTTP bắt đầu bằng `/api` gửi từ Frontend sẽ được tự động chuyển tiếp (proxy) tới Backend chạy tại `http://localhost:3000`.
- Cơ chế `rewrite: (path) => path.replace(/^\/api/, '')` giúp loại bỏ tiền tố `/api` trước khi chuyển tiếp yêu cầu tới API tương ứng của NestJS.

**Ví dụ:** Yêu cầu `GET /api/documents` từ Frontend sẽ được chuyển tới `GET http://localhost:3000/documents` của Backend.

### B. Sử dụng Biến Môi Trường (.env)
Tạo file `.env` từ file mẫu `.env.example`:
```bash
cp .env.example .env
```

Cấu hình các tham số sau trong file `.env`:
*   `VITE_API_BASE_URL`: Đường dẫn gốc của API (Mặc định là `/api` để sử dụng proxy của Vite).
*   `VITE_CHATBOT_API_KEY`: API Key dành cho chatbot (nếu có - *Lưu ý: Không đặt các Google/Gemini API key nhạy cảm trực tiếp ở Client*).

### C. Quản lý Token & Xác Thực trong Code
Tất cả các API gửi đi đều thông qua file [`api.js`](file:///c:/Users/hh950/Documents/Nodejs/forrestry_law_webapp/frontend/src/services/api.js):
- Khi đăng nhập thành công, token JWT sẽ được lưu trữ tại `localStorage`.
- Mỗi khi gửi request, `api.js` sẽ tự động đính kèm header `Authorization: Bearer <token>` và `x-user-id` (nếu có người dùng đăng nhập) để Backend xác thực.
- Nếu Backend trả về mã lỗi `401 Unauthorized` (Token hết hạn), hệ thống sẽ tự động đăng xuất người dùng bằng cách xóa token khỏi `localStorage`.
