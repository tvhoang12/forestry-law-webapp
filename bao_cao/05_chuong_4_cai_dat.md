# CHƯƠNG 4. CÀI ĐẶT HỆ THỐNG {#sec:c4}

Chương này trình bày cách thiết kế ở [Chương 3](#sec:c3) được cài đặt: môi trường và thư viện, cách cài đặt dịch vụ AI, máy chủ backend và ứng dụng web, cách đóng gói và triển khai, và những điểm mã nguồn khác với thiết kế. Nội dung mô tả mã nguồn tại commit `c65bc37` của nhánh `main`, phiên bản được đóng băng bằng thẻ `v1.1.0`. Các khái niệm và công nghệ đã trình bày ở [Chương 2](#sec:c2) không được nhắc lại.

## 4.1. Môi trường cài đặt {#sec:c4-moi-truong}

Máy chủ backend và ứng dụng web chạy trên Node.js 20, còn dịch vụ AI chạy trên Python 3.11. Phiên bản thư viện Node.js được khóa trong hai tệp `package-lock.json`, và lệnh `npm ci` khi dựng image cài đúng các phiên bản đã khóa. Thư viện Python ghi trong `ai-engine/requirements.txt`; phần lớn có phiên bản cố định nhưng các thư viện phụ thuộc thì không được khóa. @tbl:c4-thu-vien liệt kê các thư viện chính.

| Thành phần | Thư viện | Phiên bản | Dùng để |
|---|---|---|---|
| Máy chủ backend | NestJS (`@nestjs/core`) | 11.1.28 | Module, controller, guard, pipe |
| | mysql2 | 3.23.3 | Kết nối MySQL |
| | sepay-pg-node | 1.0.0 | Ký biểu mẫu thanh toán SePay |
| Ứng dụng web | React | 18.3.1 | Giao diện |
| | Vite | 5.4.21 | Dựng bản phát hành |
| | TipTap (`@tiptap/react`) | 3.32.0 | Trình soạn thảo nội dung của quản trị viên |
| Dịch vụ AI | FastAPI | 0.115.6 | Endpoint HTTP |
| | sentence-transformers | 3.4.1 | Nạp và chạy mô hình embedding |
| | pymilvus | 2.5.6 | Truy vấn Milvus |
| | LangGraph | 0.2.74 | Đồ thị tác tử |

: Thư viện chính và phiên bản tại commit c65bc37 {#tbl:c4-thu-vien}



**Image của các dịch vụ dữ liệu.** Etcd và Milvus chạy từ image có số phiên bản cụ thể (v3.5.5 và v2.4.1); image MinIO được ghim theo mã băm. Image của MySQL (`mysql:8.0`), Redis (`redis:7-alpine`), Neo4j (`neo4j:5-community`) và Nginx (`nginx:alpine`) chỉ ghi phiên bản chính, nên phiên bản thực tế phụ thuộc thời điểm kéo image. Môi trường máy chủ giống môi trường phát triển vì cùng chạy các image này bằng Docker Compose.

**Mô hình.** Mô hình embedding đặt là `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` ([mục 2.2](#sec:c2-vector)) và chạy trên CPU trong dịch vụ AI, nên image chỉ cài PyTorch bản CPU. Mô hình ngôn ngữ `Qwen/Qwen3.5-4B` được phục vụ bằng vLLM trên GPU và gọi qua API tương thích OpenAI ([mục 2.4](#sec:c2-llm)); chế độ đường hầm (tunnel) chỉ bật ở môi trường phát triển.

## 4.2. Dịch vụ AI {#sec:c4-ai}

Mã của dịch vụ AI nằm trong thư mục `ai-engine/`, gồm mã phục vụ yêu cầu trong `src/` (`config.py`, `main.py`, `routers/api_v1.py` và các dịch vụ `embedding_service.py`, `rag_service.py`, `hybrid_ranker.py`, `corpus_store.py`, `llm_service.py`, `multi_agent_graph.py`), các script dữ liệu và đánh giá trong `scripts/`, và tệp kho `corpus/rag_corpus.json`.

**Cấu hình.** `config.py` đọc biến môi trường một lần, khi dịch vụ khởi động. Thiếu một biến bắt buộc (tên mô hình embedding, địa chỉ Milvus, tên collection, thông tin kết nối Neo4j) hoặc giá trị ngoài miền cho phép thì dịch vụ không khởi động, thay vì chạy với một cấu hình sai.

**Khởi động.** Dịch vụ nạp mô hình embedding (chờ tối đa 120 giây); kết nối Milvus và Neo4j, kiểm tra lược đồ collection rồi đọc các đoạn văn bản để dựng kho BM25 trong bộ nhớ ([mục 3.11.3](#sec:c3-du-lieu-milvus)); kiểm tra cấu hình mô hình ngôn ngữ rồi dựng đồ thị tác tử. Mô hình embedding không nạp được hoặc cấu hình mô hình ngôn ngữ sai thì dịch vụ dừng. Milvus hay Neo4j chưa sẵn sàng, hoặc máy chủ mô hình không trả lời, thì dịch vụ vẫn chạy và chỉ ghi cảnh báo. Endpoint `/health` trả 200 chỉ khi mô hình embedding, kết nối Milvus, collection và kho BM25 đều sẵn sàng; nếu không nó trả 503 kèm trạng thái từng thành phần. Docker dùng endpoint này để kiểm tra sức khỏe, và máy chủ backend chỉ khởi động sau khi dịch vụ AI khỏe ([mục 4.5](#sec:c4-trien-khai)).

**Mô hình embedding và gọi mô hình ngôn ngữ.** `embedding_service.py` nạp mô hình bằng sentence-transformers trên CPU và chuẩn hóa mỗi vector về độ dài 1. Dịch vụ chạy một tiến trình Uvicorn (`--workers 1`), và mô hình cùng kho BM25 nằm trong bộ nhớ tiến trình này. `llm_service.py` gửi `POST /v1/chat/completions` tới máy chủ mô hình, chờ tối đa 120 giây, kèm tùy chọn `enable_thinking`; phần suy nghĩ trong thẻ `<think>` bị bỏ, số token lấy từ trường `usage`, và mọi lỗi (HTTP, kết nối, quá thời gian, sai định dạng) được gom thành một loại lỗi mà endpoint đổi thành mã 502. Chế độ chạy mô hình trong tiến trình bằng llama-cpp-python không dùng được trong image vì thư viện bị chú thích trong `requirements.txt`.

**Đồ thị tác tử.** `multi_agent_graph.py` dựng đồ thị bằng `StateGraph` của LangGraph một lần khi khởi động, với bảy nút `supervisor_router`, `context_rewriter`, `hybrid_retriever`, `context_analyzer`, `legal_synthesis`, `compliance_auditor` và `chitchat_service`, ứng với bảy vai trò ở [mục 3.4.4](#sec:c3-do-thi-tac-tu). Hàm `route_after_audit` chỉ cho quay lại tác tử tổng hợp khi đủ ba điều kiện: bản nháp không đạt, đang ở vòng đầu, và gói là trả phí; vì vậy mỗi lượt có nhiều nhất hai vòng tổng hợp.

**Script dữ liệu.** `scripts/rag_pipeline.py` là điểm vào của luồng nạp ở [mục 3.11](#sec:c3-kho), với các lệnh `extract`, `build`, `validate`, `milvus`, `neo4j` và hai lệnh gộp `ingest` và `all`. Nó gọi năm script dựng tệp kho và nạp vào Milvus, Neo4j. Mười bốn script còn lại trong `scripts/` không thuộc luồng nạp; ví dụ `crawl_tvpl_documents.py` là script thu thập văn bản.

## 4.3. Máy chủ backend {#sec:c4-backend}

Mã của máy chủ backend nằm trong `backend/src/`, chia ba lớp:

- `core/`: kết nối MySQL, kết nối Redis và gửi thư;
- `common/`: các guard, tiện ích bảo mật, bộ lọc lỗi và tiện ích dùng chung;
- `modules/`: tám module nghiệp vụ được nạp, mỗi module gồm controller, service và các lớp DTO; module đặt lịch tư vấn và module khóa API còn trong mã nhưng không được nạp ([mục 3.1](#sec:c3-tac-nhan)).

**Khởi động.** `main.ts` kiểm tra biến `JWT_EXPIRES_IN` (sai định dạng thì dừng ngay), đặt `trust proxy` bằng 1 để lấy địa chỉ IP từ giá trị cuối của `X-Forwarded-For`, phục vụ thư mục `uploads/` kèm `X-Content-Type-Options: nosniff` và chính sách nội dung chặn script, giới hạn thân yêu cầu 15 MB, gắn tiền tố `/api`, và bật `ValidationPipe`, CORS và Swagger.

**Truy cập MySQL.** Máy chủ backend không dùng ORM. Tệp `core/database/database.provider.ts` là một lớp bọc quanh `mysql2` ([mục 2.6](#sec:c2-web)), gọi theo dạng `request().input(tên, kiểu, giá trị).query(câu SQL)`, đổi mỗi tham số `@tên` thành dấu `?`. Lớp bọc báo lỗi khi câu SQL dùng tham số chưa được truyền giá trị (vì ở MySQL, `@tên` chưa gán là biến phiên NULL nên câu lệnh vẫn chạy nhưng sai nghĩa), khi tham số là số không hữu hạn hoặc ngày không hợp lệ, và khi tham số là object hoặc mảng (R7.2). Hàm `transaction(work)` chạy `work` trên cùng một kết nối, `COMMIT` khi xong và `ROLLBACK` khi lỗi.

**Trừ token (R6.3).** Hàm `recordTokenUsage` của module gói dịch vụ chạy trong một transaction: khóa dòng số dư bằng `SELECT ... FOR UPDATE`, tính số token bị trừ bằng `Math.min(số dư, tổng token)`, cập nhật số dư và số token đã dùng trong ngày, ghi `TokenUsageLogs`, rồi gọi hàm `withinTransaction` do module chatbot truyền vào để lưu câu trả lời. Khóa dòng khiến hai câu trả lời đồng thời của cùng một người được trừ lần lượt, số dư không âm, và nếu việc lưu câu trả lời lỗi thì cả lần trừ token bị hoàn tác, người dùng nhận lỗi `CHAT_PERSIST_FAILED`.

**Gọi dịch vụ AI.** Module chatbot gọi `POST /api/v1/rag/chat` bằng `fetch` và hủy yêu cầu sau `AI_SERVICE_TIMEOUT` mili giây, mặc định 300.000. Loại gói gửi đi là `paid` khi tên gói chứa `plus`, `pro`, `max`, `enterprise`, `unlimited` hoặc `paid`, hoặc khi người hỏi là quản trị viên; các trường hợp còn lại là `free`.

**Phiên và bảo mật.** Các tiện ích trong `common/security/` cài đặt những cơ chế ở [mục 3.6](#sec:c3-xac-thuc): băm mật khẩu PBKDF2, phát hành và kiểm tra JWT có `jti`, đọc danh sách thu hồi, đếm số lần đăng nhập sai và lưu mã xác minh. Bộ đếm và kho mã xác minh nằm trong bộ nhớ của tiến trình backend, nên chỉ đúng khi chạy một bản backend và mất khi khởi động lại.


**Gửi thư.** `core/mail/mail.service.ts` tự cài giao thức SMTP trên socket của Node.js. Cổng mặc định là 465, với kết nối TLS nhưng tắt kiểm tra chứng chỉ của máy chủ thư (`rejectUnauthorized: false`); với cổng khác, mã không dùng `STARTTLS` nên lệnh SMTP, kể cả `AUTH LOGIN`, đi trên kết nối không mã hóa.

**Thanh toán và script cũ.** Thư viện `sepay-pg-node` ký các trường của biểu mẫu thanh toán ([mục 2.8](#sec:c2-sepay)); thông báo IPN đi vào `POST /hooks/sepay-payment` và được xử lý như ở [mục 3.9.2](#sec:c3-thanh-toan). `package.json` của máy chủ backend còn ba script nạp dữ liệu cũ chạy bằng ts-node: `seed:news`, `seed:mysql` và `seed:rag`. Chúng không thuộc luồng nạp của dịch vụ AI và không chạy được trong container vì image không cài ts-node; hệ quả của `seed:rag` nêu ở [mục 4.6](#sec:c4-khac-biet).

## 4.4. Ứng dụng web {#sec:c4-web}

Ứng dụng web là một ứng dụng trang đơn viết bằng React; Vite dựng thành các tệp tĩnh và Nginx phục vụ. Mã trong `frontend/src/` chia theo chức năng (`features/`: tài khoản, đăng nhập, chatbot, văn bản, tin tức, gói dịch vụ), các trang (`pages/`) và các hàm gọi API (`services/`).

**Định tuyến.** `App.jsx` khai báo ba nhóm đường dẫn bằng react-router: trang công khai (trang chủ, tin tức, văn bản, chatbot, bảng giá, kết quả thanh toán, đăng ký, đăng nhập), trang của người dùng (chỉ mở sau khi máy chủ backend xác nhận phiên) và trang quản trị dưới `/admin`. Việc kiểm tra vai trò ở ứng dụng web chỉ quyết định trang nào được hiển thị; quyền thật được kiểm tra bởi guard của máy chủ backend và Nginx ([mục 3.3](#sec:c3-kien-truc)).

**Phiên đăng nhập và gọi API.** JWT nằm trong cookie HttpOnly nên ứng dụng không đọc và không lưu token. Khi tải trang, ứng dụng gọi `POST /api/auth/session` để biết người dùng hiện tại, và mọi yêu cầu sau đó gửi kèm cookie. Mọi yêu cầu đi qua một hàm chung trong `services/api.js`, chờ 30 giây; riêng câu hỏi gửi chatbot chờ 320 giây. Thời gian chờ giảm dần từ trình duyệt (320 giây) qua Nginx (310 giây), máy chủ backend (300 giây) tới dịch vụ AI (120 giây mỗi lần gọi mô hình), để mã 504 của máy chủ backend tới được giao diện thay vì bị tầng ngoài cắt trước. Lỗi trả về giữ mã HTTP, trường `code` và thời gian phải chờ để mỗi trang xử lý riêng từng trường hợp.

**Gửi câu hỏi.** Trên trang chatbot, người dùng chọn một chế độ yêu cầu và ứng dụng gắn vào đầu câu hỏi dòng `[Chế độ yêu cầu: ...]`; khi trang được mở kèm tham số `document`, ứng dụng gắn thêm dòng `[Văn bản liên quan: ...]`. Dịch vụ AI bỏ dòng chế độ trước khi truy hồi và giữ dòng văn bản liên quan.

**Giao diện.** [MISSING: ảnh chụp màn hình các trang chính trên bản triển khai: trang chủ, tra cứu văn bản, hội thoại với chatbot có trích dẫn, bảng giá và trang kết quả thanh toán, trang quản trị duyệt đề xuất]

## 4.5. Đóng gói và triển khai {#sec:c4-trien-khai}

**Image.** Máy chủ backend được dựng hai giai đoạn trên `node:20-slim` (biên dịch TypeScript rồi chỉ cài thư viện chạy). Ứng dụng web được dựng bằng Vite trên `node:20-alpine` rồi chép các tệp tĩnh vào `nginx:alpine` cùng cấu hình hai server. Dịch vụ AI được dựng trên `python:3.11-slim`, cài PyTorch bản CPU trước để pip không kéo thư viện CUDA, và chứa mã, các script và tệp kho. Mỗi image có lệnh kiểm tra sức khỏe riêng. Dịch vụ `rag-ingest` dùng lại image của dịch vụ AI và thuộc profile `ingest`.

**Giới hạn tài nguyên.** @tbl:c4-tai-nguyen ghi giới hạn CPU và bộ nhớ mà tệp Compose đặt cho từng dịch vụ. Đây là mức trần mỗi container được dùng, không phải mức dùng đo được.

| Dịch vụ | CPU | Bộ nhớ (MB) | Tham số riêng |
|---|---|---|---|
| MySQL | 0,75 | 384 | Bộ đệm InnoDB 128 MB; tối đa 50 kết nối |
| Redis | 0,25 | 64 | |
| etcd | 0,25 | 96 | |
| MinIO | 0,50 | 192 | |
| Milvus | 1,00 | 896 | |
| Neo4j | 0,75 | 640 | Heap 128 đến 384 MB; page cache 128 MB |
| Dịch vụ AI | 1,00 | 8.192 | 3 luồng OpenMP và MKL |
| Máy chủ backend | 0,75 | 384 | Heap Node.js tối đa 384 MB |
| Ứng dụng web (Nginx) | 0,25 | 64 | |
| **Tổng chín dịch vụ** | **5,5** | **10.912** | |
| `rag-ingest`, chỉ khi nạp dữ liệu | 1,00 | 3.072 | 3 luồng OpenMP và MKL |

: Giới hạn tài nguyên của các dịch vụ trong tệp Compose {#tbl:c4-tai-nguyen}

Khi chạy thêm `rag-ingest`, tổng giới hạn là 6,5 CPU và 13.984 MB. Mức dùng thật đo bằng `docker stats` được báo cáo ở [mục 5.7](#sec:c5-trien-khai).

**Cấu hình.** Hệ thống đọc hai tệp biến môi trường, đều không nằm trong git (kho chỉ có tệp mẫu `.env.example`): `.env` ở thư mục gốc cấp biến cho tệp Compose (mật khẩu cơ sở dữ liệu, địa chỉ ứng dụng web, CORS, tên mô hình embedding, tên collection, địa chỉ máy chủ mô hình) và `backend/.env` cấp phần còn lại cho máy chủ backend (khóa ký JWT, mã tài khoản quản trị, cấu hình SMTP và SePay). Dịch vụ AI cũng đọc toàn bộ `backend/.env`, nên nhận cả các khóa mà nó không dùng tới.

**Hai cách triển khai.** `deploy.sh` dựng image ngay trên máy chủ, tạo tệp swap nếu swap dưới 4 GB, rồi khởi động các dịch vụ theo bốn tầng: cơ sở dữ liệu, Milvus và Neo4j, dịch vụ AI, cuối cùng là máy chủ backend và ứng dụng web. `build-images.sh` dựng image trên một máy khác, gắn thẻ bằng mã commit, nén kèm tệp `SHA256SUMS`; trên máy chủ, người triển khai kiểm tra mã băm, `docker load` rồi `docker compose up -d --no-build`.

**Thứ tự cài đặt lần đầu.** Lần cài đầu gồm sáu bước: tạo hai tệp `.env`; dựng hoặc nạp image; khởi động MySQL, Redis, etcd, MinIO, Milvus và Neo4j (MySQL tự chạy `init.sql` và sáu migration khi volume còn trống); chạy `rag-ingest ingest` để nạp kho vào Milvus và Neo4j; khởi động dịch vụ AI, máy chủ backend và ứng dụng web; chạy `create-admin.sh` để tạo tài khoản quản trị. Bước nạp phải chạy trước vì dịch vụ AI chỉ khỏe khi collection đã được nạp, còn máy chủ backend chỉ khởi động sau khi dịch vụ AI khỏe; `deploy.sh` không chạy bước này nên ở lần cài đầu phải chạy lại `docker compose up -d` sau khi nạp xong.

**HTTPS.** Image của máy chủ backend đặt `NODE_ENV=production` nên cookie phiên có cờ `Secure`. Nginx trong kho mã chỉ nghe HTTP; ở bản triển khai, HTTPS do lớp đặt trước cổng 8080 cung cấp, qua tên miền https://forestrylaw.app/ sau Cloudflare.

**Triển khai thực tế.** Môi trường triển khai dùng một máy chủ AWS chạy toàn bộ hệ thống: GPU NVIDIA L4, RAM 8 GB, ổ đĩa 100 GB, hệ điều hành Ubuntu 22.04. Môi trường phát triển dùng hai máy ảo (máy chủ backend và ứng dụng web trên một máy công khai, dịch vụ AI và mô hình trên máy có GPU) để giảm chi phí. [MISSING: đầu ra `docker compose ps` và `docker stats` trên bản `v1.1.0`, thời gian từ lúc khởi động tới khi mọi dịch vụ khỏe]

## 4.6. Những điểm khác so với thiết kế {#sec:c4-khac-biet}

Đối chiếu mã tại `c65bc37` với thiết kế ở Chương 3 cho thấy bảy điểm khác, liệt kê trong @tbl:c4-khac-biet. Ba điểm đầu đã được nêu ở Chương 3. Nhóm quyết định sửa mã các điểm này trước khi gắn thẻ.

| STT | Điểm khác | Hệ quả | Yêu cầu |
|---|---|---|---|
| 1 | Ở gói `free`, câu hỏi không có đoạn nào đạt ngưỡng bằng chứng đi qua đồ thị mà không gọi mô hình, nên số token bằng 0 ([mục 3.7.3](#sec:c3-loi-hoi-dap)) | Máy chủ backend trả 502 thay vì câu "không tìm thấy" | R3.2 |
| 2 | Gói trả phí gọi mô hình tối đa 5 lần, mỗi lần chờ tối đa 120 giây ([mục 3.4.4](#sec:c3-do-thi-tac-tu)) | Một lượt hỏi có thể vượt thời gian chờ 300 giây của máy chủ backend; người dùng nhận 504 | R8.2 |
| 3 | Đường kích hoạt gói qua thanh toán không kiểm tra thứ bậc gói và không bảo lưu gói cũ ([mục 3.9.1](#sec:c3-han-muc)) | Gọi thẳng API vẫn tạo được đơn cho gói thấp hơn gói hiện tại | R6.2 |
| 4 | `UserAuthGuard`, `ChatbotAuthGuard` và `OptionalUserAuthGuard` lấy người dùng từ JWT, không đọc bảng `Users`. Dòng `UserSubscriptions` của tài khoản đã xóa vẫn còn ([mục 3.3.1](#sec:c3-du-lieu-mysql)) | Sau khi quản trị viên xóa một tài khoản, JWT của tài khoản đó vẫn qua được các guard này cho tới khi hết hạn, mặc định sau 1 ngày. Ví dụ, với chatbot, câu hỏi vẫn được lưu và dịch vụ AI vẫn được gọi, rồi lượt hỏi lỗi ở bước trừ token, vì bảng `TokenUsageLogs` có khóa ngoại tới `Users` | R5.5 |
| 5 | Script `seed:rag` của máy chủ backend xóa collection Milvus có tên bằng biến `MILVUS_COLLECTION` rồi tạo lại theo lược đồ cũ, và xóa toàn bộ đồ thị Neo4j | Chạy script này với cấu hình hiện tại làm mất kho đang dùng. Dịch vụ AI báo chưa sẵn sàng cho tới khi nạp lại bằng `rag-ingest` | R1.1, R1.2 |
| 6 | Dịch vụ thư không kiểm tra chứng chỉ TLS của máy chủ thư; ở cổng khác 465 thì không mã hóa ([mục 4.3](#sec:c4-backend)) | Trên đường truyền tới máy chủ thư, mã xác minh và mật khẩu SMTP có thể bị đọc | R5.1 |
| 7 | Mã không dùng còn trong kho: module đặt lịch tư vấn, module khóa API cùng `ApiKeyGuard` và middleware của nó, lớp lỗi và bộ lọc lỗi dành cho Gemini, bộ lọc `HttpExceptionFilter`, 13 bảng MySQL ([mục 3.3.1](#sec:c3-du-lieu-mysql)) và 14 script dữ liệu ([mục 4.2](#sec:c4-ai)) | Không đổi hành vi của hệ thống; người đọc mã khó phân biệt phần đang dùng | — |

: Các điểm mã nguồn khác với thiết kế và yêu cầu {#tbl:c4-khac-biet}

[MISSING: cập nhật bảng và Chương 3 theo commit sửa mã của từng điểm]

## 4.7. Khó khăn khi cài đặt {#sec:c4-kho-khan}

Kho mã còn dấu vết của ba thay đổi lớn trong quá trình cài đặt:

- phần RAG chuyển từ mã Node.js trong máy chủ backend sang dịch vụ Python riêng; script `seed:rag` là phần còn lại của cách làm cũ;
- mô hình ngôn ngữ chuyển từ Gemini sang Qwen chạy trên máy chủ của nhóm, nên kho mã còn lớp lỗi và script dành cho Gemini;
- kho dữ liệu pháp luật được gom thành một tệp duy nhất theo lược đồ `rag_corpus_v3` ([mục 3.11](#sec:c3-kho)).

Từ commit `ef20a44` đến `c65bc37`, mã được sửa 16 lỗi phát hiện qua một lần rà soát (B1 đến B16), đồng thời có thêm cơ chế thu hồi phiên khi đăng xuất và kho dữ liệu `rag_corpus_v3`.

## 4.8. Tiểu kết chương 4 {#sec:c4-tieu-ket}

Chương này trình bày cách cài đặt ba dịch vụ ứng dụng của hệ thống tại commit `c65bc37`, và cách đóng gói, triển khai chúng.

- **Dịch vụ AI** dựng kho BM25 và đồ thị tác tử khi khởi động. Dịch vụ chỉ báo sẵn sàng khi mô hình embedding, collection Milvus và kho BM25 đều đã nạp.
- **Máy chủ backend** truy cập MySQL qua một lớp bọc có tham số đặt tên và transaction. Token được trừ có khóa dòng, trong cùng transaction lưu câu trả lời.
- **Ứng dụng web** giữ phiên bằng cookie HttpOnly. Thời gian chờ được đặt giảm dần từ trình duyệt vào trong, để lỗi hết thời gian chờ của máy chủ backend về tới giao diện.
- **Triển khai.** Hệ thống được đóng gói thành ba image và chạy bằng Docker Compose. Lần cài đầu phải nạp dữ liệu trước khi khởi động máy chủ backend.

Bảy điểm mã khác với thiết kế được liệt kê ở @tbl:c4-khac-biet. Chương 5 kiểm thử hệ thống theo các yêu cầu đã lập ở Chương 3.
