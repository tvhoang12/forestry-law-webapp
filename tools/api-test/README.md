# Kiểm thử API (tools/api-test)

Bộ công cụ kiểm thử toàn bộ dự án qua HTTP API, kèm hai trình giả lập để chạy được các luồng cần AI và
email mà không chạy mô hình AI nào và không gửi thư thật.

| Tệp | Vai trò |
|---|---|
| `api-test.sh` | Bộ kiểm thử. Mỗi ca in `PASS` / `FAIL` / `SKIP`, cuối cùng in tổng kết theo mục. |
| `mock-ai-service.js` | Giả lập ai-engine: `GET /health`, `POST /api/v1/rag/chat`, `POST /api/v1/embeddings`. |
| `mock-smtp.js` | Máy chủ SMTP hứng thư, giữ thư trong bộ nhớ và cho đọc lại (kèm mã OTP) qua HTTP. |

Yêu cầu: `bash`, `curl`, `node` 16 trở lên. Không cần `jq`, không cài thêm gói npm/pip nào (hai trình
giả lập chỉ dùng module có sẵn của Node). Thiếu công cụ thì `api-test.sh` dừng ngay với thông báo lỗi.

Mã thoát của `api-test.sh`: `0` không có FAIL, `1` có ít nhất một FAIL, `2` sai tham số hoặc thiếu công cụ.

## 1. Chạy hai trình giả lập

Mở hai cửa sổ terminal ở thư mục gốc của repo:

```bash
node tools/api-test/mock-smtp.js --smtp-port 2525 --http-port 8025
node tools/api-test/mock-ai-service.js --port 8011
```

Mặc định cả hai chỉ lắng nghe `127.0.0.1`. Dừng bằng Ctrl+C.

Kiểm tra nhanh:

```bash
curl http://127.0.0.1:8025/health      # {"status":"ok","service":"mock-smtp",...}
curl http://127.0.0.1:8011/health      # {"status":"healthy","mock":true,...}
```

## 2. Trỏ backend tới trình giả lập

### Backend chạy trực tiếp trên máy (npm run start:dev)

Đặt trong `backend/.env` (hoặc biến môi trường của tiến trình backend) rồi khởi động lại backend:

```dotenv
AI_SERVICE_URL=http://127.0.0.1:8011
# Tùy chọn, để chạy ca 504 (AI quá thời gian chờ); nhớ đặt BACKEND_AI_TIMEOUT_MS cùng giá trị khi chạy api-test.sh
AI_SERVICE_TIMEOUT=5000

SMTP_HOST=127.0.0.1
SMTP_PORT=2525          # không dùng 465: mail.service bật TLS ở cổng 465, mock chỉ nói SMTP thường
SMTP_USER=apitest       # giá trị giả, mock nhận mọi tên đăng nhập/mật khẩu
SMTP_PASS=apitest
SMTP_FROM=no-reply@example.test
SMTP_ALLOW_PLAINTEXT=1  # bắt buộc: mock không có STARTTLS, mặc định mail.service từ chối gửi mật khẩu dạng rõ

NODE_ENV=development    # cookie fl_jwt không có Secure khi chạy http://localhost
```

Backend vẫn cần MySQL và Redis như bình thường. Muốn kiểm tra cờ `Secure` của cookie thì chạy backend với
`NODE_ENV=production` và đặt `EXPECT_SECURE_COOKIE=1` cho `api-test.sh`.

### Backend chạy trong Docker (docker compose)

Container backend không gọi được `127.0.0.1` của máy chủ, nên:

1. Chạy hai trình giả lập với `--host 0.0.0.0`
   (`node tools/api-test/mock-smtp.js --host 0.0.0.0`, `node tools/api-test/mock-ai-service.js --host 0.0.0.0`).
   Khi đó máy khác trong mạng cũng đọc được thư qua API của mock: chỉ làm trên máy thử nghiệm, chặn cổng
   2525/8025/8011 bằng tường lửa.
