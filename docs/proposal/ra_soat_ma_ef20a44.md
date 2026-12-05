# Rà soát mã nguồn nhánh main tại `ef20a44` (2026-12-03)

- Phạm vi: nhánh `main`, commit `ef20a44` ("fix: chatbot multi-agent dùng Qwen trên server, bỏ fallback, hiển thị references").
- Cách làm: đọc mã, **chưa chạy** hệ thống hay test nào. Một biểu thức chính quy của lớp dịch SQL được chạy thử riêng trong Node để xác nhận lỗi B4.
- Người làm: công cụ AI (xem `docs/ai-log.md`). Nhóm cần kiểm tra lại trước khi dùng làm căn cứ.
- Nhánh `feature-nguyen`: một commit "First commit" ngày 2026-09-04, không có lịch sử chung với main. Đây là một bản upload cũ của dự án, nên không thuộc phạm vi báo cáo.

## 1. Bảng bằng chứng theo chương

| Bằng chứng | Vị trí | Dùng cho | Trạng thái |
|---|---|---|---|
| Văn bản pháp luật gốc (28 file `.doc` và Markdown đã chuyển) | `ai-engine/data_RAG_new.zip` | C1, C3, C4 | ok |
| Danh mục 28 văn bản đã crawl (3 Luật, 14 Nghị định, 11 Thông tư) | `ai-engine/scripts/crawl_tvpl_documents.py` (dòng 3–15) | C1 | ok, cần đối chiếu nguồn chính thức |
| Kho 624 đoạn (421 đoạn của Luật Lâm nghiệp và 203 đoạn của 28 văn bản khác) | `data_RAG_new.zip` → `data/processed/all_documents_5w1h.json` | C3, C4, C5 | Nhóm nói đây là kho đã nạp, nhưng chưa kiểm chứng trên Milvus. File này **không có trường ghi chú sửa đổi**. |
| Luật Lâm nghiệp hợp nhất: 421 đoạn, có 5W1H và ghi chú sửa đổi | `ai-engine/scripts/luatlamnghiep_2026.json` | C3, C4 | ok |
| Pipeline dữ liệu (16 script) | `ai-engine/scripts/` | C4 | ok, xem mục 2.3 |
| Dịch vụ AI: các endpoint, truy hồi lai, đa tác tử | `ai-engine/src/` | C2, C3, C4 | ok |
| Backend: 11 controller, 88 endpoint đang mount | `backend/src/` | C3, C4, Phụ lục | ok, có lỗi (mục 3) |
| Lược đồ cơ sở dữ liệu: 25 bảng | `database/init.sql`, `database/migrations/`, các bảng tạo lúc chạy trong `chatbot.service.ts` | C3 | ok, có điểm lệch (mục 3) |
| Frontend: các route public, người dùng, quản trị | `frontend/src/App.jsx` | C3, C4 | ok |
| Triển khai: 9 dịch vụ Docker Compose | `docker-compose.yml`, `deploy.sh` | C4, Phụ lục | Có mâu thuẫn về máy đích (mục 4) |
| Test bảo mật và đồng thời (8 ca) | `backend/test/security-concurrency.spec.js` | C5 | Có test, **chưa có kết quả chạy** |
| Script thử dịch vụ AI (4 file, không có assert chuẩn) | `ai-engine/tests/` | C5 | Có script, **chưa có kết quả** |
| Bộ câu hỏi đánh giá có nhãn, script đánh giá, bảng chấm | Không có | C5 | missing |
| Log triển khai, số đo hiệu năng | Không có | C4, C5 | missing |
| Bằng chứng nhu cầu người dùng, khảo sát | Không có | Mở đầu, C1 | missing: cần nguồn bên ngoài |
| Tài liệu tham khảo | Không có `.bib` | C1, C2 | missing: tra và xác minh nguồn chính thức |
| Lý do của các quyết định thiết kế | `docs/proposal/decisions.md`, phần lớn là `[MISSING]` | C2, C3 | Nhóm cần viết |

**Viết được ngay:** C1, C2, khung Phần đầu, nháp Mở đầu.
**Chờ sửa lỗi và gắn tag:** C3, C4, C5, Phụ lục, Kết luận.

## 2. Sự kiện kỹ thuật chính (đọc mã tại `ef20a44`)

### 2.1 Dịch vụ AI (`ai-engine/src`, FastAPI, cổng 8001)

- **Endpoint** (`routers/api_v1.py`, `main.py`):
  - `GET /health`: trả 200 khi mô hình embedding và Milvus sẵn sàng. Neo4j và LLM chỉ được báo trạng thái.
  - `POST /api/v1/embeddings`
  - `POST /api/v1/rag/search`: chỉ truy hồi; `top_k` từ 1 đến 20, mặc định 4.
  - `POST /api/v1/rag/ask`: RAG một lượt.
  - `POST /api/v1/rag/chat`: điều phối đa tác tử; câu hỏi tối đa 4000 ký tự, lịch sử tối đa 12 mục.
  - Mã lỗi: 502 khi LLM lỗi, 503 khi Milvus hoặc Neo4j lỗi, 500 cho lỗi khác. Không có câu trả lời dự phòng.
- **LLM**:
  - `LLM_PROVIDER=tunnel`; mô hình mặc định `Qwen/Qwen3.5-4B` (`config.py:56`).
  - Gọi `POST /v1/chat/completions` theo chuẩn OpenAI (`llm_service.py:278-328`).
  - Quá thời gian sau 120 s; `max_tokens` 2048 cho tổng hợp, 512 cho các bước phụ; temperature 0,2.
  - Chế độ suy nghĩ (`enable_thinking`) bật khi câu hỏi khớp 1 trong 19 mẫu regex (`llm_service.py:65-78`).
  - Mã chạy mô hình cục bộ bằng llama.cpp vẫn còn, nhưng đã bị vô hiệu: thư viện bị comment trong `requirements.txt`.
  - Mã nguồn không còn dùng Gemini.
- **Truy hồi lai** (`services/rag_service.py`):
  - Mô hình embedding `paraphrase-multilingual-MiniLM-L12-v2`, 384 chiều, chuẩn hóa vector.
  - Collection Milvus `luat_lam_nghiep_2026`, chỉ mục HNSW, độ đo COSINE, M=8, efConstruction=64; khi tìm dùng ef=64 (`json_to_milvus.py:147-151`, `rag_service.py:145`).
  - Tập ứng viên gồm `max(12, 3·top_k)` đoạn. Sau khi loại trùng theo tên Điều, giữ tối đa `min(top_k, 5)` đoạn (`rag_service.py:139, 202`).
  - Điểm = cosine + 3,0 nếu Điều trùng số Điều được hỏi + 0,4 × số từ khóa khớp trong danh sách 19 từ khóa cố định (`rag_service.py:121-126, 166-176`).
  - Không có reranker, BM25 hay ngưỡng độ tương đồng.
  - Neo4j được gọi đúng một truy vấn để lấy `historical_note` của các node `Dieu` đã truy hồi (`rag_service.py:212-217`). Không duyệt quan hệ.
  - Neo4j lỗi thì truy hồi trả 503.
