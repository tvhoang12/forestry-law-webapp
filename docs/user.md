# Xác thực người dùng và các biện pháp bảo mật

Cập nhật 2026-12-05 theo mã trên nhánh `main`. Bản trước của tài liệu này mô tả thư viện `mssql` (SQL Server),
thư mục `src/user/` ở gốc dự án, endpoint `POST /api/user/register` và cookie `SameSite=Lax`; các chi tiết đó
không còn đúng. Hệ thống hiện dùng MySQL 8 qua `mysql2`, mã backend nằm trong `backend/src/`, đăng ký bắt buộc
qua mã OTP và cookie phiên là `SameSite=Strict`.

---

## 1. Vị trí mã

| Phần | Đường dẫn (trong `backend/src/`) |
|---|---|
| Đăng ký, đăng nhập, quên mật khẩu, CRUD người dùng | `modules/user/` (`user.controller.ts`, `user.service.ts`, `dto/`) |
| `signin`, `signout`, `session`, OAuth Google/GitHub | `modules/auth/` (`auth.controller.ts`, `auth.service.ts`, `oauth.service.ts`) |
| Hồ sơ, đổi email, đổi mật khẩu, ảnh đại diện | `modules/user-info/` |
| JWT phiên, cookie, băm mật khẩu, mã OTP, giới hạn đăng nhập sai | `common/security/`, `common/utils/cookie.util.ts` |
| Guard | `common/guards/` |
| Truy vấn MySQL có tham số | `core/database/database.provider.ts` |

---

## 2. Các luồng

### Đăng ký (chỉ qua mã OTP)

1. `POST /api/user/register/send-code` nhận `username`, `firstName`, `lastName`, `phoneNumber`, `email`,
   `password`, `reCheckPassword`.
   - Mọi trường bắt buộc; `password` phải trùng `reCheckPassword`.
   - Mật khẩu tối thiểu 8 ký tự, có chữ in hoa, chữ thường, chữ số và ký tự đặc biệt.
   - Số điện thoại: 10 chữ số bắt đầu bằng `0`, hoặc 12 ký tự bắt đầu bằng `+84`.
   - Tên đăng nhập và email chưa được dùng.
   - Mật khẩu được băm ngay; hồ sơ chờ nằm cùng mã OTP trong bộ nhớ backend, mã được gửi tới email (cần
     `SMTP_*`; thiếu thì 503). Gửi mail lỗi thì mã bị hủy.
2. `POST /api/user/register/verify` nhận `email`, `code`. Mã đúng thì tài khoản được tạo trong bảng `Users`
   với vai trò cố định `customer`; trường `role` do client gửi không được dùng.
3. `POST /api/user/resend-code` gửi lại mã trong cùng lượt.

Không có `POST /api/auth/signup` hay `POST /api/user/register`. Tài khoản OAuth (Google, GitHub) được tạo khi
đăng nhập lần đầu, cũng với vai trò `customer` và không có mật khẩu.

### Đăng nhập

`POST /api/user/login` (hoặc `POST /api/auth/signin`, cùng logic) nhận tên đăng nhập, email hoặc số điện thoại
(`0xxxxxxxxx` và `+84xxxxxxxxx` được coi là một) cùng mật khẩu.

- Lỗi 400 `LOGIN_INVALID_CREDENTIALS` với cùng một câu thông báo cho cả ba trường hợp: không có tài khoản, sai
  mật khẩu, tài khoản chỉ đăng nhập bằng Google/GitHub. Khi không có tài khoản, backend vẫn chạy PBKDF2 trên một
  băm giả để thời gian phản hồi gần với khi sai mật khẩu. Nhờ vậy không dò được email/tên đăng nhập nào đã có
  tài khoản qua màn hình đăng nhập. Cả ba đều tính là một lần sai.
- Giới hạn đăng nhập sai (`common/security/login-rate-limiter.ts`): tối đa 5 lần sai cho mỗi cặp (tài khoản,
  IP) và 20 lần sai cho mỗi IP, cửa sổ trượt 15 phút. Vượt thì 429 `LOGIN_RATE_LIMITED` kèm
  `retryAfterSeconds` và header `Retry-After`, trước cả bước kiểm tra mật khẩu. Đăng nhập đúng xóa bộ đếm
  của cặp (tài khoản, IP). IP lấy từ `X-Forwarded-For` do nginx ghi (backend đặt `trust proxy = 1`).
