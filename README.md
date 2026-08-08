# 🌿 Forestry Law Web App

Ứng dụng hỗ trợ tư vấn Luật Lâm nghiệp Việt Nam, tích hợp AI (Google Gemini), được xây dựng theo kiến trúc **monorepo** với 3 sub-project độc lập:

| Sub-project | Công nghệ | Cổng mặc định |
|-------------|-----------|---------------|
| `backend/`  | NestJS + MSSQL | `:3000` |
| `frontend/` | React + Vite | `:5173` |
| `ai-engine/`| Python | — |

---

## 📁 Cấu trúc Dự án

```
forrestry_law_webapp/
├── backend/                    # NestJS API Server
│   ├── src/
│   │   ├── app.module.ts
│   │   ├── main.ts
│   │   ├── core/
│   │   │   └── database/       # Database module & provider (MSSQL)
│   │   ├── common/             # Guards, Filters, Middleware, Utils
│   │   └── modules/            # Feature modules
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
│   │       └── api.js          # Axios instance (cấu hình chung)
│   ├── package.json
│   ├── vite.config.js
│   └── .env.example
│
├── ai-engine/                  # Python AI Scripts
│   ├── scripts/                # Xử lý dữ liệu (chunking, import DB)
│   ├── data/                   # Dữ liệu luật (JSON, Markdown)
│   ├── tests/                  # Test scripts
│   └── requirements.txt
│
├── docs/                       # Tài liệu dự án
│   ├── API_KEY_MODULE.md
│   ├── explain_step.md
│   ├── git_setup.md
│   └── user.md
│
├── database/
│   └── database.sql            # SQL schema & seed data
│
├── credential.json             # ⚠️ KHÔNG commit (xem .gitignore)
├── .env.example                # Hướng dẫn env root
├── .gitignore
└── README.md
```

---

## 🚀 Cài đặt và Khởi chạy

### Yêu cầu hệ thống

- **Node.js** ≥ 18.x
- **npm** ≥ 9.x
- **Python** ≥ 3.10 (chỉ cho `ai-engine/`)
- **SQL Server** (MSSQL) — local hoặc Azure

---

### 1. 🖥️ Backend (NestJS)

```bash
# Di chuyển vào thư mục backend
cd backend

# Cài đặt dependencies
npm install

# Tạo file cấu hình từ mẫu
cp .env.example .env
# Chỉnh sửa .env với thông tin DB, JWT, Gemini API key

# Hoặc: tạo credential.json (legacy format)
# {
#   "database": { "server": "...", "user": "...", "password": "...", "database": "..." },
#   "jwt": { "secret": "your_secret" },
#   "apiKeys": { "gemini": "your_gemini_key" }
# }

# Chạy development server
npm run dev

# Server sẽ khởi động tại:
# 🚀 http://localhost:3000
# 📚 http://localhost:3000/api-docs  (Swagger UI)
```

**Scripts Backend:**

| Script | Mô tả |
|--------|-------|
| `npm run dev` | Chạy với ts-node (development) |
| `npm run build` | Compile TypeScript → `dist/` |
| `npm run start:prod` | Chạy bản production đã build |

---

### 2. 🌐 Frontend (React + Vite)

```bash
# Di chuyển vào thư mục frontend
cd frontend

# Cài đặt dependencies
npm install

# Tạo file cấu hình từ mẫu
cp .env.example .env
# Chỉnh sửa VITE_API_BASE_URL nếu backend chạy port khác

# Chạy development server
npm run dev

# Frontend sẽ khởi động tại:
# 🌐 http://localhost:5173
```

> **Lưu ý:** Vite proxy đã được cấu hình để forward `/api/*` → `http://localhost:3000`. Không cần CORS config thêm.

**Scripts Frontend:**

| Script | Mô tả |
|--------|-------|
| `npm run dev` | Vite dev server với HMR |
| `npm run build` | Build production → `dist/` |
| `npm run preview` | Preview bản build production |

---

### 3. 🐍 AI Engine (Python)

```bash
# Di chuyển vào thư mục ai-engine
cd ai-engine

# Tạo virtual environment
python -m venv .venv

# Kích hoạt venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate

# Cài đặt dependencies
pip install -r requirements.txt

# Chạy scripts xử lý dữ liệu (ví dụ):
python scripts/chunking.py
python scripts/json_to_milvus.py
python scripts/hybrid_gemini_cli.py

# Chạy tests:
python tests/test_search.py
python tests/check_milvus.py
```

---

## ⚙️ Cấu hình

### `credential.json` (Backend)

File này chứa thông tin nhạy cảm, **không được commit lên Git**. Đặt tại `backend/credential.json`:

```json
{
  "database": {
    "server": "localhost",
    "user": "sa",
    "password": "your_password",
    "database": "forestry_law_db",
    "options": {
      "encrypt": true,
      "trustServerCertificate": true
    }
  },
  "jwt": {
    "secret": "your_jwt_secret_at_least_32_characters"
  },
  "apiKeys": {
    "gemini": "your_google_gemini_api_key"
  }
}
```

### Database Setup

```bash
# Tạo database từ schema
sqlcmd -S localhost -U sa -P your_password -i database/database.sql
```

---

## 🔌 API Endpoints

Xem đầy đủ tại Swagger UI: **http://localhost:3000/api-docs**

| Module | Base Path | Mô tả |
|--------|-----------|-------|
| Auth | `/api/auth` | Đăng ký, đăng nhập |
| User | `/api/users` | Quản lý người dùng |
| Chatbot | `/api/chatbot` | Tư vấn luật AI (Gemini) |
| Appointments | `/api/appointments` | Đặt lịch tư vấn |
| Documents | `/api/documents` | Văn bản pháp luật |
| News | `/api/news` | Tin tức lâm nghiệp |
| API Keys | `/api/api-keys` | Quản lý Developer API Keys |
| Subscription | `/api/subscriptions` | Gói đăng ký dịch vụ |

---

## 📖 Tài liệu Bổ sung

- [API Key Module](docs/API_KEY_MODULE.md) — Hướng dẫn tạo và sử dụng API Key
- [User Guide](docs/user.md) — Hướng dẫn sử dụng cho end-user
- [Git Setup](docs/git_setup.md) — Cấu hình Git repository
- [Explain Steps](docs/explain_step.md) — Giải thích các bước triển khai

---

## 🛡️ Bảo mật

- `credential.json` và `.env` đã được thêm vào `.gitignore`
- Không bao giờ commit API keys hay mật khẩu lên repository
- Sử dụng `.env.example` làm template và điền giá trị thực vào `.env` (không commit)
- API Key của developer phải bắt đầu bằng prefix `flapikey-`

---

## 🏗️ Kiến trúc

```
Browser (5173)
    │ /api/* proxy
    ▼
NestJS Backend (3000)
    │ reads JSON data
    ▼
ai-engine/data/luatlamnghiep_2026.json
    │ queries
    ▼
SQL Server (MSSQL)
    │ AI calls
    ▼
Google Gemini API
```
