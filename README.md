# Forestry Law Web App

Ứng dụng tra cứu và hỏi đáp pháp luật lâm nghiệp Việt Nam. Chatbot trả lời bằng RAG: truy hồi điều luật
từ Milvus (vector) kết hợp BM25 và đồ thị Neo4j, rồi mô hình ngôn ngữ **Qwen** tổng hợp câu trả lời.
Qwen chạy trên máy chủ riêng của nhóm và được gọi qua API tương thích OpenAI (`LLM_PROVIDER=tunnel`,
`TUNNEL_API_URL`); mã đang chạy không dùng Gemini hay dịch vụ LLM nào khác và không có đường trả lời dự phòng.

Kho mã là **monorepo** gồm 3 phần:

| Thư mục | Công nghệ | Cổng |
|---|---|---|
| `backend/` | NestJS 11 (Express), MySQL 8 qua `mysql2`, Redis | `3001` trong Docker; chạy trực tiếp thì theo `PORT` trong `backend/.env` (file mẫu: `3001`; không đặt biến thì `3000`) |
| `frontend/` | React 18 + Vite 5; nginx khi chạy Docker | `5173` (Vite dev); Docker: nginx `80` → máy chủ `80` (trang công khai), nginx `8081` → `127.0.0.1:8081` (trang quản trị) |
| `ai-engine/` | Python 3.11, FastAPI, sentence-transformers, pymilvus, neo4j, LangGraph | `8001` |

---

## Cấu trúc dự án

```
forrestry_law_webapp/
├── backend/                    # NestJS API
│   ├── src/
│   │   ├── main.ts             # tiền tố /api (trừ /, /health, /hooks/*), Swagger /api-docs
│   │   ├── app.module.ts       # danh sách module được nạp
│   │   ├── core/               # database (MySQL), redis, mail (SMTP)
│   │   ├── common/             # guards, security (cookie phiên, giới hạn đăng nhập sai, mã OTP, băm mật khẩu), filters, utils
│   │   └── modules/            # user, auth, user-info, news, documents, chatbot, subscription, payment (api-key: chưa phát hành, không nạp)
│   │                           # (appointments có mã nhưng không được nạp)
│   ├── test/                   # kiểm thử tích hợp trên MySQL thật (npm test)
│   ├── Dockerfile
│   └── .env.example
│
├── frontend/                   # React + Vite
│   ├── src/                    # pages/, features/, components/, services/ (api.js, appApi.js, session.js)
│   ├── nginx.conf              # 2 server: 80 công khai, 8081 quản trị
│   ├── nginx-common.conf       # phần dùng chung: proxy /api, /uploads, /health, SPA
│   ├── Dockerfile
│   └── .env.example
│
├── ai-engine/                  # Dịch vụ AI (FastAPI, cổng 8001)
│   ├── src/                    # main.py, config.py, routers/api_v1.py, services/
│   ├── scripts/rag_pipeline.py # chu trình dữ liệu RAG: build → validate → milvus → neo4j
│   ├── corpus/rag_corpus.json  # kho RAG một file (toàn văn 29 văn bản), đóng vào image
│   ├── data_RAG_new.zip        # dữ liệu nguồn để dựng lại kho trên máy phát triển (không vào image)
│   ├── models/                 # file GGUF khi LLM_PROVIDER=local
│   ├── tests/unit/             # kiểm thử ngoại tuyến
│   ├── requirements.txt
│   └── README.md               # mô tả chi tiết pipeline RAG và biến môi trường
│
├── database/
│   ├── init.sql                # lược đồ MySQL 8
│   ├── migrations/             # 6 migration, chạy sau init.sql (xem mục Cơ sở dữ liệu)
│   ├── database.sql            # lược đồ SQL Server cũ, không dùng
│   └── database_mysql.sql      # bản MySQL cũ (tự tạo database ForestryLawDB), Docker không dùng
│
├── tools/api-test/             # bộ kiểm thử qua HTTP API (xem tools/api-test/README.md)
├── docs/                       # tài liệu bổ sung
├── docker-compose.yml          # 9 dịch vụ + rag-ingest (profile "ingest")
├── deploy.sh                   # build tuần tự và khởi động theo tầng trên máy chủ
├── build-images.sh             # build image và lưu ra docker-images/<TAG>/
├── create-admin.sh             # tạo hoặc đặt lại tài khoản quản trị
├── .env.example                # biến cho Docker Compose (đặt ở thư mục gốc)
└── README.md
```