- **Lược đồ đồ thị** (do script nạp tạo):
  - Node: `Luat`, `Chuong`, `Dieu`, `Khoan`, `VanBanSuaDoi`, `CoQuan`.
  - Quan hệ: `THUOC_LUAT`, `THUOC_CHUONG`, `THUOC_DIEU`, `SUA_DOI_BOI`, `LIEN_QUAN_THAM_QUYEN`, `THAY_THE_THAM_QUYEN`.
  - Định danh `Dieu` chỉ gồm số Điều, nên khi nạp nhiều văn bản thì Điều N của văn bản sau ghi đè Điều N của văn bản trước.
- **Điều phối đa tác tử** (`services/multi_agent_graph.py`, LangGraph). Luồng xử lý:
  1. Tác tử định tuyến phân loại câu hỏi.
  2. Câu chào hỏi đi sang tác tử trò chuyện rồi kết thúc.
  3. Câu hỏi pháp lý đi qua lần lượt: tác tử viết lại câu hỏi → bước truy hồi lai → bước phân tích ngữ cảnh (không gọi LLM) → tác tử tổng hợp → tác tử kiểm duyệt.
  4. Gói trả phí mà chưa đạt kiểm duyệt, và chưa quá 2 vòng, thì quay lại tác tử tổng hợp. Các trường hợp còn lại kết thúc.
- **Khác biệt giữa hai loại gói trong luồng:**

  | Bước | Gói `free` | Gói trả phí |
  |---|---|---|
  | Định tuyến | So khớp 6 cụm chào hỏi, không gọi LLM | Gọi LLM |
  | Viết lại câu hỏi | Bỏ qua | Gọi LLM khi có lịch sử |
  | Kiểm duyệt | Bỏ qua | Gọi LLM |
  | `top_k` yêu cầu | 8 | 10 |

  Cả hai gói đều bị giới hạn còn tối đa 5 đoạn.
- **Lịch sử hội thoại:** tác tử viết lại câu hỏi dùng 6 tin nhắn gần nhất, tác tử tổng hợp dùng 4 tin. Mỗi tin cắt ở 1200 ký tự.
- **Quy tắc của tác tử tổng hợp** (`SYNTHESIS_RULES`, dòng 25–37):
  - Trích dẫn Điều, Khoản và tên văn bản.
  - So sánh quy định trước và sau sửa đổi khi có ghi chú.
  - Chỉ dùng ngữ cảnh đã truy hồi; điểm nào ngữ cảnh không có thì nói không quy định.
  - Lịch sử hội thoại không dùng làm căn cứ.

### 2.2 Backend (NestJS, `backend/src`)

- **Module được mount:** auth, user, user-info, news, documents, chatbot, api-key, subscription, payment, cùng controller gốc. Module `appointments` có mã nhưng **không được import** trong `app.module.ts:20-32`.
- **Cấu hình chung:**
  - Tiền tố `api`, trừ `/`, `health` và `hooks/*`.
  - `ValidationPipe` với whitelist.
  - Swagger tại `/api-docs`.
  - Docker chạy backend ở cổng 3001.
- **Guard:**
  - `JwtAuthGuard`: dùng cho user-info.
  - `UserAuthGuard`: nhận khóa API hoặc JWT.
  - `OptionalUserAuthGuard`
  - `AdminAuthGuard`: id phải bằng `ADMIN_USER_ID` và vai trò là admin, nên chỉ có một tài khoản quản trị.
  - Không có guard theo vai trò cho vai trò khác.
- **Xác thực:**
  - JWT HS256, payload `{id, username, role}`, hết hạn 1 ngày. Hạn này cố định trong code, `JWT_EXPIRES_IN` không được đọc.
  - Token được trả về trong body và đồng thời đặt cookie `fl_jwt` HttpOnly.
  - OAuth Google và GitHub viết tay bằng `fetch`.
  - Mật khẩu băm PBKDF2-HMAC-SHA512, 1.000 vòng, salt 16 byte, đầu ra 64 byte (`user.service.ts:28-41`).
  - Mã xác minh 6 chữ số, hiệu lực 10 phút, lưu trong `Map` bộ nhớ.
- **Gói dịch vụ** (`subscription.service.ts:106-178`):

  | Gói | Giá (VND/tháng) | Token/ngày | Đề xuất nội dung |
  |---|---|---|---|
  | `free` | 0 | 10.000 | Không |
  | `plus` | 49.000 | 100.000 | Không |
  | `pro` | 149.000 | 500.000 | Có |
  | `max` | 299.000 | 2.000.000 | Có |

  - Mỗi câu hỏi cần số dư tối thiểu 50 token.
  - Số dư được đặt lại theo ngày UTC.
  - Token bị trừ bằng `UPDATE … WHERE tokenBalance >= @used`.
- **Thanh toán SePay** (`payment.service.ts`):
  - Dùng SDK `sepay-pg-node`. Backend tạo URL và các trường form thanh toán, kèm ảnh QR qua `qr.sepay.vn`; trình duyệt chuyển sang trang SePay.
  - Webhook `POST /hooks/sepay-payment` kiểm tra HMAC-SHA256 trên `${timestamp}.${rawBody}`, lệch thời gian tối đa 300 s, so sánh hằng thời gian.
  - Chống cấp token hai lần: chỉ cập nhật khi đơn còn `pending`.
- **Khóa API:**
  - Tiền tố `flapikey-` cộng 48 ký tự hex. Lưu băm SHA-256, lưu thêm 16 ký tự đầu; thời hạn tối đa 90 ngày.
  - Nhật ký chỉ ghi trên route chatbot.
  - Khóa test chỉ bật khi `ENABLE_TEST_BACKDOOR=true`; mặc định tắt.
- **Chatbot:**
  - Gọi `POST {AI_SERVICE_URL}/api/v1/rag/chat`, chờ tối đa 300.000 ms.
  - Gửi 10 tin nhắn gần nhất. Gói `plus`, `pro`, `max` và admin được gửi là `paid`.
  - Mã lỗi: quá thời gian trả 504, lỗi mạng 503, dịch vụ AI lỗi 502. Không trừ token khi lỗi.
  - Cột `ChatMessages.retrievalMethod` ghi tên bộ điều phối.
  - Khi dịch vụ AI không báo số token, số token được ước lượng bằng độ dài chuỗi chia 3,5.
- **Redis:**
  - Đang dùng: mã xác minh đổi email (TTL 600 s), kiểm tra sức khỏe.
  - Không dùng: khóa `cache:embedding` chỉ nằm trong mã chết. Không có cache câu trả lời và không có rate limiter.

### 2.3 Dữ liệu và triển khai

- **Pipeline dữ liệu:**
  1. Crawl 28 văn bản.
  2. Chuyển `.doc` sang Markdown.
  3. Chia đoạn theo Điều và Khoản, gắn 5W1H bằng quy tắc regex hoặc viết tay. Không dùng LLM; mọi đoạn có `explanation_status: "draft"`.
  4. Gắn ghi chú sửa đổi theo bảng viết tay cho 16 Điều.
  5. Gộp dữ liệu.
  6. Nạp Milvus (`json_to_milvus.py`) và nạp Neo4j (`update_neo4j_comprehensive.py`).

  Script `json_to_neo4j.py` bị lỗi, không chạy được.
