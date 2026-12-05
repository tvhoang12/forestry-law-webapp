# Khóa API cho nhà phát triển (module `api-key`)

Cập nhật 2026-12-05 theo mã trên nhánh `main`. Bản trước của tài liệu này mô tả lược đồ SQL Server và để các
endpoint quản lý khóa mở cho mọi người; cả hai đã thay đổi (MySQL 8, endpoint có guard, bảng `Developers`).

Khóa API cho phép ứng dụng của bên thứ ba gọi chatbot và một số API của người dùng mà không cần đăng nhập
bằng trình duyệt. Mỗi khóa thuộc một **developer** (bảng `Developers`), mỗi developer thuộc một tài khoản
trong bảng `Users`. Request dùng khóa chạy dưới quyền tài khoản đó và **không bao giờ** mang quyền quản trị,
kể cả khi developer thuộc tài khoản quản trị.

---

## Đặc điểm

- **Định dạng:** `flapikey-` + 48 ký tự hex (24 byte ngẫu nhiên từ `crypto.randomBytes`). Khóa không bắt đầu
  bằng `flapikey-` bị từ chối với 401.
- **Lưu trữ:** khóa gốc chỉ trả về **một lần** lúc tạo. Database chỉ lưu SHA-256 (`keyHash`) và 16 ký tự
  đầu (`keyPrefix`, tức `flapikey-` + 7 ký tự hex) để hiển thị.
- **Thời hạn:** tối đa 90 ngày. Không gửi `expiresAt` thì khóa hết hạn sau 90 ngày; gửi ngày xa hơn thì bị
  cắt về 90 ngày; gửi ngày trong quá khứ thì 400.
- **Header:** `Authorization: Bearer flapikey-...` hoặc `X-API-Key: flapikey-...`.
- **Bộ nhớ đệm:** backend giữ bản ghi khóa đã kiểm tra trong bộ nhớ tiến trình; thu hồi hoặc xóa khóa qua
  API cập nhật bộ nhớ đệm ngay.

### Khóa API được nhận ở đâu

| Nơi | Cơ chế |
|---|---|
| Mọi route của `/api/chatbot` (trừ `health`) | `ApiKeyAuthMiddleware` kiểm tra khóa trước khi vào controller và ghi nhật ký `ApiKeyLogs`; sau đó `ChatbotAuthGuard` (`OptionalChatbotAuthGuard` ở `GET sessions`) xác định tài khoản sở hữu |
| Các route dùng `UserAuthGuard` / `OptionalUserAuthGuard`: `/api/payment/*`, `/api/subscription/my-plan`, `upgrade`, `orders`, `propose` và `my-proposals` của `/api/news`, `/api/documents`, `GET /api/news/:id`, `GET /api/documents/:id` và `:id/download` | **Không** nhận khóa API: request gửi khóa (hợp lệ hay không) nhận 403 `PERMISSION_DENIED`, reason `API_KEY_NOT_ALLOWED` |
| `/api/user-info/*`, `/api/api-keys/*` (`JwtAuthGuard`) và mọi route quản trị (`AdminAuthGuard`) | **Không** nhận khóa API, chỉ nhận JWT |

Khóa API chỉ dùng cho chatbot (chú thích đầu `common/utils/admin.util.ts`): một khóa bị lộ không mở được
thanh toán, gói cước hay đề xuất nội dung của chủ khóa.

`ChatbotAuthGuard` từ chối khóa (401) khi developer của khóa không còn trong bảng `Developers`, có
`status` khác `active`, hoặc tài khoản sở hữu đã bị xóa. `common/guards/api-key.guard.ts` (`ApiKeyGuard`)
có trong mã nhưng không route nào dùng.

---

## Cấu trúc mã (`backend/src`)

```
common/
├── interfaces/api-key.interface.ts       # ApiKeyRecord, ApiKeyLogRecord, ApiKeyValidationResult, RequestWithApiKey
├── utils/api-key.util.ts                 # sinh khóa, băm SHA-256, kiểm tra tiền tố, đọc header
├── utils/admin.util.ts                   # isAdminUser: khóa API không bao giờ là quản trị viên
├── middleware/api-key-auth.middleware.ts # áp cho ChatbotController (chatbot.module.ts)
└── guards/
    ├── user-auth.guard.ts                # JWT hoặc khóa API; khóa API chạy dưới quyền chủ developer
    ├── jwt-auth.guard.ts                 # chỉ JWT (dùng cho /api/api-keys)
    ├── admin-auth.guard.ts               # quản trị viên (dùng cho POST /api/api-keys/generate)
    └── api-key.guard.ts                  # không được dùng
modules/api-key/
├── dto/create-api-key.dto.ts             # developerId, name, expiresAt (tùy chọn)
├── entities/api-key.entity.ts            # mô tả phản hồi cho Swagger
├── api-key.service.ts                    # tạo, kiểm tra, thu hồi, xóa khóa; nhật ký; kiểm tra quyền
├── api-key.controller.ts                 # /api/api-keys
└── api-key.module.ts
```