Các file `package.json`, `package-lock.json`, `tsconfig.json`, `nest-cli.json`, `database.sql`, thư mục
`dist/` và `scratch/` ở thư mục gốc là phần còn lại của bản cũ (backend đặt ở gốc, dùng SQL Server).
`docker-compose.yml`, `deploy.sh`, `build-images.sh` và các Dockerfile không dùng chúng.

---

## Yêu cầu

- **Docker** và **Docker Compose v2** (`docker compose`), cho cách chạy khuyến nghị.
- Chạy từng phần trực tiếp trên máy: **Node.js 20** (bản dùng trong Dockerfile), **Python 3.11**, MySQL 8.
- Một máy chủ phục vụ mô hình Qwen qua API tương thích OpenAI (vLLM, llama.cpp server, Ollama...), địa chỉ
  đặt ở `TUNNEL_API_URL`.

---

## Chạy bằng Docker Compose (khuyến nghị)

### Lần cài đầu

```bash
# 1. Biến môi trường (điền giá trị thật, không commit các file .env)
cp .env.example .env                  # biến của docker-compose.yml: mật khẩu DB/Redis/Neo4j, FRONTEND_URL, TUNNEL_API_URL...
cp backend/.env.example backend/.env  # JWT_SECRET, ADMIN_USER_ID, SMTP_*, SEPAY_*, RAG_*...

# 2. Build image (hoặc nạp image dựng sẵn bằng build-images.sh, xem bên dưới)
docker compose build

# 3. Hạ tầng
docker compose up -d mysql redis etcd minio milvus neo4j

# 4. Nạp dữ liệu RAG vào Milvus và Neo4j (bắt buộc trước khi ai-service báo healthy)
docker compose --profile ingest run --rm rag-ingest ingest

# 5. ai-service, backend, frontend
docker compose up -d

# 6. Tạo tài khoản quản trị (id = ADMIN_USER_ID trong backend/.env)
./create-admin.sh
```

`ai-service` chỉ trả HTTP 200 ở `/health` khi mô hình embedding đã nạp, collection Milvus đúng lược đồ đã
nạp và kho BM25 trong bộ nhớ đã dựng. `backend` chờ `ai-service` healthy mới khởi động, nên phải chạy bước 4
trước bước 5. Nạp lại dữ liệu: `docker compose --profile ingest run --rm rag-ingest ingest --recreate` rồi
`docker compose restart ai-service`. Chi tiết từng bước nằm ở [ai-engine/README.md](ai-engine/README.md).

Biến môi trường khi chạy bằng Docker:

- `docker-compose.yml` đọc `.env` ở thư mục gốc. Thiếu một trong các biến `DB_PASSWORD`, `DB_NAME`,
  `REDIS_PASSWORD`, `NEO4J_USER`, `NEO4J_PASSWORD`, `EMBEDDING_MODEL_NAME`, `MILVUS_COLLECTION`,
  `CORS_ORIGINS`, `FRONTEND_URL` thì Compose dừng với lỗi.
- `TUNNEL_API_URL` (địa chỉ máy chủ Qwen) cũng phải đặt trong `.env` gốc: khối `environment` của
  `ai-service` ghi đè giá trị trong `backend/.env`, và để trống nếu `.env` gốc không có.
- `backend` và `ai-service` đọc phần còn lại từ `backend/.env`. Mật khẩu `DB_PASSWORD`, `REDIS_PASSWORD`,
  `NEO4J_PASSWORD` trong `backend/.env` phải trùng `.env` gốc, vì MySQL, Redis, Neo4j lấy mật khẩu từ `.env`
  gốc còn backend lấy từ `backend/.env`.

