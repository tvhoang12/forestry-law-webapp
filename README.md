# Forestry Law Web App Base

Dự án này cung cấp hệ thống cơ sở hoàn chỉnh bao gồm Backend (NestJS / TypeScript) kết nối SQL Server và Frontend Boilerplate (ReactJS / Vite).

---

## 1. Công nghệ sử dụng
- **Backend**: NestJS, Node.js, TypeScript, Express (thông qua `@nestjs/platform-express`)
- **Frontend**: ReactJS, Vite, React Router DOM (dưới dạng các file shell boilerplate phục vụ phát triển tiếp)
- **Database**: SQL Server (sử dụng thư viện `mssql` kết nối trực tiếp với NestJS qua `DatabaseModule` & `DatabaseProvider`)
- **Tài liệu API**: Swagger UI tự động tạo tài liệu từ chú thích `@nestjs/swagger` tại endpoint `/api-docs`
- **AI & RAG Pipeline**: Gemini AI Model, Milvus Vector Database, Neo4j Graph Database (với bộ kịch bản Python trong `src/luatlamnghiep`)

---

## 2. Cấu trúc thư mục dự án

```text
/forrestry_law_webapp
│
├── frontend/                  # Mã nguồn của ReactJS (Vite)
│   ├── src/
│   │   ├── components/        # Các thành phần giao diện chung
│   │   │   ├── Navbar.jsx
│   │   │   └── Footer.jsx
│   │   ├── pages/             # Các trang giao diện ứng dụng
│   │   │   ├── Home.jsx
│   │   │   ├── Login.jsx
│   │   │   ├── Register.jsx
│   │   │   ├── Chatbot.jsx
│   │   │   ├── News.jsx
│   │   │   ├── LegalDocuments.jsx
│   │   │   ├── Appointments.jsx
│   │   │   └── AdminDashboard.jsx
│   │   ├── App.jsx            # Điều hướng tuyến (React Router DOM)
│   │   ├── main.jsx
│   │   └── index.css
│   ├── index.html
│   ├── vite.config.js         # Cấu hình Vite & Proxy kết nối API
│   └── package.json
│
├── src/                       # Mã nguồn NestJS Backend (TypeScript)
│   ├── common/                # Shared utilities, Exception Filters, Guards, Middleware
│   │   ├── exceptions/        # Custom Exception Classes (gemini.exception.ts, ai-quota.exception.ts)
│   │   ├── filters/           # Exception Filters xử lý lỗi AI & Gemini
│   │   ├── guards/            # Route Guards bảo vệ API (api-key.guard.ts, user-auth.guard.ts)
│   │   ├── interfaces/        # Shared Interfaces (api-key.interface.ts)
│   │   ├── middleware/        # Middlewares xác thực API Key
│   │   └── utils/             # Helper utilities (tạo & mã hóa API Key)
│   ├── database/              # Cấu hình & Provider kết nối SQL Server Connection Pool
│   │   ├── database.module.ts
│   │   └── database.provider.ts
│   ├── luatlamnghiep/         # Dữ liệu & bộ kịch bản Python xử lý AI/RAG (Milvus, Neo4j, Gemini)
│   │   ├── check_milvus.py
│   │   ├── chunking.py
│   │   ├── hybrid_gemini_cli.py
│   │   ├── json_to_milvus.py
│   │   ├── json_to_neo4j.py
│   │   ├── luatlamnghiep_2026.json
│   │   ├── luatlamnghiep_2026.md
│   │   ├── pdf_to_markdown.py
│   │   └── test_search.py
│   ├── modules/               # Các NestJS Feature Modules
│   │   ├── api-key/           # Quản lý, cấp phát và thu hồi API Key cho Developer
│   │   ├── appointments/      # Quản lý đặt lịch hẹn với Luật sư
│   │   ├── auth/              # Đăng nhập / Đăng ký hệ thống
│   │   ├── chatbot/           # Trợ lý AI tư vấn Luật Lâm nghiệp (Gemini RAG)
│   │   ├── documents/         # Quản lý & Tải về Văn bản pháp luật
│   │   ├── news/              # Quản lý tin tức & bài viết pháp lý
│   │   ├── subscription/      # Quản lý gói cước AI & giới hạn truy vấn người dùng
│   │   └── user/              # Quản lý thông tin & phân quyền người dùng
│   ├── app.controller.ts      # Controller chính của ứng dụng
│   ├── app.module.ts          # Root Module tích hợp toàn bộ hệ thống NestJS
│   ├── app.service.ts         # Service chính
│   └── main.ts                # Entry point chính (ValidationPipe, Swagger, CORS, Port)
│
├── API_KEY_MODULE.md          # Tài liệu chi tiết module API Key Management
├── credential.json            # Cấu hình tài khoản DB và API keys (không hardcode)
├── database.sql               # File kịch bản tạo CSDL SQL Server ứng dụng (ForestryLawDB)
├── explain_step.md            # Các bước giải thích triển khai dự án
├── git_setup.md               # Hướng dẫn thiết lập Git
├── nest-cli.json              # File cấu hình NestJS CLI
├── package.json               # Các thư viện phụ thuộc của Backend (NestJS / TypeScript)
├── tsconfig.json              # Cấu hình TypeScript compiler
├── user.md                    # Hướng dẫn & tài liệu người dùng
└── README.md                  # Hướng dẫn tổng quan dự án
```

---

## 3. Chi tiết các tính năng

### 1. Quản lý Đăng Nhập/Đăng Ký (`/auth` & `/user`)
- **Đăng ký (`/auth/signup` hoặc `/user/register`) & Đăng nhập (`/auth/signin` hoặc `/user/login`)**: Hỗ trợ đăng ký và đăng nhập tài khoản người dùng/khách hàng.
- **Phân quyền**: Chỉ tài khoản Admin mới có quyền tạo thêm tài khoản cho Luật sư và Nhân viên thông qua các API quản trị.