- Thành công: backend ký JWT (HS256, chứa `id`, `username`, `role`, hạn theo `JWT_EXPIRES_IN`, mặc định
  1 ngày), đặt cookie `fl_jwt` và trả `{ message, token, user }`.
- Mật khẩu lưu theo định dạng cũ `salt:hash` (1.000 vòng) vẫn đăng nhập được; lần đăng nhập đúng đầu tiên
  băm lại theo định dạng mới.

### Phiên và đăng xuất

- Cookie `fl_jwt`: HttpOnly, `SameSite=Strict`, `Path=/`, `Secure` khi `NODE_ENV=production`, sống bằng thời
  hạn JWT. Frontend gửi mọi request với `credentials: "include"` và không lưu JWT trong `localStorage`
  (chỉ lưu vài trường hiển thị của người dùng).
- Client không phải trình duyệt gửi `Authorization: Bearer <jwt>`. Có header Bearer thì backend dùng header,
  kể cả khi token trong header sai (trả 401, không chuyển sang cookie).
- `POST /api/auth/session`: frontend gọi khi tải trang để khôi phục phiên; trả `{ user }`, không trả token.
- Mỗi JWT mang claim `jti` (UUID ngẫu nhiên). `POST /api/user/logout` hoặc `POST /api/auth/signout` thu hồi
  JWT trong cookie `fl_jwt` và header Bearer (ghi `jti` vào bảng `RevokedSessions`, migration
  `2026_add_revoked_sessions.sql`) rồi xóa cookie. Mọi guard và `/api/auth/session` từ chối token đã thu hồi
  (401 `AUTH_SESSION_INVALID`) dù chưa hết hạn; guard tùy chọn coi token đó như khách. Đăng xuất một phiên
  không ảnh hưởng phiên khác của cùng tài khoản. Không có token hoặc token đã hết hạn vẫn đăng xuất thành
  công. Không ghi được vào cơ sở dữ liệu thì trả 500 và giữ cookie.
- JWT cấp trước khi có `jti` bị từ chối: người dùng đăng nhập lại một lần sau khi cập nhật.
- OAuth: `state` ngẫu nhiên cho mỗi lượt, lưu trong cookie HttpOnly `fl_oauth_state` (`SameSite=Lax` vì phải
  đi kèm lần Google/GitHub chuyển hướng về callback).

### Quên mật khẩu và đổi email

- Quên mật khẩu: `POST /api/user/forgot-password` (gửi mã) → `POST /api/user/forgot-password/verify` →
  `POST /api/user/reset-password`. Email chưa đăng ký nhận đúng câu trả lời như email có tài khoản (kể cả khi
  gửi lại mã), nhưng không có thư nào được gửi và lượt đó không đặt được mật khẩu. Còn lại một khác biệt về
  thời gian: email có tài khoản phải chờ gửi thư SMTP.
- Đăng ký (`register/send-code`) vẫn báo tên đăng nhập hoặc email đã tồn tại: đây là thông tin người đăng ký
  cần biết, nên luồng này vẫn dò được email đã đăng ký.
- Đổi email (cần đăng nhập): `POST /api/user-info/change-email/request` → `.../verify`, gửi lại bằng
  `.../resend`.

### Quy tắc mã OTP (`common/security/verification-code.store.ts`)

- 6 chữ số, sinh bằng `crypto.randomInt`, sống 10 phút, so sánh bằng `crypto.timingSafeEqual`.
- Mỗi lượt sai tối đa 10 lần; lần sai thứ 10 hủy mã và trả 429 `OTP_ATTEMPTS_EXCEEDED`.
- Gửi lại trong cùng lượt thì đổi mã nhưng giữ bộ đếm sai; hai lần phát mã cách nhau ít nhất 60 giây
  (`OTP_RESEND_TOO_SOON`).
- Mỗi email nhận tối đa 5 mã trong 24 giờ cho mỗi luồng (đăng ký, quên mật khẩu, đổi email);
  quá thì 429 `OTP_DAILY_LIMIT`.
- Chỉ khi `NODE_ENV=development` thì API trả kèm mã (`devCode`) để thử nghiệm.

Mã OTP và bộ đếm đăng nhập sai nằm trong bộ nhớ của tiến trình backend, không nằm trong Redis. Khởi động lại
backend làm mất cả hai. Hệ thống chạy một instance backend; chạy nhiều instance thì phải chuyển các kho này
sang nơi dùng chung (ví dụ Redis với thao tác nguyên tử).

---

## 3. Guard bảo vệ các route