### Truy cập

| Địa chỉ | Nội dung |
|---|---|
| `http://<máy chủ>` (cổng 80) | Trang công khai. nginx trả 404 cho `/admin...`, `/api-docs...` và các API chỉ dành cho quản trị. |
| `http://localhost:8081/admin` | Trang quản trị, chỉ nghe trên `127.0.0.1:8081` của máy chủ. Mở SSH tunnel trước: `ssh -L 8081:127.0.0.1:8081 <máy chủ>`. |
| `http://localhost:8081/api-docs` | Swagger, qua cùng SSH tunnel. Backend chỉ bật Swagger khi `NODE_ENV` khác `production` hoặc `SWAGGER_ENABLED=true`. |

Các cổng còn lại (MySQL, Redis, Milvus, Neo4j, ai-service 8001, backend) chỉ nghe trên `127.0.0.1` của máy
chủ. Từ máy khác thì dùng SSH tunnel, ví dụ `ssh -L 7474:127.0.0.1:7474 <máy chủ>` cho Neo4j Browser.
SePay gọi IPN qua trang công khai: nginx chuyển `/hooks/*` sang backend.

Với `NODE_ENV=production`, cookie phiên `fl_jwt` có cờ `Secure`, nên trình duyệt chỉ lưu nó khi trang công
khai chạy qua HTTPS (hoặc `localhost`). nginx trong repo chỉ nghe HTTP; lớp HTTPS đặt trước cổng 80 là
[cần nhóm xác nhận: tên miền và nơi kết thúc TLS (reverse proxy, Cloudflare...) của máy chủ thật].

### Dịch vụ, cổng và giới hạn tài nguyên

Số liệu lấy từ `docker-compose.yml`.

| Dịch vụ | Image | Cổng trên máy chủ | `mem_limit` | `cpus` |
|---|---|---|---|---|
| `mysql` | `mysql:8.0` | `127.0.0.1:${DB_PORT:-3306}` → 3306 | 384 MB | 0,75 |
| `redis` | `redis:7-alpine` | `127.0.0.1:${REDIS_PORT:-6379}` → 6379 | 64 MB | 0,25 |
| `etcd` | `quay.io/coreos/etcd:v3.5.5` | không mở | 96 MB | 0,25 |
| `minio` | `elestio/minio` (ghim theo digest) | không mở | 192 MB | 0,50 |
| `milvus` | `milvusdb/milvus:v2.4.1` | `127.0.0.1:19530`, `127.0.0.1:9091` | 896 MB | 1,00 |
| `neo4j` | `neo4j:5-community` | `127.0.0.1:7474`, `127.0.0.1:7687` | 640 MB | 0,75 |
| `ai-service` | build `./ai-engine` | `127.0.0.1:8001` | 8.192 MB | 1,00 |
| `backend` | build `./backend` | `127.0.0.1:${PORT:-3001}` → 3001 | 384 MB | 0,75 |
| `frontend` | build `./frontend` (nginx) | `80` → 80, `127.0.0.1:8081` → 8081 | 64 MB | 0,25 |
| `rag-ingest` (profile `ingest`, chạy tay) | image của `ai-service` | không mở | 3.072 MB | 1,00 |

- Tổng giới hạn của 9 dịch vụ chạy thường trực: **10.912 MB (khoảng 10,7 GiB) RAM và 5,5 CPU**. Khi chạy
  thêm `rag-ingest`: 13.984 MB (khoảng 13,7 GiB) và 6,5 CPU. Đây là mức trần mỗi container được dùng,
  không phải mức dùng đo được.
- Cổng máy chủ của MySQL, Redis và backend lấy từ `DB_PORT`, `REDIS_PORT`, `PORT` trong `.env` gốc (file mẫu
  đặt 3307, 6380 và 3001). Bên trong mạng Docker các dịch vụ luôn dùng cổng mặc định (3306, 6379, 3001).