- **Docker Compose: 9 dịch vụ**, tổng giới hạn bộ nhớ khoảng 10,9 GB:

  | Dịch vụ | Phiên bản, cổng | Giới hạn bộ nhớ |
  |---|---|---|
  | mysql | 8.0 | 384 MB |
  | redis | 7 | 64 MB |
  | etcd | — | 96 MB |
  | minio | — | 192 MB |
  | milvus | 2.4.1 | 896 MB |
  | neo4j | 5 | 640 MB |
  | ai-service | — | 8.192 MB |
  | backend | cổng 3001 | 384 MB |
  | frontend | cổng 8080 | 64 MB |

- **Môi trường chạy:** Node 20, Python 3.11, torch CPU.
- **Frontend:** React 18, Vite 5, react-router 6, TipTap. Chỉ dùng theme `editorial`. Các đường dẫn `/quiz`, `/library`, `/guide` chỉ còn là chuyển hướng.

## 3. Lỗi cần sửa trước đợt B (nhóm quyết định sửa gì)

Mức độ: **N** = nghiêm trọng, **T** = trung bình, **N/A** = chỉ ảnh hưởng nội dung báo cáo.

Nhóm ghi ý kiến vào dòng **Nhóm comment** dưới mỗi lỗi, ví dụ: sửa / không sửa / sửa một phần, ai sửa, commit sửa, hoặc lý do giữ nguyên.

Mục **Giải thích** được bổ sung ngày 2026-12-03 sau khi đọc lại mã tại `ef20a44`. Mục này nói vì sao đoạn mã sai và sai dẫn tới hậu quả gì, kèm kịch bản cụ thể. Chỗ nào comment của nhóm dựa trên một giả định khác với mã, giải thích có ghi "Đối chiếu với comment". Đường dẫn API trong phần này đã gồm tiền tố `/api`.

### Mức N: nghiêm trọng

#### B1. Module đặt lịch tư vấn không được mount

- **Lỗi:** Module đặt lịch tư vấn không được import, nên `/api/appointments` không tồn tại, trong khi trang `/appointments` vẫn gọi tới.
- **Vị trí:** `backend/src/app.module.ts:20-32`; `frontend/src/features/appointments/api/appointmentsApi.js:11`
- **Giải thích:**
  - *Tại sao sai:* Trong NestJS, controller của một module chỉ được đăng ký route khi module đó nằm trong `imports` của `AppModule`, hoặc của một module đã được import. Thư mục `backend/src/modules/appointments/` có đủ controller, service và DTO, nhưng `AppointmentsModule` không có trong 11 module được import.
  - *Sai như thế nào:* Trang `/appointments` có trong `App.jsx` (dòng 93) và menu `Navbar.jsx` (dòng 102, "Đặt lịch tư vấn"). Trang này gọi `GET/POST/PUT/DELETE /api/appointments`, và mọi yêu cầu đều nhận 404, nên người dùng thấy trang lỗi hoặc danh sách rỗng.
  - *Lưu ý:* Nếu chỉ import lại module thì sẽ gặp ngay lỗi B4, vì `appointments.service.ts:148` dùng `DELETE FROM Appointments OUTPUT DELETED.id WHERE id = @id`: xóa một lịch hẹn sẽ xóa cả bảng.
  - *Đối chiếu với comment:* Muốn ẩn hẳn tính năng thì cần gỡ cả route trong `App.jsx`, mục menu trong `Navbar.jsx`, và các chỗ nhắc tới lịch hẹn trong `Footer.jsx` và `ActivityHistoryView.jsx`. `plan.md` cũng cần sửa ở yêu cầu R5.3 (đặt lịch).
- **Nhóm comment:** Hãy comment API này lại không cho trang gọi tới bằng bất cứ cách nào do tính năng này đang phát triển và chưa được chính thức.

#### B2. Endpoint quản lý khóa API không có guard

- **Lỗi:** Các endpoint quản lý khóa API không có guard: ai cũng tạo được khóa cho `developerId` bất kỳ. `developerId` dạng số được hiểu là user id, và user 1 được coi là admin.
- **Vị trí:** `api-key.controller.ts:16-79`; `user-auth.guard.ts:33-36`; `optional-user-auth.guard.ts:25`
- **Giải thích:**
  - *Tại sao sai:*
    - `ApiKeyController` không có `@UseGuards` ở cả cấp lớp lẫn cấp phương thức. Vì vậy 5 endpoint sau mở cho bất kỳ ai, kể cả người chưa đăng nhập: `POST /api/api-keys/generate`, `GET /api/api-keys/developer/:developerId`, `POST /api/api-keys/:id/revoke`, `DELETE /api/api-keys/:id`, `GET /api/api-keys/logs`.
    - `developerId` do người gọi tự gõ và không được đối chiếu với tài khoản nào.
    - Khi khóa được dùng, `UserAuthGuard` lấy `parseInt(developerId)` làm `user.id`. `OptionalUserAuthGuard` còn gán `id = 1` khi `developerId` không phải số.
    - Nhiều chỗ khác coi `userId === 1` là quản trị viên: `chatbot.service.ts` (dòng 532, 591, 635, 1094), `subscription.service.ts` (dòng 525, 1103, 1158, 1286) và `subscription.controller.ts:39`. Các chỗ này không dùng `ADMIN_USER_ID` như `AdminAuthGuard`, nên hai cơ chế xác định quản trị viên lệch nhau.
  - *Sai như thế nào:* Một người lạ, không cần tài khoản, gửi `POST /api/api-keys/generate` với `{"developerId":"1","name":"x"}` và nhận một khóa hợp lệ trong 90 ngày. Với khóa đó, họ được coi là user 1:
    - hỏi chatbot mà không bị trừ token;
    - đọc và xóa phiên trò chuyện của mọi người dùng.

    Không cần khóa nào, họ cũng liệt kê được khóa của người khác, thu hồi hoặc xóa khóa bất kỳ theo id, và đọc toàn bộ nhật ký dùng khóa.
  - *Đối chiếu với comment:* Nếu `developerId` chỉ được tạo trong database, nhóm cần chốt thêm hai điểm:
    - Ai được gọi `generate`: chỉ admin, hay cả người dùng tạo khóa cho chính mình với `developerId` bằng id của họ. -> chỉ admin
    - Có bỏ các phép so sánh `userId === 1` để chỉ dùng `ADMIN_USER_ID` và cột `role` hay không. -> admin id được cố định nên phần mã này hãy đề xuất phương pháp tốt nhất để quản trị phần này, trang admin hãy đề xuất phương pháp tách nó ra 1 port riêng mà không phải gen thêm code