2. Trong `backend/.env`: `AI_SERVICE_URL=http://host.docker.internal:8011`, `SMTP_HOST=host.docker.internal`,
   `SMTP_PORT=2525`, `SMTP_ALLOW_PLAINTEXT=1`, `SMTP_USER`/`SMTP_PASS` giả. Trên Linux, `host.docker.internal` cần
   `extra_hosts: ["host.docker.internal:host-gateway"]` cho service backend.
3. `docker compose up -d backend` để nạp lại biến môi trường.

Không bao giờ trỏ backend production tới trình giả lập.

`MOCK_AI_URL` của `api-test.sh` là địa chỉ mà **máy chạy công cụ** gọi tới mock (thường
`http://127.0.0.1:8011`), có thể khác `AI_SERVICE_URL` của backend. Công cụ tự xác minh backend có thật sự
gọi tới mock hay không (đếm số lần mock nhận `GET /health` trước và sau khi gọi `GET /api/chatbot/health`);
nếu không thì báo FAIL và bỏ qua mọi ca gửi tin nhắn, để không gửi câu hỏi tới mô hình AI thật.

## 3. Chạy kiểm thử

Backend chạy trực tiếp, có đủ trình giả lập và tài khoản quản trị:

```bash
BASE_URL=http://localhost:3001 \
MAIL_SINK_URL=http://127.0.0.1:8025 \
MOCK_AI_URL=http://127.0.0.1:8011 \
ADMIN_EMAIL=admin@example.com ADMIN_PASSWORD='...' \
bash tools/api-test/api-test.sh
```

Qua nginx của Docker (cổng công khai 8080, cổng quản trị 127.0.0.1:8081 qua SSH tunnel nếu ở máy chủ):

```bash
BASE_URL=http://localhost:8080 ADMIN_BASE_URL=http://127.0.0.1:8081 \
PUBLIC_URL=http://localhost:8080 ADMIN_URL=http://127.0.0.1:8081 \
MAIL_SINK_URL=http://127.0.0.1:8025 MOCK_AI_URL=http://127.0.0.1:8011 \
ADMIN_EMAIL=... ADMIN_PASSWORD=... \
bash tools/api-test/api-test.sh
```

Chỉ chạy một vài mục: `--only auth,chatbot`. Liệt kê mục: `--list`. In từng request: `-v`.

### Tham số và biến môi trường

| Biến / tham số | Ý nghĩa |
|---|---|
| `BASE_URL` / `--base-url` | Origin backend (mặc định `http://localhost:3001`). Công cụ tự thêm `/api`; route `/`, `/health`, `/hooks/*` gọi thẳng trên origin. |
| `ADMIN_BASE_URL` / `--admin-base-url` | Origin cho route quản trị (mặc định bằng `BASE_URL`). Cần khi `BASE_URL` là nginx công khai. |
| `PUBLIC_URL`, `ADMIN_URL` | nginx công khai và nginx quản trị, cho mục `nginx`. |
| `MAIL_SINK_URL` | API HTTP của `mock-smtp.js`. Thiếu thì bỏ qua mọi luồng OTP (không gửi thư thật). |
| `MOCK_AI_URL` | Địa chỉ `mock-ai-service.js`. Thiếu thì bỏ qua mọi ca gửi tin nhắn chatbot. |
| `AI_ENGINE_URL` | ai-engine thật trên máy chủ (mô hình chạy ở máy chủ). Chỉ đặt khi chủ động muốn kiểm tra hợp đồng của ai-engine thật. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Tài khoản quản trị (`ADMIN_USER_ID`). Thiếu thì bỏ qua ca quản trị. |
| `TEST_USER_EMAIL`, `TEST_USER_PASSWORD` | Người dùng có sẵn, chỉ dùng khi không tạo được người dùng thử. Các ca làm thay đổi tài khoản (đặt lại/đổi mật khẩu, đổi email, hết token, IPN) không chạy trên tài khoản này. |
| `TEST_USER2_EMAIL`, `TEST_USER2_PASSWORD` | Người dùng có sẵn thứ hai, cho ca truy cập chéo (IDOR). |
| `API_KEY_DEVELOPER_ID` | `developerId` có sẵn trong bảng `Developers`; có thì thử vòng đời khóa API (tạo, dùng, thu hồi, xóa). |
| `BACKEND_AI_TIMEOUT_MS` | Bằng `AI_SERVICE_TIMEOUT` của backend (tối đa 60000); có thì chạy ca 504. |
| `CHAT_REAL_AI=1` | Cùng `AI_ENGINE_URL`: cho gửi một tin nhắn chatbot tới AI thật mà backend đang trỏ tới. |
| `EXPECT_SECURE_COOKIE` | `1`, `0` hoặc `auto` (mặc định: chỉ kiểm tra `Secure` khi `BASE_URL` là https). |
| `ADMIN_ONLY_PATHS` | Route API chỉ dành cho quản trị, kiểm tra ở mục `nginx`. |
| `HTTP_TIMEOUT` (30), `AI_HTTP_TIMEOUT` (120), `AI_ENGINE_TIMEOUT` (300), `MAIL_WAIT_SECONDS` (20) | Thời gian chờ (giây). |
| `--no-cleanup` / `NO_CLEANUP=1` | Giữ dữ liệu thử, in danh sách id để xóa tay. |
| `NO_COLOR=1` | Tắt màu. |