- Máy chủ triển khai thật: [cần nhóm xác nhận: nhà cung cấp, RAM, CPU, ổ đĩa của máy chủ đang chạy hệ
  thống]. Các tài liệu cũ ghi hai cấu hình khác nhau: VPS 4 GB RAM (`deploy.sh` cũ, nhỏ hơn nhiều so với tổng
  giới hạn ở trên) và Azure `Standard_B4as_v2` (`ai-engine/models/README.md` cũ). `deploy.sh` tạo swap
  8 GB khi swap hiện có dưới 4 GB.

### Triển khai trên máy chủ

- `./deploy.sh`: kiểm tra Docker và các file `.env`, tạo swap nếu thiếu, build tuần tự 3 image rồi khởi
  động theo tầng (MySQL, Redis, etcd, MinIO → Milvus, Neo4j → ai-service → backend, frontend). Script
  không chạy `rag-ingest`: lần cài đầu phải nạp dữ liệu RAG như bước 4 ở trên, nếu không backend không
  khởi động được vì `ai-service` không healthy.
- Build image trên máy khác rồi đưa lên server (không build trên server):

  ```bash
  # Trên máy build (cần .env và backend/.env). TAG mặc định là mã commit hiện tại.
  ./build-images.sh            # -> docker-images/<TAG>/forestry-law-{frontend,backend,ai-service}.tar.gz

  # Trên server
  cd docker-images/<TAG> && sha256sum -c SHA256SUMS
  for f in *.tar.gz; do docker load -i "$f"; done
  cd ../.. && IMAGE_TAG=<TAG> docker compose up -d --no-build
  ```

  Thư mục `docker-images/` nằm trong `.gitignore`. Image chỉ chứa mã chương trình; lược đồ MySQL vẫn được
  tạo từ `database/` như mục Cơ sở dữ liệu.

### Lệnh Docker hay dùng

```bash
docker compose ps                   # trạng thái
docker compose logs -f backend      # xem log một dịch vụ
docker compose restart backend      # khởi động lại một dịch vụ
docker compose up -d --build backend
docker compose down                 # dừng tất cả
docker compose down -v              # dừng và XÓA DỮ LIỆU (volume)
```

---

## Chạy từng phần trực tiếp (phát triển)

Có thể chạy hạ tầng bằng Docker (`docker compose up -d mysql redis etcd minio milvus neo4j`) và chạy
backend, frontend, ai-engine trực tiếp trên máy. `backend/.env.example` đã trỏ tới các cổng máy chủ của
file `.env.example` gốc (MySQL 3307, Redis 6380, Milvus 19530, Neo4j 7687, ai-service 8001).

### Backend (NestJS)

```bash
cd backend
npm install
cp .env.example .env        # DB_*, JWT_SECRET, ADMIN_USER_ID, SMTP_*, SEPAY_*, AI_SERVICE_URL...
npm run dev                 # ts-node src/main.ts, nghe ở PORT trong .env (mẫu: 3001)
```

| Script | Mô tả |
|---|---|
| `npm run dev` | Chạy bằng ts-node |
| `npm run build` | Biên dịch TypeScript ra `dist/` |
| `npm run start:prod` | Chạy bản đã build (`node dist/main.js`) |
| `npm test` | Kiểm thử tích hợp (xem mục Kiểm thử) |

### Frontend (React + Vite)

```bash
cd frontend
npm install
cp .env.example .env
npm run dev                 # http://localhost:5173
```

Vite proxy chuyển `/api`, `/health` sang `VITE_BACKEND_URL` (mặc định `http://localhost:3001`). File mẫu
`backend/.env.example` đặt `PORT=3001` cho khớp; đổi cổng backend thì đổi `VITE_BACKEND_URL` theo. Trình duyệt chỉ nói chuyện với origin của Vite nên cookie phiên `fl_jwt` vẫn là cookie cùng
origin.