| Guard | Nhận | Dùng ở |
|---|---|---|
| `JwtAuthGuard` | JWT (cookie hoặc Bearer); tài khoản phải còn trong `Users` | `/api/user-info/*`, `/api/api-keys/*` |
| `ChatbotAuthGuard` | JWT hoặc khóa API `flapikey-` (chạy dưới quyền chủ developer) | Gửi câu hỏi và phiên chat (`/api/chatbot`) |
| `OptionalChatbotAuthGuard` | Như trên nhưng không bắt buộc | `GET /api/chatbot/sessions` |
| `UserAuthGuard` | JWT (cookie hoặc Bearer). Gửi khóa API thì 403 `API_KEY_NOT_ALLOWED` | Gói cước, thanh toán, đề xuất tin/văn bản |
| `OptionalUserAuthGuard` | JWT, không bắt buộc. Gửi khóa API thì 403 `API_KEY_NOT_ALLOWED` | `GET /api/news/:id`, `GET /api/documents/:id` và `:id/download` (bài/văn bản chờ duyệt chỉ người đề xuất và quản trị viên xem được) |
| `AdminAuthGuard` | JWT của quản trị viên | CRUD người dùng, quản lý tin/văn bản, duyệt đề xuất, `GET /api/subscription/admin/orders`, `POST /api/api-keys/generate` |

Quản trị viên là đúng một tài khoản: `id` bằng `ADMIN_USER_ID` (biến môi trường của backend) và
`role = 'admin'`, kiểm tra cả trong JWT lẫn bảng `Users`. Không có API nào tạo quản trị viên; dùng
`./create-admin.sh [username] [password] [email] [phone]` (ghi trực tiếp vào MySQL trong Docker, mật khẩu băm
PBKDF2 như backend). Khóa API không bao giờ mang quyền quản trị.

Trong Docker, nginx còn chặn thêm một lớp: trang công khai (cổng 8080) trả 404 cho `/admin...`, `/api-docs...`
và các API có `AdminAuthGuard`; những thứ này chỉ vào được qua trang quản trị `127.0.0.1:8081` bằng SSH tunnel
(xem `frontend/nginx.conf`).

---

## 4. Các biện pháp bảo mật

| Biện pháp | Trạng thái |
|---|---|
| Truy vấn có tham số | Đã có. Mọi câu SQL truyền giá trị qua `.input(tên, ...)`; `database.provider.ts` đổi `@tên` thành `?` của `mysql2`, báo lỗi nếu tham số chưa được truyền và từ chối câu SQL còn cú pháp SQL Server. |
| Băm mật khẩu | Đã có. PBKDF2-HMAC-SHA512, 210.000 vòng, muối 16 byte, định dạng `pbkdf2_sha512$<số vòng>$<salt hex>$<hash hex>` (`common/security/password-hash.util.ts`). |
| JWT trong cookie HttpOnly thay cho `localStorage` | Đã có (`fl_jwt`, `SameSite=Strict`). |
| Giới hạn đăng nhập sai | Đã có, trong bộ nhớ tiến trình (không dùng `@nestjs/throttler`, không dùng Redis). Không có cột khóa tài khoản (`isLocked`) trong database. |
| Giới hạn mã OTP | Đã có (mục 2). |
| HTTPS | Không nằm trong repo: nginx của frontend chỉ nghe HTTP. Cookie `Secure` khi production nên trang công khai phải đứng sau một lớp HTTPS: [cần nhóm xác nhận: tên miền và nơi kết thúc TLS của máy chủ thật]. |
| Chống dò tài khoản | Đăng nhập và quên mật khẩu trả cùng câu cho email có và không có tài khoản; đăng ký thì không (mục 2). |
| Tệp tải lên | Ảnh đại diện, ảnh bài viết và ảnh/video base64 nhúng trong nội dung tin chỉ nhận jpg, png, gif, webp (video: mp4, webm, ogg), không nhận SVG; chữ ký nhị phân phải khớp kiểu khai báo; đuôi tệp lấy theo kiểu đã kiểm tra (`common/utils/image-upload.util.ts`). `/uploads` trả `X-Content-Type-Options: nosniff` và (trừ PDF) `Content-Security-Policy: ... sandbox`. |
| Nhật ký kiểm toán đăng nhập, đổi mật khẩu, đổi quyền | Chưa có. Chỉ có nhật ký dùng khóa API (`ApiKeyLogs`) và nhật ký token chatbot (`TokenUsageLogs`). |