- **Nhóm comment:** Hãy tạo guard cho việc quản lý khóa trên với admin thì được quyền truy cập tất cả các mục các api còn user thì bị hạn chế chỉ có thể update thông tin của và liên quan đến chính user đó còn muốn tạo developer id cần tạo trực tiếp qua database không thể tạo với bất cứ cách nào khác(nếu liên quan đến mã terminal hay điều chỉnh trên server hãy hỏi để tôi duyệt trước khi xử lý)

#### B3. Nâng gói trả phí không cần thanh toán

- **Lỗi:** `POST /subscription/upgrade` với `paymentMethod: 'direct_activation'` nâng gói mà không thanh toán. Ngoài ra `POST /payment/simulate` mở cho mọi người dùng đăng nhập.
- **Vị trí:** `subscription.service.ts:727-876` (dòng 826); `payment.controller.ts:69-82`
- **Giải thích:**
  - *Tại sao sai:*
    - Module payment đã có luồng thanh toán đúng: tạo checkout SePay, chờ webhook, rồi gọi `completePaidOrder`.
    - `POST /api/subscription/upgrade` là một đường tắt song song: chỉ cần đăng nhập. `upgradeSubscription` ghi đơn với `paymentStatus = 'completed'`, `paymentMethod = 'direct_activation'` và cấp token ngay, không có bước thanh toán nào.
    - `POST /api/payment/simulate` gọi thẳng `completePaidOrder(orderCode)`. Nó không kiểm tra môi trường đang là sandbox hay production, và không kiểm tra đơn có thuộc người gọi hay không.
  - *Sai như thế nào:* Có ba cách lấy gói trả phí mà không trả tiền:
    - Tài khoản `free` gửi `POST /api/subscription/upgrade` với `{"plan":"max"}` và có ngay gói `max` kèm token.
    - Tạo đơn qua luồng thanh toán, không chuyển tiền, rồi gửi `POST /api/payment/simulate` với mã đơn để kích hoạt.
    - Dùng mã đơn của người khác, nếu biết mã.

    Bảng `SubscriptionOrders` khi đó ghi các đơn "đã hoàn tất" với số tiền bằng giá gói, nên doanh thu trên trang quản trị không khớp với tiền thật.
  - *Về "backdoor key":*
    - Khóa backdoor có id 999999 và không giới hạn token. Nó chỉ bật khi `ENABLE_TEST_BACKDOOR=true` và có `TEST_BACKDOOR_KEY`. `.env.example` đặt cờ là `false` nhưng vẫn ghi sẵn giá trị khóa.
    - Khóa này được nhận diện ở nhiều nơi: `api-key.service.ts:176-195`, hai guard, `chatbot.service.ts`, `subscription.service.ts` và mô tả Swagger trong `chatbot.controller.ts`. Muốn gỡ thì phải gỡ ở tất cả các chỗ đó và xóa hai biến khỏi `.env.example`.
- **Nhóm comment:** Sửa lỗi này bắt buộc tất cả user trừ admin phải tiến hành thanh toán trước khi nâng gói và xóa đi backdoor key và token cho tôi
Fix lỗi này cho tôi

#### B4. Lớp dịch SQL Server sang MySQL sinh câu lệnh sai

- **Lỗi:** Lớp dịch biến `DELETE FROM Users OUTPUT ... WHERE id=@id` thành `DELETE FROM Users`. `UPDATE ... OUTPUT` nhiều dòng thì gây lỗi cú pháp. Response của `INSERT ... OUTPUT` có trả cả băm mật khẩu.
- **Vị trí:** `core/database/database.provider.ts:63-115`; `user.service.ts:846-874`
- **Giải thích:**
  - *Tại sao sai:* Các câu lệnh viết theo cú pháp SQL Server (`OUTPUT`, `GETDATE()`, `[tên]`). `MySQLRequest.query` dùng biểu thức chính quy để dịch các câu này trước khi gửi sang MySQL. Biểu thức xử lý `OUTPUT` (dòng 66, 71) bắt từ `OUTPUT` đến ngay trước `VALUES`, `SELECT` hoặc **cuối chuỗi**, không vượt qua dấu xuống dòng, rồi xóa cả đoạn bắt được.
  - *Sai như thế nào:*
    - **Xóa người dùng xóa cả bảng.** Câu `DELETE FROM Users OUTPUT DELETED.id WHERE id = @id` (dòng 874) nằm trên một dòng và không có `VALUES` hay `SELECT`. Biểu thức bắt luôn `OUTPUT DELETED.id WHERE id = @id` tới cuối chuỗi, nên câu gửi đi là `DELETE FROM Users`.
      - Các khóa ngoại trỏ tới `Users` đều là `ON DELETE SET NULL` hoặc `CASCADE`, nên không chặn được lệnh xóa.
      - Kết quả MySQL không có `insertId` nên `recordset` rỗng, và hàm còn báo "Không tìm thấy người dùng" sau khi đã xóa hết.
      - Kịch bản: quản trị viên xóa một tài khoản thì mọi tài khoản, kể cả tài khoản quản trị, đều mất.
    - **Sửa người dùng luôn lỗi.** Câu `UPDATE Users ... OUTPUT INSERTED... WHERE id = @id` (dòng 846-857) viết trên nhiều dòng. Biểu thức không khớp, `OUTPUT` còn nguyên, và MySQL báo lỗi cú pháp. Chức năng quản trị viên sửa người dùng vì vậy luôn thất bại.
    - **Lộ băm mật khẩu.** Với `INSERT ... OUTPUT`, lớp dịch bỏ danh sách cột trong `OUTPUT` và chạy `SELECT *` theo `insertId`. Đối tượng `user` trả về khi đăng ký (dòng 204-220 và 483-501) vì vậy có cả cột `password`, gồm salt và băm.
    - Mẫu `DELETE ... OUTPUT` còn xuất hiện ở `appointments.service.ts:148`.
  - *Đối chiếu với comment:* Các câu lệnh đã đọc đều truyền giá trị qua tham số `?` của mysql2, không nối chuỗi, nên không có lỗ SQL injection theo kiểu thường gặp. Lỗi ở đây là lớp dịch làm sai nghĩa câu lệnh. Cách sửa gọn nhất là viết lại các câu dùng `OUTPUT` theo cú pháp MySQL, rồi bỏ phần dịch `OUTPUT` khỏi `database.provider.ts`. Ca kiểm thử chống injection nên kiểm tra chuỗi được lưu nguyên văn (xem B11).
- **Nhóm comment:** Điều chỉnh lại lỗi trong các lệnh SQL server thành dùng hết MySQL chú ý phần kiểm tra mật khẩu phải có check lỗi injection và các lỗi khác liên quan đến MySQL

#### B5. Secret webhook viết cứng trong mã