| Script | Mô tả |
|---|---|
| `npm run dev` | Vite dev server |
| `npm run build` | Build production ra `dist/` |
| `npm run preview` | Xem thử bản build |

### AI Engine (FastAPI)

```bash
cd ai-engine
python -m venv .venv
.venv\Scripts\activate              # Windows
source .venv/bin/activate           # macOS/Linux
pip install -r requirements.txt
cp .env.example .env                # MILVUS_*, NEO4J_*, EMBEDDING_MODEL_NAME, TUNNEL_API_URL, CORS_ORIGINS...

python -X utf8 scripts/rag_pipeline.py ingest       # nạp corpus/rag_corpus.json (cần Milvus và Neo4j đang chạy)
uvicorn src.main:app --host 127.0.0.1 --port 8001   # dịch vụ AI
```

Endpoint của dịch vụ AI (`ai-engine/src/main.py`, `ai-engine/src/routers/api_v1.py`):

| Endpoint | Mô tả |
|---|---|
| `GET /health` | 200 khi embedding, collection Milvus và kho BM25 sẵn sàng; 503 khi chưa |
| `POST /api/v1/embeddings` | Vector embedding cho một hoặc nhiều đoạn văn bản |
| `POST /api/v1/rag/search` | Truy hồi lai (Milvus + BM25 + Neo4j), trả ngữ cảnh |
| `POST /api/v1/rag/ask` | Một câu hỏi: truy hồi rồi gọi LLM một lần |
| `POST /api/v1/rag/chat` | Hội thoại qua đồ thị tác tử LangGraph; backend chỉ gọi endpoint này |

FastAPI sinh tài liệu tại `http://127.0.0.1:8001/docs`. Biến môi trường, chu trình dữ liệu và cách đánh giá
truy hồi: [ai-engine/README.md](ai-engine/README.md).

---

## Cấu hình

### Biến bí mật

Không lưu mật khẩu, JWT secret hay API key trong mã nguồn hoặc `credential.json`. Sao chép `.env.example`
thành `.env` ở thư mục gốc và `backend/.env.example` thành `backend/.env`, rồi điền giá trị thật. Các file
`.env` nằm trong `.gitignore`.

### Mô hình ngôn ngữ

- `LLM_PROVIDER=tunnel` (mặc định): ai-service gọi máy chủ Qwen của nhóm tại `TUNNEL_API_URL` theo API tương
  thích OpenAI; tên mô hình ở `TUNNEL_MODEL_NAME` (mặc định `Qwen/Qwen3.5-4B`). Thiếu `TUNNEL_API_URL` thì
  ai-service dừng ngay khi khởi động.
- `LLM_PROVIDER=local`: nạp file GGUF trong tiến trình (thư mục `ai-engine/models/`, cần cài thêm
  `llama-cpp-python`, đang để chú thích trong `requirements.txt`).
- Chỉ dùng đúng một nguồn, không có fallback. LLM lỗi thì `/api/v1/rag/chat` trả 502; Milvus hoặc Neo4j lỗi
  thì 503; backend chuyển thành 502, 503 hoặc 504 cho frontend và không trừ token.

### Cơ sở dữ liệu

MySQL 8 (driver `mysql2`). Lược đồ gồm `database/init.sql` và các migration, chạy đúng thứ tự sau
(`docker-compose.yml` gắn chúng vào `/docker-entrypoint-initdb.d/` theo thứ tự này):

1. `database/init.sql`
2. `database/migrations/2026_add_oauth_columns.sql`
3. `database/migrations/2026_add_user_data_tables.sql`
4. `database/migrations/2026_add_subscription_tokens_and_proposals.sql`
5. `database/migrations/2026_add_api_key_developers.sql`
6. `database/migrations/2026_add_sepay_transaction_id.sql`
7. `database/migrations/2026_add_revoked_sessions.sql`

Các file không tự chọn database theo tên: chúng chạy trên database đang chọn (`DB_NAME`). Mọi file chạy lại
nhiều lần đều không lỗi.

