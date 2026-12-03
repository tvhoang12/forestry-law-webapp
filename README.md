# Forestry Law Web App

Ung dung ho tro tu van Luat Lam nghiep Viet Nam, tich hop AI (Google Gemini), duoc xay dung theo kien truc **monorepo** voi 3 sub-project doc lap:

| Sub-project | Cong nghe | Cong mac dinh |
|-------------|-----------|---------------|
| `backend/`  | NestJS + MySQL | `:3000` |
| `frontend/` | React + Vite | `:5173` (dev) / `:80` (Docker) |
| `ai-engine/`| Python | - |

---

## Cau truc Du an

```
forrestry_law_webapp/
├── backend/                    # NestJS API Server
│   ├── src/
│   │   ├── app.module.ts
│   │   ├── main.ts
│   │   ├── core/
│   │   │   ├── database/       # Database module & provider (MySQL)
│   │   │   └── redis/          # Redis cache module & service
│   │   ├── common/             # Guards, Filters, Middleware, Utils
│   │   └── modules/            # Feature modules
│   ├── Dockerfile              # Multi-stage Docker build
│   ├── package.json
│   ├── tsconfig.json
│   ├── nest-cli.json
│   └── .env.example
│
├── frontend/                   # React + Vite Web App
│   ├── src/
│   │   ├── App.jsx
│   │   ├── main.jsx
│   │   ├── components/         # Shared components (Navbar, Footer)
│   │   ├── pages/              # Shared pages (Home, AdminDashboard)
│   │   ├── features/           # Feature-driven modules (auth, chatbot, etc.)
│   │   └── services/
│   │       └── api.js          # Axios instance
│   ├── Dockerfile              # Multi-stage Docker build (Nginx)
│   ├── nginx.conf              # Nginx reverse proxy config
│   ├── package.json
│   ├── vite.config.js
│   └── .env.example
│
├── ai-engine/                  # Python AI Scripts
│   ├── scripts/                # Xu ly du lieu (chunking, import DB)
│   ├── data/                   # Du lieu luat (JSON, Markdown)
│   ├── tests/                  # Test scripts
│   └── requirements.txt
│
├── database/
│   ├── database.sql            # SQL schema (MSSQL syntax - legacy)
│   └── init.sql                # SQL schema (MySQL syntax - Docker)
│
├── docker-compose.yml          # Docker Compose orchestration
├── .agents/
│   └── AGENTS.md               # Quy tac thay doi & phat trien cho AI Agent
├── PROJECT_RULES.md            # Quy tac phat trien du an chuan
├── .env.example                # Huong dan env root
├── .gitignore
└── README.md
```

---

## Cai dat va Khoi chay

### Yeu cau he thong

- **Node.js** >= 18.x
- **npm** >= 9.x
- **Python** >= 3.10 (chi cho `ai-engine/`)
- **MySQL** 8.0+ (local hoac Docker)
- **Docker** & **Docker Compose** (cho deployment)

---

### Docker Deployment (Khuyen nghi cho Production)

Cach nhanh nhat de chay toan bo he thong:

```bash
# 1. Clone repository
git clone <repo-url>
cd forrestry_law_webapp

# 2. Tao file .env cho backend
cp backend/.env.example backend/.env
# Chinh sua backend/.env voi thong tin thuc te

# 3. Build & khoi chay tat ca services
docker-compose up -d --build

# 4. Kiem tra trang thai services
docker-compose ps
```

**Build image ra thư mục cố định rồi đưa lên server (không build trên server):**

```bash
# Trên máy build (cần .env và backend/.env). TAG mặc định là mã commit hiện tại.
./build-images.sh            # -> docker-images/<TAG>/forestry-law-{frontend,backend,ai-service}.tar.gz

# Trên server
cd docker-images/<TAG> && sha256sum -c SHA256SUMS
for f in *.tar.gz; do docker load -i "$f"; done
cd ../.. && IMAGE_TAG=<TAG> docker compose up -d --no-build
```

Thư mục `docker-images/` nằm trong `.gitignore`. Image chỉ chứa mã chương trình;
lược đồ MySQL vẫn được tạo từ `database/` như mục Database Setup.

**Bang Service & Port Mapping:**

| Service | Image | Port | Mo ta |
|---------|-------|------|-------|
| `mysql` | `mysql:8.0` | `3306` | MySQL Database (utf8mb4) |
| `redis` | `redis:7-alpine` | `6379` | Redis Cache & Rate Limiter |
| `backend` | Build tu `./backend` | `3000` | NestJS API Server |
| `frontend` | Build tu `./frontend` | `80` | React App (Nginx) |

**Cac lenh Docker huu ich:**

```bash
# Xem logs cua mot service
docker-compose logs -f backend

# Restart mot service
docker-compose restart backend

# Dung tat ca services
docker-compose down

# Dung & xoa volumes (XOA DU LIEU)
docker-compose down -v

# Rebuild mot service cu the
docker-compose up -d --build backend
```

---

### 1. Backend (NestJS) - Development

```bash
# Di chuyen vao thu muc backend
cd backend

# Cai dat dependencies
npm install

# Tao file cau hinh tu mau
cp .env.example .env
# Chinh sua .env voi thong tin DB, JWT, Gemini API key, Redis

# Chay development server
npm run dev

# Server se khoi dong tai:
# http://localhost:3000
# http://localhost:3000/api-docs  (Swagger UI)
```

**Scripts Backend:**

