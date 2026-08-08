# ðŸŒ¿ Forestry Law Web App

á»¨ng dá»¥ng há»— trá»£ tÆ° váº¥n Luáº­t LÃ¢m nghiá»‡p Viá»‡t Nam, tÃ­ch há»£p AI (Google Gemini), Ä‘Æ°á»£c xÃ¢y dá»±ng theo kiáº¿n trÃºc **monorepo** vá»›i 3 sub-project Ä‘á»™c láº­p:

| Sub-project | CÃ´ng nghá»‡ | Cá»•ng máº·c Ä‘á»‹nh |
|-------------|-----------|---------------|
| `backend/`  | NestJS + MSSQL | `:3000` |
| `frontend/` | React + Vite | `:5173` |
| `ai-engine/`| Python | â€” |

---

## ðŸ“ Cáº¥u trÃºc Dá»± Ã¡n

```
forrestry_law_webapp/
â”œâ”€â”€ backend/                    # NestJS API Server
â”‚   â”œâ”€â”€ src/
â”‚   â”‚   â”œâ”€â”€ app.module.ts
â”‚   â”‚   â”œâ”€â”€ main.ts
â”‚   â”‚   â”œâ”€â”€ core/
â”‚   â”‚   â”‚   â””â”€â”€ database/       # Database module & provider (MSSQL)
â”‚   â”‚   â”œâ”€â”€ common/             # Guards, Filters, Middleware, Utils
â”‚   â”‚   â”‚   â”œâ”€â”€ exceptions/
â”‚   â”‚   â”‚   â”œâ”€â”€ filters/
â”‚   â”‚   â”‚   â”œâ”€â”€ guards/
â”‚   â”‚   â”‚   â”œâ”€â”€ interfaces/
â”‚   â”‚   â”‚   â”œâ”€â”€ middleware/
â”‚   â”‚   â”‚   â””â”€â”€ utils/
â”‚   â”‚   â””â”€â”€ modules/            # Feature modules
â”‚   â”‚       â”œâ”€â”€ auth/
â”‚   â”‚       â”œâ”€â”€ user/
â”‚   â”‚       â”œâ”€â”€ chatbot/
â”‚   â”‚       â”œâ”€â”€ appointments/
â”‚   â”‚       â”œâ”€â”€ documents/
â”‚   â”‚       â”œâ”€â”€ news/
â”‚   â”‚       â”œâ”€â”€ api-key/
â”‚   â”‚       â””â”€â”€ subscription/
â”‚   â”œâ”€â”€ package.json
â”‚   â”œâ”€â”€ tsconfig.json
â”‚   â”œâ”€â”€ nest-cli.json
â”‚   â””â”€â”€ .env.example
â”‚
â”œâ”€â”€ frontend/                   # React + Vite Web App
â”‚   â”œâ”€â”€ src/
â”‚   â”‚   â”œâ”€â”€ App.jsx
â”‚   â”‚   â”œâ”€â”€ main.jsx
â”‚   â”‚   â”œâ”€â”€ components/         # Shared components (Navbar, Footer)
â”‚   â”‚   â”œâ”€â”€ pages/              # Shared pages (Home, AdminDashboard)
â”‚   â”‚   â”œâ”€â”€ features/           # Feature-driven modules
â”‚   â”‚   â”‚   â”œâ”€â”€ auth/pages/     # Login, Register
â”‚   â”‚   â”‚   â”œâ”€â”€ chatbot/pages/
â”‚   â”‚   â”‚   â”œâ”€â”€ appointments/pages/
â”‚   â”‚   â”‚   â”œâ”€â”€ documents/pages/
â”‚   â”‚   â”‚   â””â”€â”€ news/pages/
â”‚   â”‚   â””â”€â”€ services/
â”‚   â”‚       â””â”€â”€ api.js          # Axios instance (cáº¥u hÃ¬nh chung)
â”‚   â”œâ”€â”€ package.json
â”‚   â”œâ”€â”€ vite.config.js
â”‚   â””â”€â”€ .env.example
â”‚
â”œâ”€â”€ ai-engine/                  # Python AI Scripts
â”‚   â”œâ”€â”€ scripts/                # Xá»­ lÃ½ dá»¯ liá»‡u (chunking, import DB)
â”‚   â”‚   â”œâ”€â”€ chunking.py
â”‚   â”‚   â”œâ”€â”€ pdf_to_markdown.py
â”‚   â”‚   â”œâ”€â”€ json_to_milvus.py
â”‚   â”‚   â”œâ”€â”€ json_to_neo4j.py
â”‚   â”‚   â””â”€â”€ hybrid_gemini_cli.py
â”‚   â”œâ”€â”€ data/                   # Dá»¯ liá»‡u luáº­t (JSON, Markdown)
â”‚   â”‚   â”œâ”€â”€ luatlamnghiep_2026.json
â”‚   â”‚   â””â”€â”€ luatlamnghiep_2026.md
â”‚   â”œâ”€â”€ tests/                  # Test scripts
â”‚   â”‚   â”œâ”€â”€ test_search.py
â”‚   â”‚   â””â”€â”€ check_milvus.py
â”‚   â””â”€â”€ requirements.txt
â”‚
â”œâ”€â”€ docs/                       # TÃ i liá»‡u dá»± Ã¡n
â”‚   â”œâ”€â”€ API_KEY_MODULE.md
â”‚   â”œâ”€â”€ explain_step.md
â”‚   â”œâ”€â”€ git_setup.md
â”‚   â””â”€â”€ user.md
â”‚
â”œâ”€â”€ database/
â”‚   â””â”€â”€ database.sql            # SQL schema & seed data
â”‚
â”œâ”€â”€ credential.json             # âš ï¸ KHÃ”NG commit (xem .gitignore)
â”œâ”€â”€ .env.example                # HÆ°á»›ng dáº«n env root
â”œâ”€â”€ .gitignore
â””â”€â”€ README.md
```