```bash
# Docker Compose, volume MySQL còn trống: MySQL tự chạy cả 7 file khi khởi động lần đầu
docker compose up -d mysql

# Docker Compose, volume đã có dữ liệu: các file trên KHÔNG tự chạy lại; chạy tay các migration còn thiếu,
# theo đúng thứ tự trên, ví dụ ba migration mới nhất:
docker compose exec -T mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' < database/migrations/2026_add_api_key_developers.sql
docker compose exec -T mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' < database/migrations/2026_add_sepay_transaction_id.sql
docker compose exec -T mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"' < database/migrations/2026_add_revoked_sessions.sql

# MySQL cài trên máy
mysql -u root -p <DB_NAME> < database/init.sql
mysql -u root -p <DB_NAME> < database/migrations/2026_add_oauth_columns.sql
# ... tiếp tục theo thứ tự ở trên
```

`2026_add_sepay_transaction_id.sql` phải chạy sau `2026_add_subscription_tokens_and_proposals.sql` (file
đó tạo bảng `SubscriptionOrders`). Backend cũng tự thêm cột `sepayTransactionId` và chỉ mục của nó nếu
thiếu, khi khởi tạo các bảng gói cước.

`2026_add_revoked_sessions.sql` tạo bảng `RevokedSessions` (JWT đã đăng xuất). Backend không tự tạo bảng
này: thiếu bảng thì mọi request đã đăng nhập trả 500, nên phải chạy migration trước khi chạy bản backend mới.

---

## API của backend

Mọi route có tiền tố `/api`, trừ `GET /`, `GET /health` và `/hooks/*`. Danh sách đầy đủ: Swagger
(`/api-docs`, xem mục Truy cập).

Cột Xác thực: **JWT** = JWT của người dùng (cookie `fl_jwt` hoặc `Authorization: Bearer <jwt>`,
`JwtAuthGuard`); **JWT/khóa API** = JWT (`ChatbotAuthGuard`; ở `v1.1.1` khóa API chưa phát hành nên guard chỉ nhận JWT); **JWT (UserAuthGuard)** = JWT; **quản trị** =
`AdminAuthGuard`.

| Tiền tố | Nội dung | Xác thực |
|---|---|---|
| `/`, `/health` | Kiểm tra sống; sức khỏe MySQL và Redis | Công khai |
| `/api/user` | Đăng ký bằng mã OTP (`register/send-code`, `register/verify`), quên mật khẩu, `resend-code`, `login`, `logout`; CRUD người dùng (`GET`/`POST /api/user`, `GET`/`PUT`/`DELETE /api/user/:id`) | Đăng ký, đăng nhập: công khai. CRUD: quản trị |
| `/api/auth` | `signin`, `signout`, `session`, `providers`, OAuth Google và GitHub (`google`, `github` và `.../callback`). Không có `signup` | Công khai |
| `/api/user-info` | Hồ sơ, đổi email bằng mã OTP, đổi mật khẩu, ảnh đại diện, tin và văn bản đã lưu, lịch sử xem | JWT |
| `/api/news` | Danh sách, chi tiết; đề xuất bài (`propose`, `my-proposals`); tạo, sửa, xóa, `bulk`, `upload-image`, duyệt đề xuất | Đọc: công khai (bài chờ duyệt chỉ người đề xuất và quản trị viên xem được). Đề xuất: JWT (UserAuthGuard), gói có quyền đề xuất. Còn lại: quản trị |
| `/api/documents` | Danh sách, chi tiết, tải về; đề xuất; tạo, sửa, xóa, duyệt đề xuất | Như `/api/news` |
| `/api/chatbot` | `health`; phiên chat (`sessions`, `sessions/:id`); gửi câu hỏi `POST message` | `health`: công khai. `GET sessions`: không đăng nhập thì trả danh sách rỗng. Còn lại: JWT/khóa API |
| `/api/subscription` | `plans`, `my-plan`, `upgrade`, `orders`; `admin/orders` | `plans`: công khai. `admin/orders`: quản trị. Còn lại: JWT (UserAuthGuard) |
| `/api/payment` | `checkout` (tạo đơn và form chuyển sang cổng SePay), `order/:orderCode` | JWT (UserAuthGuard) |
| `/hooks/sepay-payment` | IPN của SePay | Header `X-Secret-Key` = `SEPAY_WEBHOOK_SECRET` |
| ~~`/api/api-keys`~~ | Chưa phát hành: ở `v1.1.1` module `api-key` không được nạp, không có endpoint nào | — |