- **Lỗi:** Secret webhook dự phòng trong mã trùng với giá trị trong `backend/.env.example`. Có giá trị merchant và ngân hàng viết cứng.
- **Vị trí:** `payment.service.ts:25-27,102`
- **Giải thích:**
  - *Tại sao sai:* `getSepayConfig()` dùng dạng `process.env.X || 'giá trị mặc định'`.
    - Giá trị mặc định của `SEPAY_WEBHOOK_SECRET`, `SEPAY_SECRET_KEY`, `SEPAY_MERCHANT_ID` và `SEPAY_ACCOUNT_NAME` trùng hoàn toàn với `backend/.env.example`, tức là đã công khai trong repo.
    - Số tài khoản và tên ngân hàng cũng có giá trị viết cứng (dòng 102-104).
  - *Sai như thế nào:* Nếu máy chủ quên đặt `SEPAY_WEBHOOK_SECRET` hoặc gõ sai tên biến, hệ thống không báo lỗi mà lặng lẽ dùng secret công khai. Khi đó ai đọc được repo cũng tính được chữ ký HMAC hợp lệ, gửi webhook giả tới `POST /api/hooks/sepay-payment` với mã đơn của mình, và được kích hoạt gói mà không trả tiền. Tương tự, nếu thiếu biến tài khoản ngân hàng, mã QR sẽ trỏ về tài khoản mặc định thay vì tài khoản của nhóm.
  - *Ghi thêm:* Khi chữ ký sai, dòng 176 ghi vào log cả chữ ký mong đợi (`Kỳ vọng: ${expectedSignature}`). Ai đọc được log có thể lấy chữ ký đúng để gửi lại cùng nội dung trong cửa sổ 300 giây. Nên bỏ chữ ký mong đợi khỏi log, và cho máy chủ dừng khởi động khi thiếu biến bắt buộc.
- **Nhóm comment:** Bỏ hoàn toàn cách thức sửa và viết code dạng fallback như thế này, nếu có lỗi thì trả về thông báo lỗi thay vì fallback

### Mức T: trung bình

#### B6. Cài mới bằng Docker thiếu cột của migration

- **Lỗi:** Cài mới bằng Docker chỉ chạy `init.sql`, nên thiếu cột của migration 2 (`tokenBalance`, `status`...).
- **Vị trí:** `docker-compose.yml:29`; `database/migrations/`
- **Giải thích:**
  - *Tại sao sai:*
    - Image MySQL chỉ chạy các file trong `/docker-entrypoint-initdb.d/` khi volume dữ liệu còn trống. `docker-compose.yml` chỉ gắn `init.sql` vào đó, nên 3 file trong `database/migrations/` không bao giờ chạy.
    - `init.sql` tạo bảng theo lược đồ cũ:
      - `UserSubscriptions` có `dailyQueryLimit` nhưng thiếu `tokenBalance`, `totalTokensUsed`, `minTokenAsk`, `canProposeContent`.
      - `News` và `LegalDocuments` thiếu `status`, `submittedBy` và các cột duyệt bài.
    - Lúc khởi động, `subscription.service.ts` chạy `CREATE TABLE IF NOT EXISTS UserSubscriptions` (lệnh này có `tokenBalance`). Nhưng bảng đã có từ `init.sql` nên lệnh không làm gì, và lệnh `ALTER` sau đó chỉ thêm 4 cột: `lastResetDate`, `dailyTokensUsed`, `upgradedFromPlan`, `oldPlanExpiresAt`.
  - *Sai như thế nào:* Trên máy chủ cài mới bằng `docker compose up`:
    - mọi truy vấn có `tokenBalance` báo `Unknown column 'tokenBalance'`, nên xem gói, hỏi chatbot và thanh toán đều lỗi;
    - trang tin tức lọc `WHERE status = 'approved'` cũng báo `Unknown column 'status'`.

    Máy phát triển của nhóm chạy được vì database đã được nâng cấp bằng tay, nên lỗi chỉ lộ ra khi triển khai mới.
  - *Đối chiếu với comment:* Việc build image ra một thư mục riêng (ví dụ bằng `docker save`) rồi đưa lên server là một yêu cầu khác về đóng gói, và không sửa được lỗi này. Image chỉ chứa mã chương trình; lược đồ MySQL được tạo trên server lúc volume trống. Vẫn cần gộp migration vào `init.sql`, hoặc gắn thêm các file migration vào `/docker-entrypoint-initdb.d/` theo đúng thứ tự.
- **Nhóm comment:** hãy triển khai như đề xuất và tiến hành thêm việc build ra image và lưu vào 1 folder cố định

#### B7. OAuth dùng `state` cố định

- **Lỗi:** OAuth dùng `state` cố định và không kiểm tra, có nguy cơ CSRF. JWT được trả qua query string.
- **Vị trí:** `oauth.service.ts:34,117,241-245`
- **Giải thích:**
  - *Tại sao sai:*
    - Theo OAuth 2.0 (RFC 6749, mục 10.12), `state` phải là giá trị ngẫu nhiên gắn với phiên trình duyệt đã bắt đầu đăng nhập, và callback phải kiểm tra `state` nhận về khớp với giá trị đó.
    - Mã dùng chuỗi cố định `forestry_oauth_google` và `forestry_oauth_github`. Hai callback trong `auth.controller.ts` (dòng 78, 117) chỉ đọc `code` và `error`, bỏ qua `state`.
    - Sau khi đăng nhập, JWT được đưa về frontend qua URL `/auth/callback?token=...&user=...`, dù callback đã đặt cookie `HttpOnly`.
  - *Sai như thế nào:*
    - **CSRF đăng nhập.** Kẻ tấn công tự bắt đầu đăng nhập Google bằng tài khoản của mình, dừng trước bước callback và giữ lại URL callback có `code`. Họ gửi URL đó cho nạn nhân. Nạn nhân bấm vào và trình duyệt của nạn nhân được đăng nhập vào tài khoản của kẻ tấn công. Từ đó câu hỏi, tài liệu lưu và thanh toán của nạn nhân đều nằm trong tài khoản kẻ tấn công.
    - **Lộ token.** Token trên URL bị lưu vào lịch sử trình duyệt và log truy cập của Nginx hoặc proxy, và có thể lộ qua header `Referer`. Ai có token thì dùng được tài khoản cho tới khi JWT hết hạn (1 ngày).
- **Nhóm comment:** hãy fix lỗi này và commit ở branch main trước khi viết tiếp báo cáo

#### B8. Băm mật khẩu và mã xác minh yếu