### 2. Quản lý Người dùng (`/user`)
- Cung cấp các API CRUD đầy đủ (`GET`, `POST`, `PUT`, `DELETE`) để quản lý thông tin tài khoản người dùng trong hệ thống.

### 3. Chatbot Trợ lý AI Lâm Nghiệp (`/chatbot`)
- Endpoint `POST /chatbot/message` hỗ trợ tư vấn tự động về pháp luật lâm nghiệp.
- Tích hợp xác thực qua **API Key** (`X-API-Key` hoặc `Authorization: Bearer flapikey-...`) dành cho Developer hoặc **User ID** dành cho ứng dụng Web.
- Kiểm tra Quota giới hạn câu hỏi hằng ngày theo gói cước (Free: 10 câu, Pro: 100 câu, Premium: 1000 câu, Business: Không giới hạn). Khi quá Quota sẽ trả lỗi HTTP 429 `RESOURCE_EXHAUSTED`.

### 4. Quản lý API Key Developer (`/api-keys`)
- Cấp phát API Key định dạng `flapikey-...` cho lập trình viên (`POST /api-keys/generate`).
- Tra cứu danh sách Key theo Developer (`GET /api-keys/developer/:developerId`), thu hồi Key (`POST /api-keys/:id/revoke`), xóa Key (`DELETE /api-keys/:id`) và xem nhật ký sử dụng API (`GET /api-keys/logs`).

### 5. Quản lý Gói cước AI (`/subscription`)
- Tra cứu bảng gói cước cá nhân & doanh nghiệp (`GET /subscription/plans`).
- Kiểm tra gói cước hiện tại & số lượt hỏi còn lại trong ngày (`GET /subscription/my-plan`).
- Cho phép người dùng thực hiện nâng cấp gói cước (`POST /subscription/upgrade`).

### 6. Tin tức hãng luật (`/news`)
- Quản lý các bài viết tin tức pháp lý lâm nghiệp và thông tin hãng luật (`GET`, `POST`, `PUT`, `DELETE`).

### 7. Văn bản pháp luật (`/documents`)
- Danh mục chứa các chỉ thị, thông tư, nghị định về lâm nghiệp.
- Cho phép tải tài liệu PDF trực tiếp qua API `/documents/:id/download`.

### 8. Đặt lịch hẹn với Luật sư (`/appointments`)
- Quản lý đặt lịch tư vấn trực tuyến với luật sư. Kết nối và lưu trữ trực tiếp vào SQL Server database (`Appointments`).

### 9. Bộ kịch bản xử lý Tri thức AI (`src/luatlamnghiep`)
- Chứa toàn bộ dữ liệu Luật Lâm Nghiệp 2026 dạng JSON & Markdown (`luatlamnghiep_2026.json`, `luatlamnghiep_2026.md`).
- Các kịch bản Python hỗ trợ pipeline RAG: chuyển đổi PDF sang Markdown (`pdf_to_markdown.py`), phân đoạn đoạn văn (`chunking.py`), nhập dữ liệu vector vào Milvus DB (`json_to_milvus.py`), xây dựng đồ thị tri thức Neo4j (`json_to_neo4j.py`), và CLI tìm kiếm kết hợp Hybrid Search (`hybrid_gemini_cli.py`).

---

## 4. Hướng dẫn cài đặt và khởi chạy

### Bước 1: Thiết lập Cơ sở dữ liệu SQL Server
1. Đảm bảo SQL Server của bạn đang hoạt động.
2. **Cơ sở dữ liệu Ứng dụng (`ForestryLawDB`)**:
   - Tạo database mới tên là `ForestryLawDB`.
   - Thực thi toàn bộ câu lệnh trong tệp [database.sql](file:///c:/Users/hh950/Documents/Nodejs/forrestry_law_webapp/database.sql) để khởi tạo các bảng dữ liệu (`Users`, `News`, `LegalDocuments`, `Appointments`, `ApiKeys`, `ApiKeyLogs`, `Subscriptions`, `DailyUsageLogs`, v.v.).

### Bước 2: Cập nhật thông tin kết nối (`credential.json`)
Sửa đổi các thông số đăng nhập SQL Server và API Key tại [credential.json](file:///c:/Users/hh950/Documents/Nodejs/forrestry_law_webapp/credential.json):
```json
{
  "database": {
    "server": "localhost",
    "port": 1433,
    "user": "sa",
    "password": "Mật_Khẩu_Của_Bạn",
    "database": "ForestryLawDB",
    "options": {
      "encrypt": true,
      "trustServerCertificate": true
    }
  },
  "jwt": {
    "secret": "your_jwt_secret_key_here",
    "expiresIn": "1d"
  },
  "apiKeys": {
    "gemini": "mã_khóa_api_nếu_có"
  }
}
```

### Bước 3: Chạy ứng dụng Backend
Tại thư mục gốc dự án, thực hiện:
```bash
npm install
npm run dev
```
Server NestJS Backend sẽ khởi chạy tại `http://localhost:3000`.

### Bước 4: Chạy ứng dụng Frontend
Di chuyển tới thư mục `frontend` và thực hiện:
```bash
cd frontend
npm install
npm run dev
```
Giao diện ReactJS/Vite sẽ chạy ở cổng `http://localhost:5173`. Các yêu cầu API từ giao diện sẽ được tự động proxy tới Backend server.

### Bước 5: Xem tài liệu Swagger API
Sau khi Backend khởi chạy thành công, truy cập giao diện tương tác Swagger API tại:
[http://localhost:3000/api-docs](http://localhost:3000/api-docs)