| Script | Mo ta |
|--------|-------|
| `npm run dev` | Chay voi ts-node (development) |
| `npm run build` | Compile TypeScript -> `dist/` |
| `npm run start:prod` | Chay ban production da build |

---

### 2. Frontend (React + Vite) - Development

```bash
# Di chuyen vao thu muc frontend
cd frontend

# Cai dat dependencies
npm install

# Tao file cau hinh tu mau
cp .env.example .env
# Chinh sua VITE_API_BASE_URL neu backend chay port khac

# Chay development server
npm run dev

# Frontend se khoi dong tai:
# http://localhost:5173
```

> **Luu y:** Vite proxy da duoc cau hinh de forward `/api/*` -> `http://localhost:3000`. Khong can CORS config them.

**Scripts Frontend:**

| Script | Mo ta |
|--------|-------|
| `npm run dev` | Vite dev server voi HMR |
| `npm run build` | Build production -> `dist/` |
| `npm run preview` | Preview ban build production |

---

### 3. AI Engine (Python)

```bash
# Di chuyen vao thu muc ai-engine
cd ai-engine

# Tao virtual environment
python -m venv .venv

# Kich hoat venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate

# Cai dat dependencies
pip install -r requirements.txt

# Chay scripts xu ly du lieu (vi du):
python scripts/chunking.py
python scripts/json_to_milvus.py
python scripts/hybrid_gemini_cli.py

# Chay tests:
python tests/test_search.py
python tests/check_milvus.py
```

---

## Cau hinh

### Cấu hình bí mật

Không lưu password, JWT secret hoặc API key trong source code hay `credential.json`.
Sao chép `.env.example` thành `.env` ở root và `backend/.env.example` thành
`backend/.env`, sau đó điền giá trị thật. Các file `.env` đã được thêm vào
`.gitignore` và không được commit lên Git.

### Database Setup

Lược đồ gồm `database/init.sql` và các migration, chạy đúng thứ tự sau
(`docker-compose.yml` gắn chúng vào `/docker-entrypoint-initdb.d/` theo thứ tự này):

1. `database/init.sql`
2. `database/migrations/2026_add_oauth_columns.sql`
3. `database/migrations/2026_add_user_data_tables.sql`
4. `database/migrations/2026_add_subscription_tokens_and_proposals.sql`
5. `database/migrations/2026_add_api_key_developers.sql`

Các file không tự chọn database theo tên: chúng chạy trên database đang chọn (`DB_NAME`).
Mọi file chạy lại nhiều lần đều không lỗi.

```bash
# Docker Compose, volume MySQL còn trống: MySQL tự chạy cả 5 file khi khởi động lần đầu
docker compose up -d mysql

# Docker Compose, volume đã có dữ liệu: các file trên KHÔNG tự chạy lại; chạy tay migration còn thiếu
docker compose exec -T mysql sh -c 'mysql -uroot -p"$MYSQL_ROOT_PASSWORD" "$MYSQL_DATABASE"'   < database/migrations/2026_add_api_key_developers.sql

# MySQL cài trên máy
mysql -u root -p <DB_NAME> < database/init.sql
mysql -u root -p <DB_NAME> < database/migrations/2026_add_oauth_columns.sql
# ... tiếp tục theo thứ tự ở trên
```

---

## API Endpoints

Xem day du tai Swagger UI: **http://localhost:3000/api-docs**

| Module | Base Path | Mo ta |
|--------|-----------|-------|
| Auth | `/api/auth` | Dang ky, dang nhap |
| User | `/api/users` | Quan ly nguoi dung |
| Chatbot | `/api/chatbot` | Tu van luat AI (Gemini) |
| Appointments | `/api/appointments` | Dat lich tu van |
| Documents | `/api/documents` | Van ban phap luat |
| News | `/api/news` | Tin tuc lam nghiep |
| API Keys | `/api/api-keys` | Quan ly Developer API Keys |
| Subscription | `/api/subscriptions` | Goi dang ky dich vu |

---

## Tai lieu Bo sung

- [API Key Module](docs/API_KEY_MODULE.md) - Huong dan tao va su dung API Key
- [User Guide](docs/user.md) - Huong dan su dung cho end-user
- [Git Setup](docs/git_setup.md) - Cau hinh Git repository
- [Explain Steps](docs/explain_step.md) - Giai thich cac buoc trien khai

---

## Bao mat

- Cac file `.env` da duoc them vao `.gitignore`
- Khong bao gio commit API keys hay mat khau len repository
- Su dung `.env.example` lam template va dien gia tri thuc vao `.env` (khong commit)
- API Key cua developer phai bat dau bang prefix `flapikey-`
- Redis password duoc quan ly qua bien moi truong, khong hardcode

---

## Kien truc

```
+--------------------------------------------------+
|                Docker Network                     |
|                                                   |
|  Browser (:80)                                    |
|      |                                            |
|      v                                            |
|  +--------------+                                 |
|  |   Nginx      |  /api/* proxy                   |
|  |  (Frontend)  |----------+                      |
|  +--------------+          |                      |
|                            v                      |
|                    +--------------+                |
|                    |   NestJS     |                |
|                    |  (Backend)   | :3000          |
|                    +------+---+--+                |
|                           |   |                   |
|                    +------+   +------+            |
|                    v                 v            |
|            +----------+      +----------+        |
|            |  MySQL   |      |  Redis   |        |
|            |  :3306   |      |  :6379   |        |
|            +----------+      +----------+        |
|                                                   |
|                    | AI calls                     |
|                    v                              |
|            Google Gemini API                      |
+--------------------------------------------------+
```
