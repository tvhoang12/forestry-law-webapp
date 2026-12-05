# Hướng dẫn từng bước thiết lập dự án (Explain Steps)

> **Ghi chú 2026-12-05: tài liệu lịch sử, phần lớn đã lỗi thời.** Đây là nhật ký các bước dựng khung ban đầu,
> giữ nguyên để tham khảo. Những điểm không còn đúng với mã hiện tại:
>
> - **Cơ sở dữ liệu:** thư viện `mssql` và SQL Server (Bước 3, Bước 5) đã được thay bằng MySQL 8 qua `mysql2`
>   (`backend/src/core/database/database.provider.ts`). Lược đồ dùng thật là `database/init.sql` và
>   `database/migrations/*.sql`; `database.sql` ở gốc và `database/database.sql` là lược đồ SQL Server cũ.
> - **Cấu trúc thư mục:** các module không còn nằm ở `src/<feature>/` của gốc dự án mà ở
>   `backend/src/modules/<feature>/`; database, Redis, mail ở `backend/src/core/`.
> - **Bí mật và mô hình ngôn ngữ:** `credential.json` và khóa Gemini (Bước 2, Bước 4) không còn được dùng. Bí
>   mật đặt trong `.env`; chatbot gọi dịch vụ AI `ai-engine` (FastAPI, cổng 8001), dịch vụ này gọi mô hình
>   Qwen trên máy chủ của nhóm qua API tương thích OpenAI.
> - **Đặt lịch tư vấn:** `AppointmentsModule` (Bước 5, Bước 7) không được nạp trong `backend/src/app.module.ts`,
>   nên không có route `/api/appointments`.
> - **Cổng:** backend dùng cổng 3001 trong Docker; Vite proxy mặc định trỏ tới `http://localhost:3001`
>   (Bước 8 ghi 3000).
>
> Mô tả hiện tại: [README.md](../README.md) (cấu trúc, cổng, API, cơ sở dữ liệu, triển khai),
> [docs/user.md](user.md) (xác thực), [docs/API_KEY_MODULE.md](API_KEY_MODULE.md) (khóa API),
> [ai-engine/README.md](../ai-engine/README.md) (dịch vụ AI và dữ liệu RAG).

Tài liệu này giải thích chi tiết các bước đã được thực hiện để hoàn thành các yêu cầu cho mã nguồn cơ sở (code base) của dự án Hãng Luật Lâm Nghiệp theo kiến trúc **NestJS Modular Architecture** (mô hình các module khép kín).

---

## Bước 1: Tạo tệp Kịch bản Cơ sở Dữ liệu (`database.sql`)
- **Tác vụ**: Tạo tệp `database.sql` tại thư mục gốc của dự án.
- **Chi tiết cấu trúc**:
  - `Users`: Quản lý tài khoản (Admin, Luật sư, Nhân sự, Khách hàng) và phân quyền tương ứng (`role`).
  - `News`: Quản lý tin tức chung và tin lâm nghiệp, hỗ trợ trường lưu trữ siêu dữ liệu truyền thông (`mediaUrl`, `mediaType`).
  - `LegalDocuments`: Lưu trữ văn kiện chỉ thị quốc gia, hỗ trợ đường dẫn PDF và siêu dữ liệu đi kèm (`fileUrl`, `fileType`).
  - `Appointments`: Bảng lưu thông tin đặt lịch, liên kết trực tiếp với người dùng và luật sư phụ trách.

## Bước 2: Bảo mật thông tin API và DB (`credential.json`)
- **Tác vụ**: Cập nhật tệp `credential.json` để cấu hình lưu trữ thông tin nhạy cảm.
- **Chi tiết cấu trúc**:
  - Đã thêm cấu hình `apiKeys.gemini` để chatbot AI có thể truy cập mã khóa động.
  - Các API key này được lưu riêng tư, tránh hiện tượng mã hóa cứng (hardcode) trong source code.

## Bước 3: Xây dựng Connection Pool cho CSDL (`src/database/database.provider.ts` & `src/database/database.module.ts`)
- **Tác vụ**: Khởi tạo Database Module toàn cục của NestJS.
- **Chi tiết kỹ thuật**:
  - Sử dụng thư viện `mssql`.
  - Khởi tạo một `ConnectionPool` toàn cục thông qua hằng số `poolPromise`.
  - Xuất các giá trị `sql`, `poolPromise`, `jwtSecret`, và `apiKeys` để tiêm (inject) và tái sử dụng ở tất cả các NestJS Service khác.
  - Bắt lỗi kết nối CSDL giúp ứng dụng không bị crash.