Module đặt lịch tư vấn (`backend/src/modules/appointments`) không được nạp trong `app.module.ts`, nên không
có route `/api/appointments`; hai endpoint lịch hẹn trong `user-info` cũng đang tắt.

### Đăng nhập, phiên và quản trị

- JWT ký HS256, hạn theo `JWT_EXPIRES_IN` (mặc định 1 ngày). Trình duyệt nhận JWT trong cookie HttpOnly
  `fl_jwt` (SameSite=Strict, Secure khi `NODE_ENV=production`); client khác gửi `Authorization: Bearer <jwt>`.
- Đăng xuất (`POST /api/user/logout`, `POST /api/auth/signout`) thu hồi JWT trong cookie và header Bearer:
  mỗi JWT mang `jti` ngẫu nhiên, `jti` đã đăng xuất được ghi vào bảng `RevokedSessions` và mọi guard từ chối
  nó (401 `AUTH_SESSION_INVALID`) dù token chưa hết hạn. Mỗi request đã đăng nhập tra bảng này một lần theo
  khóa chính. JWT cấp trước khi có `jti` bị từ chối, người dùng đăng nhập lại một lần.
- Tài khoản công khai chỉ tạo được qua mã OTP gửi email (cần cấu hình `SMTP_*`; thiếu thì trả 503).
  Mã 6 chữ số, sống 10 phút, mỗi lượt sai tối đa 10 lần, gửi lại cách nhau ít nhất 60 giây, mỗi email tối
  đa 5 mã trong 24 giờ cho mỗi luồng (đăng ký, quên mật khẩu, đổi email).
- Đăng nhập sai: tối đa 5 lần cho mỗi cặp (tài khoản, IP) và 20 lần cho mỗi IP trong 15 phút; vượt thì
  trả 429 `LOGIN_RATE_LIMITED`.
- Mã OTP và bộ đếm đăng nhập sai nằm trong bộ nhớ của tiến trình backend (một instance), không nằm trong
  Redis. Hiện Redis chỉ được dùng trong kiểm tra sức khỏe (`GET /health`, `GET /api/chatbot/health`).
- Mật khẩu băm bằng PBKDF2-HMAC-SHA512, 210.000 vòng.
- Quản trị viên là đúng một tài khoản: `id` bằng `ADMIN_USER_ID` (trong `backend/.env`) và `role = 'admin'`,
  kiểm tra cả trong JWT lẫn bảng `Users`. Tạo hoặc đặt lại bằng `./create-admin.sh [username] [password]
  [email] [phone]` (cần container MySQL đang chạy).

### Gói cước và thanh toán

| Gói | Giá (VND/tháng) | Token mỗi ngày | Đề xuất tin, văn bản |
|---|---|---|---|
| `free` | 0 | 10.000 | Không |
| `plus` | 49.000 | 100.000 | Không |
| `pro` | 149.000 | 500.000 | Có |
| `max` | 299.000 | 2.000.000 | Có |

- Giá trị mặc định ở `SubscriptionService.DEFAULT_PLANS` (`backend/src/modules/subscription/subscription.service.ts`)
  và migration `2026_add_subscription_tokens_and_proposals.sql`; bảng `SubscriptionPlans` trong database là
  nguồn được dùng khi chạy.
