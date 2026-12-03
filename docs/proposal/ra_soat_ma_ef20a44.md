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

### Mức N: nghiêm trọng

#### B1. Module đặt lịch tư vấn không được mount

- **Lỗi:** Module đặt lịch tư vấn không được import, nên `/api/appointments` không tồn tại, trong khi trang `/appointments` vẫn gọi tới.
- **Vị trí:** `backend/src/app.module.ts:20-32`; `frontend/src/features/appointments/api/appointmentsApi.js:11`
- **Nhóm comment:** 

#### B2. Endpoint quản lý khóa API không có guard

- **Lỗi:** Các endpoint quản lý khóa API không có guard: ai cũng tạo được khóa cho `developerId` bất kỳ. `developerId` dạng số được hiểu là user id, và user 1 được coi là admin.
- **Vị trí:** `api-key.controller.ts:16-79`; `user-auth.guard.ts:33-36`; `optional-user-auth.guard.ts:25`
- **Nhóm comment:** 

#### B3. Nâng gói trả phí không cần thanh toán

- **Lỗi:** `POST /subscription/upgrade` với `paymentMethod: 'direct_activation'` nâng gói mà không thanh toán. Ngoài ra `POST /payment/simulate` mở cho mọi người dùng đăng nhập.
- **Vị trí:** `subscription.service.ts:727-876` (dòng 826); `payment.controller.ts:69-82`
- **Nhóm comment:** 

#### B4. Lớp dịch SQL Server sang MySQL sinh câu lệnh sai

- **Lỗi:** Lớp dịch biến `DELETE FROM Users OUTPUT ... WHERE id=@id` thành `DELETE FROM Users`. `UPDATE ... OUTPUT` nhiều dòng thì gây lỗi cú pháp. Response của `INSERT ... OUTPUT` có trả cả băm mật khẩu.
- **Vị trí:** `core/database/database.provider.ts:63-115`; `user.service.ts:846-874`
- **Nhóm comment:** 

#### B5. Secret webhook viết cứng trong mã

- **Lỗi:** Secret webhook dự phòng trong mã trùng với giá trị trong `backend/.env.example`. Có giá trị merchant và ngân hàng viết cứng.
- **Vị trí:** `payment.service.ts:25-27,102`
- **Nhóm comment:** 

### Mức T: trung bình

#### B6. Cài mới bằng Docker thiếu cột của migration

- **Lỗi:** Cài mới bằng Docker chỉ chạy `init.sql`, nên thiếu cột của migration 2 (`tokenBalance`, `status`...).
- **Vị trí:** `docker-compose.yml:29`; `database/migrations/`
- **Nhóm comment:** 

#### B7. OAuth dùng `state` cố định

- **Lỗi:** OAuth dùng `state` cố định và không kiểm tra, có nguy cơ CSRF. JWT được trả qua query string.
- **Vị trí:** `oauth.service.ts:34,117,241-245`
- **Nhóm comment:** 

#### B8. Băm mật khẩu và mã xác minh yếu

- **Lỗi:** PBKDF2 chỉ 1.000 vòng, so sánh băm bằng `===`. Mã xác minh sinh bằng `Math.random`, không giới hạn số lần thử.
- **Vị trí:** `user.service.ts:28-45`
- **Nhóm comment:** 

#### B9. Trừ token sau khi AI đã trả lời

- **Lỗi:** Khi trừ token thất bại, người dùng nhận 429 sau khi AI đã trả lời, và câu trả lời bị bỏ.
- **Vị trí:** `subscription.service.ts:1202-1213`
- **Nhóm comment:** 

#### B10. Webhook không đối chiếu số tiền

- **Lỗi:** Webhook không đối chiếu số tiền đã trả với đơn. Hai lệnh UPDATE không nằm trong một transaction.
- **Vị trí:** `subscription.service.ts:968-1026`
- **Nhóm comment:** 

#### B11. `npm test` chạy trên bản build cũ

- **Lỗi:** `npm test` chạy trên bản build cũ trong `backend/dist`, phải `npm run build` trước. Ca 3.2 chỉ kiểm tra `COUNT >= 0`, nên không bao giờ thất bại.
- **Vị trí:** `backend/package.json`; `security-concurrency.spec.js`
- **Nhóm comment:** 

#### B12. Docker gắn file dữ liệu không tồn tại

- **Lỗi:** `docker-compose.yml` gắn `ai-engine/data/processed/all_documents_5w1h.json` vào backend, nhưng file này không có trong cây thư mục.
- **Vị trí:** `docker-compose.yml:295`
- **Nhóm comment:** 

### Mức N/A: chỉ ảnh hưởng nội dung báo cáo

#### B13. Định danh Điều trong Neo4j trùng giữa các văn bản

- **Lỗi:** Định danh `Dieu` trong Neo4j trùng giữa các văn bản. File kho 624 đoạn không có ghi chú sửa đổi.
- **Vị trí:** Script nạp Neo4j; `data_RAG_new.zip`
- **Nhóm comment:** 

#### B14. `top_k` của gói trả phí bị giới hạn còn 5

- **Lỗi:** Gói trả phí yêu cầu `top_k` 8 hoặc 10, nhưng truy hồi giới hạn còn 5, nên hai gói nhận cùng số đoạn.
- **Vị trí:** `rag_service.py:202`; `multi_agent_graph.py:246`
- **Nhóm comment:** 

#### B15. Không có ngưỡng độ tương đồng

- **Lỗi:** Không có ngưỡng độ tương đồng, nên câu "không tìm thấy" chỉ xuất hiện khi kho rỗng. Câu hỏi ngoài phạm vi phụ thuộc hoàn toàn vào lời nhắc.
- **Vị trí:** `rag_service.py:14`
- **Nhóm comment:** 

#### B16. Câu hỏi bị cắt khi nhúng

- **Lỗi:** Câu hỏi chỉ được nhúng 2000 ký tự đầu của `embedding_text`. Giới hạn token đầu vào của mô hình embedding: [MISSING: xác nhận từ model card].
- **Vị trí:** `json_to_milvus.py:111`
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