## Bước 4: Thiết lập Tuyến đường Chatbot AI (`src/chatbot/`)
- **Tác vụ**: Tạo module khép kín cho endpoint tư vấn pháp luật lâm nghiệp.
- **Cấu trúc thư mục**:
  - `src/chatbot/dto/send-message.dto.ts`: Khai báo DTO cho tin nhắn gửi lên.
  - `src/chatbot/entities/chat-message.entity.ts`: Thực thể dữ liệu phản hồi của chatbot.
  - `src/chatbot/chatbot.controller.ts`: Định nghĩa endpoint `POST /api/chatbot/message` kèm theo đặc tả `@nestjs/swagger`.
  - `src/chatbot/chatbot.service.ts`: Xử lý đọc khóa API Gemini động và tư vấn các câu hỏi pháp luật lâm nghiệp.
  - `src/chatbot/chatbot.module.ts`: Đăng ký Controller & Service của Chatbot.

## Bước 5: Cấu trúc Module Đặt Lịch (`src/appointments/`)
- **Tác vụ**: Triển khai các phương thức CRUD lưu trữ và truy xuất trực tiếp từ database SQL Server qua NestJS Service.
- **Cấu trúc thư mục**:
  - `src/appointments/dto/`: DTO tạo mới và cập nhật lịch hẹn.
  - `src/appointments/entities/appointment.entity.ts`: Đã định nghĩa thực thể Appointment.
  - `src/appointments/appointments.controller.ts`: Lệnh REST API cho `/api/appointments`.
  - `src/appointments/appointments.service.ts`: Viết các câu lệnh SQL truy vấn trực tiếp (SELECT, INSERT, UPDATE, DELETE).
  - `src/appointments/appointments.module.ts`: Đăng ký module.

## Bước 6: Cấu trúc Module Người dùng & Xác thực (`src/user/` & `src/auth/`)
- **Tác vụ**: Quản lý tài khoản, đăng ký, đăng nhập và phân quyền.
- **Cấu trúc thư mục**:
  - `src/user/`: `user.controller.ts`, `user.service.ts`, `user.module.ts`, `dto/`, `entities/`.
  - `src/auth/`: `auth.controller.ts`, `auth.service.ts`, `auth.module.ts`, `dto/`, `entities/`.
  - Logic đăng ký tài khoản tự động mã hóa PBKDF2/SHA-512, ép buộc role `customer`, và kiểm tra định dạng số điện thoại/độ mạnh mật khẩu.

## Bước 7: Khai báo Cấu trúc Server Chính & Swagger (`src/main.ts` & `src/app.module.ts`)
- **Tác vụ**: Khởi tạo ứng dụng NestJS trên nền tảng Express (`@nestjs/platform-express`).
- **Chi tiết kỹ thuật**:
  - `src/main.ts`: Khởi chạy Nest application, thiết lập CORS và tự động tạo tài liệu Swagger tại route `/api-docs` bằng `@nestjs/swagger`.
  - `src/app.module.ts`: Đăng ký tất cả các feature module (`DatabaseModule`, `UserModule`, `AuthModule`, `AppointmentsModule`, `NewsModule`, `DocumentsModule`, `ChatbotModule`).

## Bước 8: Tạo khung giao diện ReactJS (`frontend/`)
- **Tác vụ**: Tạo sẵn các tệp của phía Frontend với cấu trúc hoàn chỉnh nhưng nội dung được tối giản hóa thành các component rỗng (Placeholder) giống nhau.
- **Cấu trúc thư mục tạo dựng**:
  - `frontend/package.json` và `frontend/vite.config.js`: Định cấu hình Vite & React cùng với Proxy chuyển hướng các yêu cầu `/api/*` tới backend cổng 3000.
  - `frontend/index.html` và `frontend/src/main.jsx`: Điểm khởi chạy của ứng dụng React.
  - `frontend/src/App.jsx`: Khởi tạo sẵn định tuyến React Router gồm 8 trang chính.
  - `frontend/src/components/`: Các layout dùng chung `Navbar.jsx`, `Footer.jsx`.
  - `frontend/src/pages/`: 8 trang nghiệp vụ chính (`Home`, `Login`, `Register`, `Chatbot`, `News`, `LegalDocuments`, `Appointments`, `AdminDashboard`).

## Bước 9: Loại bỏ các thư mục cũ & Chuẩn hóa Module khép kín
- **Tác vụ**: Đã loại bỏ hoàn toàn các thư mục không khép kín cũ: `src/controllers`, `src/routes`, `src/docs`, cùng các tệp `src/server.js`, `src/config/db.js`.
- **Ý nghĩa**: Tất cả tính năng (News, LegalDocuments, Appointments, Chatbot, User, Auth) hiện nay đều nằm gọn trong các thư mục module riêng biệt với cấu trúc tiêu chuẩn:
  ```text
  src/<feature>/
    ├── dto/
    ├── entities/
    ├── <feature>.controller.ts
    ├── <feature>.module.ts
    └── <feature>.service.ts
  ```
  Giúp dự án vô cùng sạch vẽ (clean), dễ bảo trì và debug hơn.
