NGUYÊN TẮC VÀ QUY CHUẨN PHÁT TRIỂN DỰ ÁN (DEVELOPMENT GUIDELINES)
File này quy định các nguyên tắc kiến trúc và quy trình viết code bắt buộc áp dụng cho toàn bộ thành viên trong dự án Forestry Law WebApp.

I. NGUYÊN TẮC CHUNG (GENERAL PRINCIPLES)
Phân tách trách nhiệm tuyệt đối (Decoupling):

Backend (NestJS): Chỉ đóng vai trò cung cấp RESTful API / WebSocket API và quản lý dữ liệu.

Frontend (ReactJS): Chỉ đảm nhận render giao diện, quản lý trải nghiệm người dùng (UX) và gọi API. Không xử lý business logic phức tạp của backend tại client.

AI Engine (Python): Chạy độc lập dạng Service/CLI. NestJS tương tác với AI Engine thông qua REST API hoặc Subprocess Bridge có kiểm soát.

Không commit thông tin nhạy cảm:

Tuyệt đối không hardcode API Key, Database Credentials, JWT Secret trong mã nguồn.

Tất cả phải nằm trong file .env. File credential.json KHÔNG ĐƯỢC COMMIT lên Git.

II. QUY CHUẨN BACKEND (NESTJS)

1. Cấu trúc Module
Mỗi tính năng mới bắt buộc phải tuân theo cấu trúc NestJS Module tiêu chuẩn:

Plaintext
modules/feature-name/
├── dto/                       # Data Transfer Objects (Validation)
│   ├── create-feature.dto.ts
│   └── update-feature.dto.ts
├── entities/                  # Database Entities / Models
├── feature.controller.ts      # Định nghĩa Endpoints & Routing
├── feature.service.ts         # Chứa Business Logic
└── feature.module.ts          # Khai báo Module
2. DTO & Data Validation
Mọi dữ liệu nhận từ Client (@Body(), @Query(), @Param()) bắt buộc phải sử dụng DTO và gắn class-validator decorators (IsNotEmpty, IsString, IsEmail...).

Mọi API Response phải có cấu trúc thống nhất qua Interceptor:

JSON
{
  "success": true,
  "statusCode": 200,
  "message": "Thao tác thành công",
  "data": { ... }
}
3. Exception Handling
Không throw new Error(...) chung chung. Bắt buộc dùng HttpException chuyên biệt của NestJS (BadRequestException, UnauthorizedException, NotFoundException).

Mọi lỗi phải đi qua HttpExceptionFilter đặt tại common/filters/.

III. QUY CHUẨN FRONTEND (REACTJS + VITE)

1. Kiến trúc Feature-Driven Development (FDD)
Thư mục src/features/ là nơi chứa mã nguồn chính của ứng dụng. Mỗi feature bao gồm đầy đủ các phần cấu thành tính năng đó:

Plaintext
features/chatbot/
├── api/                       # Các hàm gọi API (dùng Axios)
│   └── chatbotApi.js
├── components/                # UI Components chỉ phục vụ cho Feature này
│   ├── ChatBubble.jsx
│   └── ChatInput.jsx
├── hooks/                     # Custom hooks xử lý logic riêng
│   └── useChatbot.js
└── index.js                   # Public API của feature (xuất ra cho Pages dùng)
2. Phân biệt pages/ và components/
pages/: Chỉ đóng vai trò là container cho React Router, chịu trách nhiệm ghép nối các features lại với nhau. Không viết logic API hay state phức tạp trực tiếp trong pages/.

components/ (Root): Chỉ chứa các Atomic UI Components tái sử dụng trên toàn hệ thống (Button, Modal, Table, Input, Loading Spinner).

1. API Service Layer
Mọi lệnh gọi API phải thông qua Axios instance đặt tại services/api.js.

Cấu hình Interceptor tại Axios Client để tự động đính kèm Authorization: Bearer <token> và xử lý lỗi 401/403 tập trung.

IV. QUY CHUẨN WORKFLOW & GIT
Quy tắc đặt tên nhánh (Branch Naming):

feature/fe-chatbot-ui: Phát triển tính năng UI cho Chatbot.

feature/be-appointment-api: Phát triển API đặt lịch hẹn.

fix/be-auth-jwt-bug: Sửa lỗi liên quan đến xác thực.