- **Lỗi:** PBKDF2 chỉ 1.000 vòng, so sánh băm bằng `===`. Mã xác minh sinh bằng `Math.random`, không giới hạn số lần thử.
- **Vị trí:** `user.service.ts:28-45`
- **Giải thích:**
  - *Tại sao sai:*
    - **Số vòng PBKDF2.** PBKDF2 làm chậm việc dò mật khẩu bằng số vòng lặp. 1.000 vòng chỉ là mức tối thiểu ghi trong RFC 8018. OWASP hiện khuyến nghị hàng trăm nghìn vòng cho PBKDF2-HMAC-SHA512; Chương 2 ghi 220.000, con số này còn chờ kiểm tra lại.
    - **So sánh bằng `===`.** Phép so sánh dừng ở ký tự khác đầu tiên, nên về lý thuyết thời gian phản hồi lộ ra số ký tự đầu đúng. Cách viết chuẩn là `crypto.timingSafeEqual`. Rủi ro thực tế thấp, vì salt ngẫu nhiên.
    - **`Math.random()`.** Đây không phải bộ sinh số ngẫu nhiên an toàn mật mã: trạng thái của nó có thể suy ra từ các giá trị đã sinh. Nên dùng `crypto.randomInt(100000, 1000000)`.
    - **Số lần thử mã.** Không giới hạn số lần nhập sai mã. Mã có 900.000 giá trị và sống 10 phút; mã quên mật khẩu còn được gia hạn thêm 15 phút sau khi xác minh. Backend không có giới hạn tốc độ nào.
  - *Sai như thế nào:*
    - **Chiếm tài khoản.** Kẻ tấn công gọi "quên mật khẩu" với email của nạn nhân, rồi gửi liên tục các mã từ 100000 đến 999999 tới endpoint xác minh. Không có gì chặn, nên trong 10 phút có thể thử được phần lớn không gian mã; trúng mã thì đặt được mật khẩu mới.
    - **Dò mật khẩu offline.** Nếu bảng `Users` bị lộ (ví dụ qua B4), 1.000 vòng khiến việc dò mật khẩu nhanh hơn hàng trăm lần so với mức khuyến nghị.
  - *Ghi thêm:* Khi `NODE_ENV` khác `production`, phản hồi của "quên mật khẩu" trả luôn mã trong trường `devCode`.
    - Image Docker đặt `NODE_ENV=production` nên không bị.
    - Nếu chạy bằng `npm run start` trên server mà quên đặt biến này, ai cũng đặt lại được mật khẩu của người khác.
  - *Lưu ý khi sửa:* Băm hiện lưu dạng `salt:hash`, không ghi số vòng. Muốn tăng số vòng mà không khóa người dùng cũ, cần lưu thêm số vòng trong chuỗi băm và băm lại mật khẩu ở lần đăng nhập thành công tiếp theo.
  - *Đối chiếu với comment:* Trong mã, mã xác minh 6 số chỉ dùng cho **đăng ký** và **quên mật khẩu**, không dùng khi đăng nhập. Đăng nhập bằng mật khẩu hiện cũng không giới hạn số lần sai. Nhóm cần chốt giới hạn 10 lần áp cho luồng nào: đăng ký, quên mật khẩu, đăng nhập, hay cả ba. Ngoài ra, mã được giữ trong `otpStore`, là một `Map` trong bộ nhớ của tiến trình, nên bộ đếm số lần thử sẽ mất khi khởi động lại; cần lưu ở Redis nếu muốn giữ được qua lần khởi động lại.
- **Nhóm comment:** mã xác minh hãy giới hạn 10 lần thử nếu quá thì tự load lại trang đăng nhập không cho nhập tiếp và bỏ đi mã xác minh cũ và sinh mã mới cho lần đăng nhập mới

#### B9. Trừ token sau khi AI đã trả lời

- **Lỗi:** Khi trừ token thất bại, người dùng nhận 429 sau khi AI đã trả lời, và câu trả lời bị bỏ.
- **Vị trí:** `subscription.service.ts:1202-1213`
- **Giải thích:**
  - *Tại sao sai:* `chatbot.service.ts` làm theo thứ tự sau:
    1. Kiểm tra số dư (dòng 1099, `checkTokenAllowance`): chỉ cần số dư lớn hơn hoặc bằng `minTokenAsk`, mặc định 50.
    2. Lưu câu hỏi vào `ChatMessages` (dòng 1181).
    3. Gọi dịch vụ AI (dòng 1197).
    4. Trừ số token thực dùng (dòng 1217, `recordTokenUsage`).

    Lệnh `UPDATE` trừ token có điều kiện `tokenBalance >= @tokensUsed`. Nếu câu trả lời tốn nhiều token hơn số dư, không dòng nào được cập nhật và hàm ném lỗi 429.
  - *Sai như thế nào:* Ví dụ người dùng còn 300 token và hỏi một câu mà mô hình dùng 1.500 token.
    - Dịch vụ AI đã chạy xong và tốn tài nguyên máy chủ LLM, nhưng người dùng chỉ nhận lỗi 429 "hết token".
    - Câu trả lời không được lưu, còn câu hỏi đã lưu từ trước, nên lịch sử có câu hỏi mà không có câu trả lời.
    - Số dư vẫn là 300, nên người dùng có thể hỏi lại mãi, và mỗi lần máy chủ LLM lại chạy một lượt.

    Chú thích trong mã ("Still return the full AI answer and append the notice") mô tả ý định ngược với hành vi thực tế.
  - *Hướng sửa để nhóm chọn:*
    - Trừ tới hết số dư (về 0), vẫn trả câu trả lời kèm thông báo hết token.
    - Hoặc giữ chỗ trước một lượng token tối đa (theo `max_tokens`), rồi hoàn lại phần thừa.
- **Nhóm comment:** trừ tới hết số dư và trả câu trả lời kềm thông báo hết token

#### B10. Webhook không đối chiếu số tiền

- **Lỗi:** Webhook không đối chiếu số tiền đã trả với đơn. Hai lệnh UPDATE không nằm trong một transaction.
- **Vị trí:** `subscription.service.ts:968-1026`
- **Giải thích:**
  - *Tại sao sai:*
    - `processWebhook` (`payment.service.ts`) xác thực chữ ký đúng cách. Sau đó nó chỉ lấy **mã đơn**, theo thứ tự `order.order_invoice_number`, `order_invoice_number`, `code`, cuối cùng là tìm chuỗi bắt đầu bằng tiền tố đơn trong `content` (nội dung chuyển khoản), rồi gọi `completePaidOrder`.
    - `completePaidOrder` không so số tiền trong payload với `order.amount`, không kiểm tra loại thông báo, và chỉ ghi mã giao dịch SePay vào cột ghi chú.
  - *Sai như thế nào:*
    - **Chuyển thiếu tiền vẫn được gói đầy đủ.** Mã xử lý cả dạng webhook giao dịch ngân hàng (`payload.code`, `payload.content`). Ở dạng này, SePay báo các giao dịch vào tài khoản đã liên kết, và nội dung chuyển khoản do người chuyển tự gõ. Kịch bản: người dùng tạo đơn gói `max` rồi chuyển 1.000 đồng với nội dung là mã đơn. Webhook có chữ ký đúng (vì do SePay gửi), mã đơn khớp, và đơn được kích hoạt đủ gói `max`.
    - **Hai lệnh cập nhật không nằm trong một transaction.** Lệnh thứ nhất đánh dấu đơn `completed`; lệnh thứ hai cộng token vào `UserSubscriptions`.
      - Nếu lệnh thứ hai lỗi (ví dụ thiếu cột `tokenBalance` như B6, hoặc mất kết nối), đơn đã `completed` nhưng người dùng không nhận được gói.
      - Khi SePay gửi lại webhook, mã đi vào nhánh "đã kích hoạt" và bỏ qua. Người dùng đã trả tiền mà không có gói, và chỉ sửa được bằng tay.
  - *Đối chiếu với comment:*
    - Mỗi giao dịch SePay có mã riêng, nhưng mã hiện tại không dùng mã đó để quyết định. Thứ quyết định là mã đơn tìm thấy trong payload. Mã giao dịch riêng chỉ giúp chống tính một giao dịch hai lần, không chống được việc chuyển thiếu tiền.
    - Nếu hệ thống chỉ dùng IPN của cổng thanh toán SePay, nơi số tiền do cổng quy định, thì rủi ro thấp hơn. Khi đó nên bỏ nhánh `payload.code`/`payload.content` và vẫn nên so số tiền.
    - Câu hỏi còn mở ở mục 2.8 (nhóm đang cấu hình loại webhook nào) quyết định cách sửa chỗ này.
