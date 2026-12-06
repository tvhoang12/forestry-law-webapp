# PHỤ LỤC {#sec:phu-luc .unnumbered}

## Phụ lục A. Danh sách endpoint của máy chủ backend {#sec:pl-api .unnumbered}

Danh sách được lập từ các controller của các module được nạp vào máy chủ backend tại mã c65bc37. Module đặt lịch tư vấn không được nạp nên không có trong danh sách.

| Module | Số endpoint | Endpoint |
|---|---|---|
| Kiểm tra trạng thái | 2 | GET `/`; GET `/health` |
| Xác thực (`auth`) | 8 | POST `/api/auth/signin`; POST `/api/auth/signout`; GET `/api/auth/providers`; POST `/api/auth/session`; GET `/api/auth/google`; GET `/api/auth/google/callback`; GET `/api/auth/github`; GET `/api/auth/github/callback` |
| Tài khoản (`user`) | 13 | POST `/api/user/register/send-code`; POST `/api/user/register/verify`; POST `/api/user/forgot-password`; POST `/api/user/forgot-password/verify`; POST `/api/user/reset-password`; POST `/api/user/resend-code`; POST `/api/user/login`; POST `/api/user/logout`; GET `/api/user`; GET `/api/user/:id`; POST `/api/user`; PUT `/api/user/:id`; DELETE `/api/user/:id` |
| Thông tin cá nhân (`user-info`) | 20 | GET `/api/user-info/profile`; PUT `/api/user-info/profile`; POST `/api/user-info/change-email/request`; POST `/api/user-info/change-email/verify`; POST `/api/user-info/change-email/resend`; POST `/api/user-info/change-password`; POST `/api/user-info/avatar`; DELETE `/api/user-info/avatar`; GET `/api/user-info/saved-news`; POST `/api/user-info/saved-news/:newsId`; DELETE `/api/user-info/saved-news/:newsId`; GET `/api/user-info/news-history`; POST `/api/user-info/news-history/:newsId`; DELETE `/api/user-info/news-history`; GET `/api/user-info/saved-documents`; POST `/api/user-info/saved-documents/:documentId`; DELETE `/api/user-info/saved-documents/:documentId`; GET `/api/user-info/document-history`; POST `/api/user-info/document-history/:documentId`; DELETE `/api/user-info/document-history` |
| Tin tức (`news`) | 11 | GET `/api/news`; POST `/api/news/propose`; GET `/api/news/my-proposals`; GET `/api/news/admin/proposals`; PATCH `/api/news/admin/proposals/:id/review`; GET `/api/news/:id`; POST `/api/news/upload-image`; POST `/api/news`; POST `/api/news/bulk`; PUT `/api/news/:id`; DELETE `/api/news/:id` |
| Văn bản (`documents`) | 10 | GET `/api/documents`; POST `/api/documents/propose`; GET `/api/documents/my-proposals`; GET `/api/documents/admin/proposals`; PATCH `/api/documents/admin/proposals/:id/review`; GET `/api/documents/:id`; GET `/api/documents/:id/download`; POST `/api/documents`; PUT `/api/documents/:id`; DELETE `/api/documents/:id` |
| Chatbot (`chatbot`) | 7 | GET `/api/chatbot/health`; GET `/api/chatbot/sessions`; POST `/api/chatbot/sessions`; GET `/api/chatbot/sessions/:id`; DELETE `/api/chatbot/sessions/:id`; PATCH `/api/chatbot/sessions/:id`; POST `/api/chatbot/message` |
| Khóa API (`api-key`) | 5 | POST `/api/api-keys/generate`; GET `/api/api-keys/developer/:developerId`; POST `/api/api-keys/:id/revoke`; DELETE `/api/api-keys/:id`; GET `/api/api-keys/logs` |
| Gói dịch vụ (`subscription`) | 5 | GET `/api/subscription/plans`; GET `/api/subscription/my-plan`; POST `/api/subscription/upgrade`; GET `/api/subscription/orders`; GET `/api/subscription/admin/orders` |
| Thanh toán (`payment`) | 3 | POST `/api/payment/checkout`; GET `/api/payment/order/:orderCode`; POST `/hooks/sepay-payment` |

: Endpoint của máy chủ backend theo module {#tbl:pl-api}
