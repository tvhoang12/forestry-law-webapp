# PHỤ LỤC {#sec:phu-luc .unnumbered}

## Phụ lục A. Danh sách endpoint của máy chủ backend {#sec:pl-api .unnumbered}

Danh sách được lập từ các controller của các module được nạp vào máy chủ backend tại mã c65bc37. Module đặt lịch tư vấn không được nạp nên không có trong danh sách. Cột Guard ghi guard áp cho endpoint, theo @tbl:c3-guard; "công khai" là endpoint không gắn guard.

**Kiểm tra trạng thái**, 2 endpoint

| Phương thức | Đường dẫn | Guard |
|---|---|---|
| GET | `/` | công khai |
| GET | `/health` | công khai |

**Xác thực (`auth`)**, 8 endpoint

| Phương thức | Đường dẫn | Guard |
|---|---|---|
| POST | `/api/auth/signin` | công khai |
| POST | `/api/auth/signout` | công khai |
| GET | `/api/auth/providers` | công khai |
| POST | `/api/auth/session` | công khai |
| GET | `/api/auth/google` | công khai |
| GET | `/api/auth/google/callback` | công khai |
| GET | `/api/auth/github` | công khai |
| GET | `/api/auth/github/callback` | công khai |

**Tài khoản (`user`)**, 13 endpoint

| Phương thức | Đường dẫn | Guard |
|---|---|---|
| POST | `/api/user/register/send-code` | công khai |
| POST | `/api/user/register/verify` | công khai |
| POST | `/api/user/forgot-password` | công khai |
| POST | `/api/user/forgot-password/verify` | công khai |
| POST | `/api/user/reset-password` | công khai |
| POST | `/api/user/resend-code` | công khai |
| POST | `/api/user/login` | công khai |
| POST | `/api/user/logout` | công khai |
| GET | `/api/user` | `AdminAuthGuard` |
| GET | `/api/user/:id` | `AdminAuthGuard` |
| POST | `/api/user` | `AdminAuthGuard` |
| PUT | `/api/user/:id` | `AdminAuthGuard` |
| DELETE | `/api/user/:id` | `AdminAuthGuard` |

**Thông tin cá nhân (`user-info`)**, 20 endpoint

| Phương thức | Đường dẫn | Guard |
|---|---|---|
| GET | `/api/user-info/profile` | `JwtAuthGuard` |
| PUT | `/api/user-info/profile` | `JwtAuthGuard` |
| POST | `/api/user-info/change-email/request` | `JwtAuthGuard` |
| POST | `/api/user-info/change-email/verify` | `JwtAuthGuard` |
| POST | `/api/user-info/change-email/resend` | `JwtAuthGuard` |
| POST | `/api/user-info/change-password` | `JwtAuthGuard` |
| POST | `/api/user-info/avatar` | `JwtAuthGuard` |
| DELETE | `/api/user-info/avatar` | `JwtAuthGuard` |
| GET | `/api/user-info/saved-news` | `JwtAuthGuard` |
| POST | `/api/user-info/saved-news/:newsId` | `JwtAuthGuard` |
| DELETE | `/api/user-info/saved-news/:newsId` | `JwtAuthGuard` |
| GET | `/api/user-info/news-history` | `JwtAuthGuard` |
| POST | `/api/user-info/news-history/:newsId` | `JwtAuthGuard` |
| DELETE | `/api/user-info/news-history` | `JwtAuthGuard` |
| GET | `/api/user-info/saved-documents` | `JwtAuthGuard` |
| POST | `/api/user-info/saved-documents/:documentId` | `JwtAuthGuard` |
| DELETE | `/api/user-info/saved-documents/:documentId` | `JwtAuthGuard` |
| GET | `/api/user-info/document-history` | `JwtAuthGuard` |
| POST | `/api/user-info/document-history/:documentId` | `JwtAuthGuard` |
| DELETE | `/api/user-info/document-history` | `JwtAuthGuard` |