---

## ðŸš€ CÃ i Ä‘áº·t vÃ  Khá»Ÿi cháº¡y

### YÃªu cáº§u há»‡ thá»‘ng

- **Node.js** â‰¥ 18.x
- **npm** â‰¥ 9.x
- **Python** â‰¥ 3.10 (chá»‰ cho `ai-engine/`)
- **SQL Server** (MSSQL) â€” local hoáº·c Azure

---

### 1. ðŸ–¥ï¸ Backend (NestJS)

```bash
# Di chuyá»ƒn vÃ o thÆ° má»¥c backend
cd backend

# CÃ i Ä‘áº·t dependencies
npm install

# Táº¡o file cáº¥u hÃ¬nh tá»« máº«u
cp .env.example .env
# Chá»‰nh sá»­a .env vá»›i thÃ´ng tin DB, JWT, Gemini API key

# Hoáº·c: táº¡o credential.json (legacy format)
# {
#   "database": { "server": "...", "user": "...", "password": "...", "database": "..." },
#   "jwt": { "secret": "your_secret" },
#   "apiKeys": { "gemini": "your_gemini_key" }
# }

# Cháº¡y development server
npm run dev

# Server sáº½ khá»Ÿi Ä‘á»™ng táº¡i:
# ðŸš€ http://localhost:3000
# ðŸ“š http://localhost:3000/api-docs  (Swagger UI)
```

**Scripts Backend:**

| Script | MÃ´ táº£ |
|--------|-------|
| `npm run dev` | Cháº¡y vá»›i ts-node (development) |
| `npm run build` | Compile TypeScript â†’ `dist/` |
| `npm run start:prod` | Cháº¡y báº£n production Ä‘Ã£ build |

---

### 2. ðŸŒ Frontend (React + Vite)

```bash
# Di chuyá»ƒn vÃ o thÆ° má»¥c frontend
cd frontend

# CÃ i Ä‘áº·t dependencies
npm install

# Táº¡o file cáº¥u hÃ¬nh tá»« máº«u
cp .env.example .env
# Chá»‰nh sá»­a VITE_API_BASE_URL náº¿u backend cháº¡y port khÃ¡c

# Cháº¡y development server
npm run dev

# Frontend sáº½ khá»Ÿi Ä‘á»™ng táº¡i:
# ðŸŒ http://localhost:5173
```

> **LÆ°u Ã½:** Vite proxy Ä‘Ã£ Ä‘Æ°á»£c cáº¥u hÃ¬nh Ä‘á»ƒ forward `/api/*` â†’ `http://localhost:3000`. KhÃ´ng cáº§n CORS config thÃªm.