- **Nhóm comment:** mã giao dịch của webhook từ sepay đã có mã giao dịch riêng biệt cho giao dịch của từng lần tạo resquest tức là phần này mã giao dịch ở trên cổng thanh toán sepay sẽ là thứ quyết định user có hoàn thành giao dịch chưa.

#### B11. `npm test` chạy trên bản build cũ

- **Lỗi:** `npm test` chạy trên bản build cũ trong `backend/dist`, phải `npm run build` trước. Ca 3.2 chỉ kiểm tra `COUNT >= 0`, một điều kiện luôn đúng.
- **Vị trí:** `backend/package.json`; `security-concurrency.spec.js`
- **Giải thích:**
  - *Tại sao sai:*
    - Script `"test": "node --test test/security-concurrency.spec.js"` chạy file test, mà file test `require('../dist/...')`, tức là kiểm tra mã đã biên dịch trong `backend/dist/` chứ không phải `src/`.
    - Không có bước `pretest` để build trước. `dist/` lại nằm trong `.gitignore`, nên mỗi máy có một bản `dist` riêng và có thể cũ hơn `src/`.
  - *Sai như thế nào:*
    - Sửa lỗi trong `src/` rồi chạy `npm test` vẫn kiểm tra bản cũ: test có thể qua dù mã mới sai, hoặc trượt dù lỗi đã sửa. Máy chưa build lần nào thì test báo lỗi "Cannot find module".
    - Ca 3.2 gửi chuỗi tấn công SQL vào `userQuestion`, rồi chỉ kiểm tra `COUNT(*) >= 0`. Số đếm không bao giờ âm, nên phép kiểm tra luôn đúng. Ca này chỉ trượt khi bảng `Users` mất hẳn (truy vấn đếm lỗi), và không kiểm tra điều cần chứng minh: chuỗi được lưu nguyên văn vào `TokenUsageLogs`.
  - *Đính chính:* Bản trước ghi "không bao giờ thất bại". Chính xác là phép kiểm tra luôn đúng; ca chỉ thất bại khi chính truy vấn đếm bị lỗi.
  - *Ảnh hưởng tới báo cáo:* Kết quả `npm test` hiện tại không dùng làm bằng chứng cho Chương 5 được.
- **Nhóm comment:** fix lỗi này

#### B12. Docker gắn file dữ liệu không tồn tại

- **Lỗi:** `docker-compose.yml` gắn `ai-engine/data/processed/all_documents_5w1h.json` vào backend, nhưng file này không có trong cây thư mục.
- **Vị trí:** `docker-compose.yml:295`
- **Giải thích:**
  - *Tại sao sai:* Dòng 295 gắn `./ai-engine/data/processed/all_documents_5w1h.json` vào container backend tại `/app/data/luatlamnghiep_2026.json`. Thư mục `ai-engine/data/processed/` không có trong repo; file kho 624 đoạn chỉ nằm trong `data_RAG_new.zip`. Khi đường dẫn nguồn của một bind mount không tồn tại, Docker tự tạo một **thư mục** rỗng ở đó rồi gắn vào.
  - *Sai như thế nào:*
    - Trong container, `/app/data/luatlamnghiep_2026.json` là một thư mục. `loadLawData()` trong `chatbot.service.ts` thấy đường dẫn tồn tại vì `existsSync` trả `true`, gọi `readFileSync` và nhận lỗi `EISDIR`.
    - Lỗi bị bắt ở ngoài vòng lặp, nên các đường dẫn dự phòng khác không được thử, và bảng `LegalChunks` trong MySQL không được nạp. Trên máy chủ còn xuất hiện một thư mục rỗng tên `all_documents_5w1h.json`.
    - Ảnh hưởng thực tế nhỏ: chatbot lấy ngữ cảnh từ dịch vụ AI (Milvus). Bảng `LegalChunks` chỉ được nạp vào, không thấy chỗ nào đọc ra để trả lời.
  - *Gợi ý:* Bỏ dòng gắn này, cùng phần nạp `LegalChunks` nếu không dùng, hoặc gắn đúng một file có thật.
- **Nhóm comment:** file này đã được tôi tạo và xử lý các file luật theo json, hãy thiết lập toàn bộ các chu trình 

### Mức N/A: chỉ ảnh hưởng nội dung báo cáo

#### B13. Định danh Điều trong Neo4j trùng giữa các văn bản

- **Lỗi:** Định danh `Dieu` trong Neo4j trùng giữa các văn bản. File kho 624 đoạn không có ghi chú sửa đổi.
- **Vị trí:** Script nạp Neo4j; `data_RAG_new.zip`
- **Giải thích:**
  - *Tại sao sai:*
    - `ai-engine/scripts/update_neo4j_comprehensive.py` đọc kho 624 đoạn của 29 văn bản. Id của nút Điều chỉ lấy từ số Điều, ví dụ `D_5` cho "Điều 5", bất kể Điều đó thuộc Luật Lâm nghiệp hay một nghị định, thông tư.
    - Lệnh `MERGE (d:Dieu {id: $dieu_id})` vì vậy gộp Điều 5 của mọi văn bản vào một nút.
    - Phía truy hồi, `rag_service.py` (dòng 118, 212-217) cũng tìm theo `D_{số}` lấy từ câu hỏi, không kèm số hiệu văn bản.
  - *Sai như thế nào:*
    - Câu hỏi về "Điều 5 Nghị định 156/2018" có thể nhận ghi chú lịch sử sửa đổi của Điều 5 Luật Lâm nghiệp, hoặc ngược lại, tức là đưa nhầm căn cứ vào ngữ cảnh của mô hình.
    - File 624 đoạn không có ghi chú sửa đổi nào. Nếu Neo4j được nạp từ file này, bước tra ghi chú lịch sử gần như không trả về gì; ghi chú chỉ có khi nạp từ `luatlamnghiep_2026.json`.
  - *Ảnh hưởng tới báo cáo:* Mục 2.3 và Chương 3 mô tả Neo4j bổ sung ghi chú sửa đổi. Nhóm cần xác nhận Neo4j trên server được nạp từ file nào để mô tả đúng.
- **Nhóm comment:** 

#### B14. `top_k` của gói trả phí bị giới hạn còn 5