---

## Lược đồ (MySQL 8)

Bảng `ApiKeys` và `ApiKeyLogs` có trong `database/init.sql`; `ApiKeyService` cũng tự tạo chúng
(`CREATE TABLE IF NOT EXISTS`) nếu thiếu. Bảng `Developers` **chỉ** được tạo bằng migration
`database/migrations/2026_add_api_key_developers.sql`; thiếu bảng này thì các endpoint khóa API trả 503 và
nêu tên migration cần chạy.

### `Developers`

| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `id` | `VARCHAR(100)` | `PRIMARY KEY` | developerId, ghi trong `ApiKeys.developerId` |
| `userId` | `INT` | `NOT NULL`, khóa ngoại `Users(id)` `ON DELETE CASCADE`, chỉ mục `IX_Developers_userId` | Tài khoản sở hữu developer |
| `name` | `VARCHAR(200)` | `NULL` | Tên hiển thị |
| `status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'active'` | `'active'` hoặc `'disabled'` |
| `createdAt` | `DATETIME` | `NOT NULL DEFAULT CURRENT_TIMESTAMP` | |

### `ApiKeys`

| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `id` | `INT` | `AUTO_INCREMENT PRIMARY KEY` | |
| `developerId` | `VARCHAR(100)` | `NOT NULL`, chỉ mục `IX_ApiKeys_developerId` | Developer sở hữu khóa (không có khóa ngoại) |
| `name` | `VARCHAR(200)` | `NOT NULL` | Nhãn mô tả |
| `keyPrefix` | `VARCHAR(50)` | `NOT NULL` | 16 ký tự đầu của khóa |
| `keyHash` | `VARCHAR(64)` | `NOT NULL UNIQUE`, chỉ mục `IX_ApiKeys_keyHash` | SHA-256 dạng hex của khóa |
| `status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'active'` | `'active'` hoặc `'revoked'` |
| `expiresAt` | `DATETIME` | `NULL` | Hết hạn thì bị từ chối (403) |
| `lastUsedAt` | `DATETIME` | `NULL` | Cập nhật bất đồng bộ mỗi lần dùng |
| `createdAt` | `DATETIME` | `DEFAULT CURRENT_TIMESTAMP` | |
| `revokedAt` | `DATETIME` | `NULL` | |

### `ApiKeyLogs`

| Cột | Kiểu | Ràng buộc | Ý nghĩa |
|---|---|---|---|
| `id` | `INT` | `AUTO_INCREMENT PRIMARY KEY` | |
| `keyId` | `INT` | `NOT NULL`, chỉ mục `IX_ApiKeyLogs_keyId` | `ApiKeys.id` |
| `endpoint` | `VARCHAR(255)` | `NOT NULL` | URL được gọi |
| `ipAddress` | `VARCHAR(50)` | `NULL` | `req.ip`: với `trust proxy = 1` là IP do nginx ghi vào `X-Forwarded-For`, client không tự khai được |
| `userAgent` | `VARCHAR(255)` | `NULL` | |
| `statusCode` | `INT` | `NOT NULL` | Mã HTTP thật của response (ghi khi response kết thúc); `499` nếu client ngắt kết nối trước khi nhận xong |
| `timestamp` | `DATETIME` | `DEFAULT CURRENT_TIMESTAMP` | |

Chỉ request vào `/api/chatbot` mới được ghi nhật ký (middleware chỉ áp cho chatbot).

---

## Tạo developer (trực tiếp trong database)

Backend không có API nào thêm, sửa hay xóa dòng của bảng `Developers`. Quản trị viên chạy SQL:

```sql
-- Developer 'dev_congty_abc' thuộc tài khoản Users.id = 15
INSERT INTO `Developers` (`id`, `userId`, `name`) VALUES ('dev_congty_abc', 15, 'Công ty ABC');

-- Vô hiệu hóa developer: mọi khóa của developer này bị từ chối ngay
UPDATE `Developers` SET `status` = 'disabled' WHERE `id` = 'dev_congty_abc';
```