Quy tắc Commit Message:

feat(be): add API key rotation service

feat(fe): integrate RAG chatbot interface

fix(be): correct SQL pool connection timeout

docs: update development setup guide

V. CẤU TRÚC ADMIN HIỆN TẠI

Khu vực admin chỉ chạy ba màn hình:

- `frontend/src/pages/AdminPortal.jsx`: dashboard tổng quan.
- `frontend/src/pages/AdminDashboard.jsx`: CRUD bài báo.
- `frontend/src/pages/AdminDocuments.jsx`: CRUD văn bản pháp luật.

Backend bảo vệ các thao tác ghi của News và LegalDocuments bằng `AdminAuthGuard`. Guard đọc JWT từ HTTP-only cookie và chỉ chấp nhận tài khoản có `id` trùng `ADMIN_USER_ID`, đồng thời có `role = 'admin'` trong MySQL.

Module và source appointments được giữ lại để nghiên cứu, nhưng không được import trong `AppModule`, không đăng ký route backend/frontend và không xuất hiện trong Navbar/Footer.

Documents được lưu trong bảng MySQL `LegalDocuments`; categories của News được lưu trong cột `categoryName`.

VI. CẤU TRÚC MODULE USER-INFO (THÔNG TIN CÁ NHÂN & BẢO MẬT)

1. Cấu trúc Module Backend (NestJS):
```
modules/user-info/
├── dto/
│   ├── update-profile.dto.ts        # DTO cập nhật họ tên, số điện thoại, avatar
│   ├── request-change-email.dto.ts  # DTO yêu cầu đổi email mới
│   ├── verify-change-email.dto.ts   # DTO xác thực mã OTP đổi email
│   └── change-password.dto.ts       # DTO đổi mật khẩu tài khoản
├── entities/
│   └── user-profile.entity.ts       # Định nghĩa thực thể thông tin tài khoản
├── user-info.controller.ts          # Endpoints xử lý profile, đổi email, đổi mật khẩu
├── user-info.service.ts             # Logic nghiệp vụ, quản lý OTP đổi email, mã hóa PBKDF2
└── user-info.module.ts              # Khai báo UserInfoModule (import vào AppModule)
```

2. Quy chuẩn Endpoints RESTful API:
- `GET /api/user-info/profile`: Lấy thông tin tài khoản người dùng hiện tại (bảo vệ bởi `JwtAuthGuard`).
- `PUT /api/user-info/profile`: Cập nhật họ tên, số điện thoại, avatarUrl (bảo vệ bởi `JwtAuthGuard`).
- `POST /api/user-info/change-email/request`: Gửi yêu cầu đổi email mới -> Hệ thống tự động sinh OTP 6 số và gửi về EMAIL CŨ (email hiện có trong tài khoản).
- `POST /api/user-info/change-email/verify`: Xác thực mã OTP nhập từ trang `/verify-code` và chính thức cập nhật sang email mới.
- `POST /api/user-info/change-email/resend`: Gửi lại mã OTP xác nhận về email cũ.
- `POST /api/user-info/change-password`: Đổi mật khẩu tài khoản (kiểm tra mật khẩu cũ qua PBKDF2).

3. Quy trình Đổi Email Bảo Mật (Two-Step Email Change with OTP to Old Email):
- Bước 1: Người dùng điền email mới vào form đổi email tại trang `user-info` (`/user-info`).
- Bước 2: Frontend gọi `POST /api/user-info/change-email/request` kèm `newEmail`. Backend kiểm tra tính khả dụng của email mới, sinh mã OTP 6 chữ số (hiệu lực 10 phút, lưu tại Redis và fallback bộ nhớ), sau đó gửi email xác thực đến EMAIL CŨ đang gắn với tài khoản thông qua `MailService`.
- Bước 3: Người dùng được tự động chuyển hướng đến trang xác thực mã đã tạo (`/verify-code?email=<old_email>&newEmail=<new_email>&flow=change-email`).
- Bước 4: Sau khi người dùng nhập đúng mã OTP gửi về email cũ, client gửi yêu cầu `POST /api/user-info/change-email/verify`. Backend cập nhật trường `email` của tài khoản sang email mới trong database MySQL, hủy mã OTP và trả về thông tin người dùng đã cập nhật. Client chuyển hướng trở lại `/user-info` với thông báo thành công.