**Tin tức (`news`)**, 11 endpoint

| Phương thức | Đường dẫn | Guard |
|---|---|---|
| GET | `/api/news` | công khai |
| POST | `/api/news/propose` | `UserAuthGuard` |
| GET | `/api/news/my-proposals` | `UserAuthGuard` |
| GET | `/api/news/admin/proposals` | `AdminAuthGuard` |
| PATCH | `/api/news/admin/proposals/:id/review` | `AdminAuthGuard` |
| GET | `/api/news/:id` | `OptionalUserAuthGuard` |
| POST | `/api/news/upload-image` | `AdminAuthGuard` |
| POST | `/api/news` | `AdminAuthGuard` |
| POST | `/api/news/bulk` | `AdminAuthGuard` |
| PUT | `/api/news/:id` | `AdminAuthGuard` |
| DELETE | `/api/news/:id` | `AdminAuthGuard` |

**Văn bản (`documents`)**, 10 endpoint

| Phương thức | Đường dẫn | Guard |
|---|---|---|
| GET | `/api/documents` | công khai |
| POST | `/api/documents/propose` | `UserAuthGuard` |
| GET | `/api/documents/my-proposals` | `UserAuthGuard` |
| GET | `/api/documents/admin/proposals` | `AdminAuthGuard` |
| PATCH | `/api/documents/admin/proposals/:id/review` | `AdminAuthGuard` |
| GET | `/api/documents/:id` | `OptionalUserAuthGuard` |
| GET | `/api/documents/:id/download` | `OptionalUserAuthGuard` |
| POST | `/api/documents` | `AdminAuthGuard` |
| PUT | `/api/documents/:id` | `AdminAuthGuard` |
| DELETE | `/api/documents/:id` | `AdminAuthGuard` |

**Chatbot (`chatbot`)**, 7 endpoint

| Phương thức | Đường dẫn | Guard |
|---|---|---|
| GET | `/api/chatbot/health` | công khai |
| GET | `/api/chatbot/sessions` | `OptionalChatbotAuthGuard` |
| POST | `/api/chatbot/sessions` | `ChatbotAuthGuard` |
| GET | `/api/chatbot/sessions/:id` | `ChatbotAuthGuard` |
| DELETE | `/api/chatbot/sessions/:id` | `ChatbotAuthGuard` |
| PATCH | `/api/chatbot/sessions/:id` | `ChatbotAuthGuard` |
| POST | `/api/chatbot/message` | `ChatbotAuthGuard` |

**Khóa API (`api-key`)**, 5 endpoint

| Phương thức | Đường dẫn | Guard |
|---|---|---|
| POST | `/api/api-keys/generate` | `JwtAuthGuard` + `AdminAuthGuard` |
| GET | `/api/api-keys/developer/:developerId` | `JwtAuthGuard` |
| POST | `/api/api-keys/:id/revoke` | `JwtAuthGuard` |
| DELETE | `/api/api-keys/:id` | `JwtAuthGuard` |
| GET | `/api/api-keys/logs` | `JwtAuthGuard` |

**Gói dịch vụ (`subscription`)**, 5 endpoint

| Phương thức | Đường dẫn | Guard |
|---|---|---|
| GET | `/api/subscription/plans` | công khai |
| GET | `/api/subscription/my-plan` | `UserAuthGuard` |
| POST | `/api/subscription/upgrade` | `UserAuthGuard` |
| GET | `/api/subscription/orders` | `UserAuthGuard` |
| GET | `/api/subscription/admin/orders` | `AdminAuthGuard` |

**Thanh toán (`payment`)**, 3 endpoint

| Phương thức | Đường dẫn | Guard |
|---|---|---|
| POST | `/api/payment/checkout` | `UserAuthGuard` |
| GET | `/api/payment/order/:orderCode` | `UserAuthGuard` |
| POST | `/hooks/sepay-payment` | khóa bí mật `X-Secret-Key` |