## 4. Các mục kiểm thử

| Mục | Nội dung chính | Điều kiện |
|---|---|---|
| `health` | `/`, `/health` (MySQL, Redis), `/api/chatbot/health`, 404 JSON | |
| `auth` | Không còn đăng ký thiếu OTP (`/api/auth/signup`, `/api/user/register` trả 404); đăng nhập trả 201 kèm token + user, sai mật khẩu và không có tài khoản trả cùng 400 `LOGIN_INVALID_CREDENTIALS` với cùng câu thông báo; cookie `fl_jwt` HttpOnly, SameSite=Strict, Path=/, Secure; `/api/auth/session` (401 khi chưa đăng nhập, 200 `{ user }` không có token); guard nhận cookie lẫn Bearer; đăng xuất xóa cookie và thu hồi JWT (token đã đăng xuất bị `/api/auth/session`, `JwtAuthGuard`, `UserAuthGuard` từ chối, phiên khác vẫn dùng được, `/api/auth/signout` thu hồi token Bearer); OAuth chỉ kiểm tra bước chuyển hướng (state ngẫu nhiên, cookie `fl_oauth_state`, không có JWT trên URL), không hoàn tất OAuth | Người dùng thử |
| `user` | Kiểm tra dữ liệu đăng ký; mã sai `OTP_INVALID` kèm `remainingAttempts`; gửi lại quá sớm `OTP_RESEND_TOO_SOON`; sai 10 lần `OTP_ATTEMPTS_EXCEEDED` và mã bị hủy; quên/đặt lại mật khẩu (email chưa đăng ký nhận cùng câu trả lời và không có thư); đổi mật khẩu; đổi email (mã về email cũ) | `MAIL_SINK_URL` cho luồng OTP |
| `news`, `documents` | Danh sách, chi tiết, 404, đề xuất (gói Free bị 403), bài/văn bản chờ duyệt trả 404 khi chưa đăng nhập, CRUD quản trị, tải ảnh, duyệt/từ chối đề xuất | `ADMIN_EMAIL` cho phần quản trị |
| `user-info` | Hồ sơ, ảnh đại diện (PNG 1x1 sinh tại chỗ; tệp không phải ảnh bị 400; SVG bị 400 `UPLOAD_TYPE_NOT_ALLOWED`; HTML khai là PNG bị 400 `UPLOAD_INVALID_IMAGE`; đuôi tệp lấy theo kiểu ảnh), lưu tin/văn bản, lịch sử, lịch hẹn đã tắt (404) | Người dùng thử |
| `subscription` | Danh sách gói, gói của tôi, không có đường kích hoạt trực tiếp (`/subscription/upgrade` trả 404), checkout gói free trả 400 `PLAN_NOT_PURCHASABLE` | |
| `payment` | Checkout trả `checkoutUrl` SePay và form có chữ ký; chỉ chủ đơn và quản trị viên xem được đơn; IPN thiếu/sai `X-Secret-Key` trả 401 `SEPAY_IPN_UNAUTHORIZED`. Khi bật giả lập IPN: thiếu tiền / sai loại tiền 409 `PAYMENT_AMOUNT_MISMATCH`, thiếu mã giao dịch 400 `SEPAY_IPN_INVALID`, đơn không có 404 `ORDER_NOT_FOUND`, kích hoạt đúng một lần, mã giao dịch dùng lại cho đơn khác 409 `SEPAY_TRANSACTION_DUPLICATE`, `TRANSACTION_VOID` chuyển đơn đang chờ sang `cancelled`, đơn đã hủy 409 `ORDER_NOT_PAYABLE` | Checkout bỏ qua nếu backend chưa cấu hình SePay (503) |
| `api-key` | Phân quyền quản lý khóa; khóa sai/không tồn tại bị 401; khóa API ngoài chatbot bị 403 `API_KEY_NOT_ALLOWED`; không tạo khóa cho `developerId` chưa có | `API_KEY_DEVELOPER_ID` cho vòng đời khóa |
| `chatbot` | Phiên hội thoại (CRUD, IDOR 403); gửi tin nhắn qua mock AI; trừ đúng số token mock báo; request gửi tới AI đúng hợp đồng, lịch sử lấy từ phiên đã lưu (bỏ qua `history` do client gửi); lỗi AI 502/503/504 không có câu trả lời thay thế và không trừ token; hết token: trừ về 0, kèm thông báo, lượt sau 429 mà không gọi AI | `MOCK_AI_URL` |
| `admin` | Quản lý người dùng (không lộ mật khẩu), đề xuất, đơn hàng, nhật ký khóa | `ADMIN_EMAIL` |
| `security` | Endpoint đã tắt; đọc tệp ngoài thư mục uploads; SQL injection (không lỗi 500, lưu nguyên văn); trường lạ bị 400; JWT sửa payload / `alg=none` / sai chữ ký bị 401 `AUTH_SESSION_INVALID`; người không phải quản trị bị 403 `ADMIN_REQUIRED` ở mọi route quản trị, chưa đăng nhập bị 401 | |
| `ai-engine` | Hợp đồng `/health` và `/api/v1/rag/chat` (trường backend cần, 422 khi sai dữ liệu) của mock và/hoặc ai-engine thật | `MOCK_AI_URL` hoặc `AI_ENGINE_URL` |
| `nginx` | Cổng công khai trả 404 cho `/admin`, `/api-docs`, route API quản trị (kể cả biến thể đường dẫn); cổng quản trị hoạt động; `/hooks` vẫn tới backend | `PUBLIC_URL` và `ADMIN_URL` |
| `ratelimit` | 5 lần sai cho (email, IP) rồi 429 `LOGIN_RATE_LIMITED` + `Retry-After` (chung cho `/api/user/login` và `/api/auth/signin`); đổi `X-Forwarded-For` qua nginx không lách được (cần `PUBLIC_URL`); 20 lần sai cho IP | `RUN_RATE_LIMIT_TESTS=1` |