Khóa tạo trước khi có migration (khi endpoint tạo khóa còn mở) không dùng được cho tới khi `developerId` của
nó có dòng tương ứng trong `Developers`.

---

## Endpoint quản lý khóa (`/api/api-keys`)

Mọi endpoint cần JWT của người dùng (`JwtAuthGuard`: cookie `fl_jwt` hoặc `Authorization: Bearer <jwt>`);
khóa API không quản lý được khóa API.

| Endpoint | Quyền | Ghi chú |
|---|---|---|
| `POST /api/api-keys/generate` | Chỉ quản trị viên (`AdminAuthGuard`) | `developerId` phải có trong `Developers` và đang `active`, nếu không 404. nginx trả 404 cho route này ở cổng công khai; gọi qua trang quản trị (cổng 8081, SSH tunnel) |
| `GET /api/api-keys/developer/:developerId` | Quản trị viên: mọi developer. Người dùng: chỉ developer thuộc mình | Developer của người khác trả danh sách rỗng. Không trả `keyHash` |
| `POST /api/api-keys/:id/revoke` | Quản trị viên: mọi khóa. Người dùng: chỉ khóa của mình | Khóa của người khác: 403. Không tồn tại: 404 |
| `DELETE /api/api-keys/:id` | Như trên | Xóa hẳn khóa |
| `GET /api/api-keys/logs?keyId=<id>` | Quản trị viên: mọi khóa. Người dùng: chỉ khóa của mình | 100 dòng mới nhất |

Ví dụ tạo khóa (quản trị viên):

```http
POST /api/api-keys/generate
Content-Type: application/json

{
  "developerId": "dev_congty_abc",
  "name": "Khóa tích hợp chatbot",
  "expiresAt": "2027-01-31T23:59:59.000Z"
}
```

Phản hồi `201`: `{ "apiKey": "flapikey-<48 hex>", "record": { "id", "developerId", "name", "keyPrefix",
"status", "expiresAt", "lastUsedAt", "createdAt", "revokedAt" } }`. Lưu `apiKey` ngay; không lấy lại được.

---

## Lỗi khi gọi bằng khóa API

Middleware chatbot và các guard (`ChatbotAuthGuard`, `UserAuthGuard`) trả lỗi cùng dạng:

```json
{
  "error": {
    "code": 401,
    "message": "Invalid API Key provided.",
    "status": "UNAUTHENTICATED",
    "details": [{ "reason": "INVALID_API_KEY", "domain": "forestry-law-ai" }]
  }
}
```

| Tình huống | HTTP | `status` |
|---|---|---|
| Khóa không bắt đầu bằng `flapikey-` | 401 | `UNAUTHENTICATED` |
| Khóa không có trong database | 401 | `UNAUTHENTICATED` |
| Developer không còn hợp lệ (không có, `disabled`, tài khoản bị xóa) | 401 | `UNAUTHENTICATED` |
| Khóa đã bị thu hồi | 403 | `PERMISSION_DENIED` |
| Khóa đã hết hạn | 403 | `PERMISSION_DENIED` |
| Gửi khóa tới endpoint ngoài chatbot | 403 | `PERMISSION_DENIED` (reason `API_KEY_NOT_ALLOWED`) |

Trường `details[].reason` khác nhau giữa middleware (`INVALID_API_KEY_FORMAT`, `INVALID_API_KEY`,
`API_KEY_EXPIRED`) và `ChatbotAuthGuard` (`UNAUTHENTICATED`, `API_KEY_EXPIRED`); ngoài chatbot là `API_KEY_NOT_ALLOWED`.

---

## Ví dụ gọi chatbot

```bash
# Qua trang công khai (nginx chuyển /api sang backend)
curl -X POST "https://<tên miền>/api/chatbot/message" \
  -H "Content-Type: application/json" \
  -H "X-API-Key: flapikey-<48 hex>" \
  -d '{"message": "Bảo vệ rừng đặc dụng như thế nào?"}'

# Backend chạy trực tiếp trên máy (PORT=3000)
curl -X POST "http://localhost:3000/api/chatbot/message" \
  -H "Content-Type: application/json" \
  -H "Authorization: Bearer flapikey-<48 hex>" \
  -d '{"message": "Bảo vệ rừng đặc dụng như thế nào?"}'
```

Câu hỏi gửi bằng khóa API trừ token vào gói cước của tài khoản sở hữu developer, như khi chính tài khoản đó
hỏi trên trang web.