**Scripts Frontend:**

| Script | MÃ´ táº£ |
|--------|-------|
| `npm run dev` | Vite dev server vá»›i HMR |
| `npm run build` | Build production â†’ `dist/` |
| `npm run preview` | Preview báº£n build production |

---

### 3. ðŸ AI Engine (Python)

```bash
# Di chuyá»ƒn vÃ o thÆ° má»¥c ai-engine
cd ai-engine

# Táº¡o virtual environment
python -m venv .venv

# KÃ­ch hoáº¡t venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
source .venv/bin/activate

# CÃ i Ä‘áº·t dependencies
pip install -r requirements.txt

# Cháº¡y scripts xá»­ lÃ½ dá»¯ liá»‡u (vÃ­ dá»¥):
python scripts/chunking.py
python scripts/json_to_milvus.py
python scripts/hybrid_gemini_cli.py

# Cháº¡y tests:
python tests/test_search.py
python tests/check_milvus.py
```

---

## âš™ï¸ Cáº¥u hÃ¬nh

### `credential.json` (Backend)

File nÃ y chá»©a thÃ´ng tin nháº¡y cáº£m, **khÃ´ng Ä‘Æ°á»£c commit lÃªn Git**. Äáº·t táº¡i `backend/credential.json`:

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
# Táº¡o database tá»« schema
sqlcmd -S localhost -U sa -P your_password -i database/database.sql
```

---

## ðŸ”Œ API Endpoints

Xem Ä‘áº§y Ä‘á»§ táº¡i Swagger UI: **http://localhost:3000/api-docs**

| Module | Base Path | MÃ´ táº£ |
|--------|-----------|-------|
| Auth | `/api/auth` | ÄÄƒng kÃ½, Ä‘Äƒng nháº­p |
| User | `/api/users` | Quáº£n lÃ½ ngÆ°á»i dÃ¹ng |
| Chatbot | `/api/chatbot` | TÆ° váº¥n luáº­t AI (Gemini) |
| Appointments | `/api/appointments` | Äáº·t lá»‹ch tÆ° váº¥n |
| Documents | `/api/documents` | VÄƒn báº£n phÃ¡p luáº­t |
| News | `/api/news` | Tin tá»©c lÃ¢m nghiá»‡p |
| API Keys | `/api/api-keys` | Quáº£n lÃ½ Developer API Keys |
| Subscription | `/api/subscriptions` | GÃ³i Ä‘Äƒng kÃ½ dá»‹ch vá»¥ |

---

## ðŸ“– TÃ i liá»‡u Bá»• sung

- [API Key Module](docs/API_KEY_MODULE.md) â€” HÆ°á»›ng dáº«n táº¡o vÃ  sá»­ dá»¥ng API Key
- [User Guide](docs/user.md) â€” HÆ°á»›ng dáº«n sá»­ dá»¥ng cho end-user
- [Git Setup](docs/git_setup.md) â€” Cáº¥u hÃ¬nh Git repository
- [Explain Steps](docs/explain_step.md) â€” Giáº£i thÃ­ch cÃ¡c bÆ°á»›c triá»ƒn khai

---

## ðŸ›¡ï¸ Báº£o máº­t

- `credential.json` vÃ  `.env` Ä‘Ã£ Ä‘Æ°á»£c thÃªm vÃ o `.gitignore`
- KhÃ´ng bao giá» commit API keys hay máº­t kháº©u lÃªn repository
- Sá»­ dá»¥ng `.env.example` lÃ m template vÃ  Ä‘iá»n giÃ¡ trá»‹ thá»±c vÃ o `.env` (khÃ´ng commit)
- API Key cá»§a developer pháº£i báº¯t Ä‘áº§u báº±ng prefix `flapikey-`

---

## ðŸ—ï¸ Kiáº¿n trÃºc

```
Browser (5173)
    â”‚ /api/* proxy
    â–¼
NestJS Backend (3000)
    â”‚ reads JSON data
    â–¼
ai-engine/data/luatlamnghiep_2026.json
    â”‚ queries
    â–¼
SQL Server (MSSQL)
    â”‚ AI calls
    â–¼
Google Gemini API
```