- **Lỗi:** Luồng đa tác tử đặt `top_k = 8` cho gói `free` và `top_k = 10` cho gói trả phí, nhưng hàm truy hồi chỉ giữ tối đa 5 Điều, nên hai nhóm gói nhận cùng số Điều.
- **Vị trí:** `rag_service.py:202`; `multi_agent_graph.py:246`
- **Giải thích:**
  - *Tại sao sai:* Dòng 202 có điều kiện `if len(top_candidates) >= min(top_k, 5): break`, tức là đặt trần cứng 5, bất kể `top_k` truyền vào là bao nhiêu.
  - *Sai như thế nào:* Khác biệt duy nhất còn lại giữa hai nhóm gói ở bước truy hồi là số ứng viên lấy từ Milvus trước khi xếp hạng lại: `max(12, 3k)`, tức 24 so với 30. Ngữ cảnh đưa cho mô hình thì có cùng số Điều. Nếu báo cáo hoặc trang giới thiệu gói ghi rằng gói trả phí "được truy hồi nhiều tài liệu hơn" thì không đúng với mã.
  - *Đính chính:* Bản trước ghi "gói trả phí yêu cầu 8 hoặc 10". Đúng ra, 8 là của gói `free` và 10 là của gói trả phí.
  - *Ảnh hưởng tới báo cáo:* Chương 3, khi mô tả khác biệt giữa các gói.
- **Nhóm comment:** 

#### B15. Không có ngưỡng độ tương đồng

- **Lỗi:** Không có ngưỡng độ tương đồng, nên câu "không tìm thấy" chỉ xuất hiện khi kho rỗng. Câu hỏi ngoài phạm vi phụ thuộc hoàn toàn vào lời nhắc.
- **Vị trí:** `rag_service.py:14`
- **Giải thích:**
  - *Tại sao sai:*
    - Milvus luôn trả về k vector gần nhất, kể cả khi độ tương đồng rất thấp. `rag_service.py` không đặt ngưỡng cho `cosine_score` hay `combined_score`.
    - Câu trả lời `NO_CONTEXT_ANSWER` ("Hệ thống không tìm thấy điều khoản luật liên quan...") chỉ được trả khi ngữ cảnh rỗng (`rag_service.py:265`, `multi_agent_graph.py:277`), tức là khi Milvus không trả về kết quả nào. Trên thực tế, việc này chỉ xảy ra khi collection rỗng.
  - *Sai như thế nào:*
    - Một câu hỏi ngoài phạm vi, ví dụ "giá vàng hôm nay", vẫn nhận 5 Điều "gần nhất" làm ngữ cảnh. Mô hình từ chối hay cố trả lời dựa trên các Điều không liên quan phụ thuộc hoàn toàn vào lời nhắc (prompt) của tác tử tổng hợp và tác tử kiểm duyệt.
    - Tác tử định tuyến có thể chuyển câu chào hỏi sang nhánh trò chuyện, nhưng câu hỏi trông như câu hỏi pháp lý mà nằm ngoài kho dữ liệu thì vẫn đi vào nhánh truy hồi.
  - *Ảnh hưởng tới báo cáo:*
    - Không được viết rằng bước truy hồi có cơ chế "từ chối khi không tìm thấy căn cứ".
    - Chương 5 nên có ca kiểm thử với câu hỏi ngoài phạm vi.
- **Nhóm comment:** 

#### B16. Đoạn văn bản bị cắt khi nhúng

- **Lỗi:** Khi nạp kho vào Milvus, mỗi đoạn văn bản bị cắt còn 2.000 ký tự đầu của `embedding_text` trước khi nhúng. Mô hình embedding còn tự cắt ở 128 token: đây là `max_seq_length` theo trang mô tả mô hình, đã có dòng `c2-emb-maxseq` trong `evidence/claims.csv`.
- **Vị trí:** `json_to_milvus.py:111`
- **Giải thích:**
  - *Tại sao sai:* Giới hạn có tác dụng thật là 128 token của mô hình. Giới hạn này chặt hơn nhiều so với 2.000 ký tự, và thư viện sentence-transformers cắt phần thừa mà không báo. Phép cắt 2.000 ký tự trong script vì vậy gần như không có tác dụng, còn phần sau 128 token đầu của mỗi đoạn không ảnh hưởng gì tới vector.
  - *Sai như thế nào:*
    - Một Khoản dài chỉ được đại diện bởi phần mở đầu của nó. Câu hỏi nhắm vào chi tiết ở cuối một Khoản dài có thể không khớp được bằng vector, mà chỉ còn trông vào điểm cộng theo số Điều và từ khóa.
    - Hai đoạn có phần mở đầu giống nhau sẽ có vector gần như trùng nhau.
    - Câu hỏi của người dùng cũng bị cắt ở 128 token, nhưng câu hỏi thường ngắn nên ít bị ảnh hưởng.
  - *Đính chính:* Bản trước ghi "câu hỏi bị cắt". Đúng ra, thứ bị cắt là đoạn văn bản khi nạp kho.
  - *Ảnh hưởng tới báo cáo:* Mục 2.2 đã nêu giới hạn 128 token. Chương 4 nên ghi thêm số đoạn vượt giới hạn: [MISSING: số đoạn có `embedding_text` dài hơn 128 token, đếm bằng tokenizer của mô hình].
- **Nhóm comment:** 

## 4. Tài liệu lệch với mã (không dùng tài liệu làm nguồn khi chưa đối chiếu)

- **Mô hình ngôn ngữ:** README, `PROJECT_RULES.md`, `ai-engine/README.md` và `deploy.sh` ghi Gemini; mã dùng Qwen qua API tương thích OpenAI.
- **README, phần mô tả hệ thống:**
  - Ghi cổng 3000 và 80; Docker dùng 3001 và 8080.
  - Ghi 4 dịch vụ Docker; thực tế có 9.
  - Gọi các đường dẫn `/api/users` và `/api/subscriptions`; mã dùng `/api/user` và `/api/subscription`.
  - Gọi Redis là rate limiter, nhưng không có mã giới hạn tốc độ.
  - Mô tả ai-engine là script không có cổng; thực tế là dịch vụ FastAPI cổng 8001.
- **Máy đích triển khai:** `deploy.sh` ghi VPS 4 GB RAM; `ai-engine/models/README.md` ghi Azure `Standard_B4as_v2`; riêng dịch vụ AI đã có giới hạn bộ nhớ 8 GB.
- **`docs/explain_step.md`, `docs/user.md`:** mô tả SQL Server và cấu trúc thư mục cũ.
- **`docs/API_KEY_MODULE.md`:** lược đồ viết theo SQL Server; không nói rằng các endpoint quản lý không được xác thực.
- **`docs/proposal/plan.md`:**
  - Ghi các gói `free`, `pro`, `premium`; mã có `free`, `plus`, `pro`, `max`.
  - R5.3 (đặt lịch) phụ thuộc lỗi B1.
- **Migration 2 so với mã:** migration ghi hạn mức theo tháng, mã đặt lại theo ngày.
- **"1.000 req/s":** chỉ có trong chú thích và tên test. Test thực tế chỉ chạy 15, 5 và 5 yêu cầu đồng thời.
- **`dan_y_do_an.md`:** ghi VNPay; đã sửa thành SePay ngày 2026-12-03.