## 5. Ca mặc định bị bỏ qua (SKIP) và lý do

- **AI**: không chạy mô hình AI trên máy cục bộ. Ca gửi tin nhắn chỉ chạy khi backend trỏ tới
  `mock-ai-service.js` (`MOCK_AI_URL`). Mục `ai-engine` với ai-engine thật chỉ chạy khi đặt `AI_ENGINE_URL`
  (một câu hỏi thật, có thể mất vài phút).
- **OTP / email**: không gửi thư thật. Luồng OTP chỉ chạy khi có `MAIL_SINK_URL`.
- **Giới hạn đăng nhập** (`RUN_RATE_LIMIT_TESTS=1`): khóa IP của máy kiểm thử 15 phút, kể cả với mật khẩu
  đúng. Chạy riêng, sau cùng: `--only ratelimit`.
- **Giới hạn 5 mã OTP mỗi ngày** (`RUN_SLOW_TESTS=1`): phải chờ 60 giây giữa các lần xin mã, mất khoảng 5 phút.
- **Giả lập IPN SePay** (`ALLOW_IPN_SIMULATION=1` và `SEPAY_WEBHOOK_SECRET=<giá trị của backend>`): công cụ
  tự ký IPN bằng secret của backend để kích hoạt đơn, tức là **cấp gói và token thật mà không có tiền thật**.
  Chỉ dùng với backend thử nghiệm. **Không chạy trên production** và không đưa secret production cho công cụ.