- Hạn mức token đặt lại mỗi ngày lúc 00:00:00 UTC; mỗi câu hỏi cần còn ít nhất 50 token.
- Gói `free` được cấp sẵn cho mọi tài khoản. Gói trả phí chỉ được kích hoạt qua thanh toán: người dùng tạo
  đơn bằng `POST /api/payment/checkout` (cổng thanh toán SePay, chuyển khoản VietQR), và gói chỉ được kích
  hoạt khi SePay gửi IPN `ORDER_PAID` tới `POST /hooks/sepay-payment` với header `X-Secret-Key` đúng và số
  tiền, loại tiền khớp đơn. Không có đường kích hoạt trực tiếp, kể cả cho quản trị viên.
- Khi gói trả phí còn chu kỳ, checkout chỉ nhận gói cao hơn.

---

## Kiểm thử

```bash
# Backend: kiểm thử tích hợp bảo mật và đồng thời, chạy trên MySQL thật theo DB_* trong backend/.env.
# Script pretest xóa dist/ và biên dịch lại từ src/ trước khi chạy. Không kết nối được MySQL thì dừng với lỗi.
cd backend && npm test

# AI Engine: kiểm thử ngoại tuyến, không cần Milvus, Neo4j hay mô hình
cd ai-engine && python -X utf8 -m unittest discover -s tests/unit
```

Kiểm thử toàn hệ thống qua HTTP API (kèm trình giả lập dịch vụ AI và SMTP): xem
[tools/api-test/README.md](tools/api-test/README.md).

---

## Tài liệu bổ sung

- [ai-engine/README.md](ai-engine/README.md): chu trình dữ liệu RAG, biến môi trường của dịch vụ AI, hành vi khi lỗi
- [docs/API_KEY_MODULE.md](docs/API_KEY_MODULE.md): khóa API cho nhà phát triển (chưa phát hành, tắt ở `v1.1.1`)
- [docs/user.md](docs/user.md): đăng ký, đăng nhập, phiên và các biện pháp bảo mật
- [docs/git_setup.md](docs/git_setup.md): quy trình Git của nhóm
- [docs/explain_step.md](docs/explain_step.md): nhật ký các bước dựng khung ban đầu (lịch sử, phần lớn đã lỗi thời)
- [tools/api-test/README.md](tools/api-test/README.md): bộ kiểm thử qua HTTP API

---

## Bảo mật

- Các file `.env` nằm trong `.gitignore`; không commit mật khẩu hay khóa thật.
- Chỉ cổng 80 (trang công khai) mở ra ngoài. Trang quản trị, Swagger và các cổng hạ tầng chỉ nghe trên
  `127.0.0.1`, vào bằng SSH tunnel. Backend tin `X-Forwarded-For` do nginx ghi (trust proxy = 1), nên không
  được mở cổng backend ra ngoài.
- Khóa API cho nhà phát triển chưa phát hành: ở `v1.1.1` module `api-key` không được nạp, guard chỉ nhận JWT và
  giao diện không có trang khóa API. Mã và các bảng `Developers`, `ApiKeys`, `ApiKeyLogs` vẫn giữ để bật lại sau.
- IPN SePay xác thực bằng header `X-Secret-Key`; mật khẩu Redis, MySQL, Neo4j đặt qua biến môi trường.

---

## Kiến trúc

```
Trình duyệt ──► :80 (công khai) ────────────────┐
Quản trị ──SSH tunnel──► 127.0.0.1:8081 ─────────┤
SePay (IPN) ──► :80/hooks/sepay-payment ─────────┤
                                                 ▼
                         frontend (nginx: SPA, proxy /api, /uploads, /hooks)
                                                 │
                                                 ▼
                          backend (NestJS, :3001) ──► MySQL 8 (:3306)
                            │        │            └─► Redis (:6379, chỉ kiểm tra sức khỏe)
                            │        └─► SMTP (mã OTP), cổng thanh toán SePay
                            ▼
                          ai-service (FastAPI, :8001) ──► Milvus (:19530; etcd, MinIO)
                            │                         └─► Neo4j (:7687)
                            ▼
                 Máy chủ Qwen của nhóm (API tương thích OpenAI, TUNNEL_API_URL)
```