- **Ca 504**: cần `AI_SERVICE_TIMEOUT` nhỏ cho backend và `BACKEND_AI_TIMEOUT_MS` cùng giá trị.
- **Vòng đời khóa API**: cần `API_KEY_DEVELOPER_ID` có sẵn (API không tạo developer).
- **nginx**: cần cả `PUBLIC_URL` và `ADMIN_URL`.

## 6. Lưu ý

- **Người dùng thử**: tên dạng `apitest+<mã lượt chạy><nhãn>@example.test`. Ưu tiên đăng ký qua OTP (cần
  `MAIL_SINK_URL`), không được thì quản trị viên tạo (`POST /api/user`), cuối cùng mới dùng
  `TEST_USER_EMAIL`.
- **Số lần đăng nhập sai**: mỗi lượt chạy (không tính mục `ratelimit`) đăng nhập sai khoảng 4 lần từ IP
  của máy kiểm thử; backend chặn IP sau 20 lần sai trong 15 phút. Chạy liên tục nhiều lượt thì có thể gặp
  `LOGIN_RATE_LIMITED`; công cụ in cảnh báo khi gặp, chờ 15 phút rồi chạy lại.
- **Dọn dẹp**: cuối lượt chạy (kể cả khi bị Ctrl+C) công cụ xóa phiên chat, khóa API, tin, văn bản và người
  dùng thử qua API quản trị. Không có quản trị viên thì in danh sách id còn lại. Đơn hàng
  (`SubscriptionOrders`), gói (`UserSubscriptions`) và nhật ký token (`TokenUsageLogs`) của người dùng thử
  không có API xóa nên vẫn còn trong database.
- **Bí mật**: công cụ không in mật khẩu, JWT, khóa API, secret hay mã OTP; thân response in kèm FAIL đã được
  che các trường này.
- Trên Windows chạy bằng Git Bash. Công cụ đặt `MSYS_NO_PATHCONV=1` để Git Bash không đổi tham số dạng
  `/api/...` thành đường dẫn Windows.

## 7. Núm điều khiển của trình giả lập

`mock-ai-service.js`: chèn vào nội dung câu hỏi `[mock:tokens=N]`, `[mock:error502]`, `[mock:error500]`,
`[mock:error503]`, `[mock:hangup]`, `[mock:empty]`, `[mock:nousage]`, `[mock:nomodel]`, `[mock:badjson]`,
`[mock:noref]`, `[mock:timeout=MS]`, `[mock:delay=MS]`. API điều khiển: `GET /__mock/stats`,
`GET|DELETE /__mock/requests` (các request gần nhất mà backend gửi), `GET|POST /__mock/config`,
`POST /__mock/reset`. Biến môi trường: `MOCK_AI_PORT`, `MOCK_AI_HOST`, `MOCK_AI_TOKENS` (mặc định 120),
`MOCK_AI_MODE`, `MOCK_AI_DELAY_MS`, `MOCK_AI_HEALTH=starting` (giả lập ai-engine chưa sẵn sàng, trả 503),
`MOCK_AI_MODEL`, `MOCK_AI_QUIET=1`.

`mock-smtp.js`: `GET /messages?to=`, `GET /messages/latest?to=`, `GET /messages/:id`, `GET /messages/:id/raw`,
`GET /otp?to=`, `DELETE /messages?to=`. Biến môi trường: `MOCK_SMTP_PORT`, `MOCK_SMTP_HTTP_PORT`,
`MOCK_SMTP_BIND`, `MOCK_SMTP_USER`/`MOCK_SMTP_PASS` (đặt thì kiểm tra AUTH), `MOCK_SMTP_REQUIRE_AUTH=0`,
`MOCK_SMTP_MAX_MESSAGES`, `MOCK_SMTP_QUIET=1`.

Chi tiết từng núm nằm ở phần chú thích đầu mỗi tệp.
