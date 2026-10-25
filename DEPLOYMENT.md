# 🚀 Hướng Dẫn Triển Khai (Deployment Guide) — Forestry Law Web App
## Tối Ưu Cho VPS Cấu Hình Thấp: 4GB RAM / 128GB Storage

Tài liệu này hướng dẫn chi tiết quy trình đưa ứng dụng **Forestry Law Web App** lên máy chủ VPS (Ubuntu 22.04/24.04 hoặc Debian) có cấu hình **4GB RAM, 128GB Storage** mà **không bị đơ, treo máy (freeze/unresponsive)** trong quá trình build hay vận hành.

---

## 📌 1. Tổng Quan Kiến Trúc Tối Ưu RAM

Hệ thống bao gồm 9 container dịch vụ. Để chạy mượt mà trên 4GB RAM vật lý:
1. **Ngân sách RAM (RAM Budget)** đã được tối ưu hóa trong [docker-compose.yml](file:///home/hoangtv/Project/forestry-law-webapp/docker-compose.yml):
   - `mysql`: Giới hạn `384MB`, tắt `performance_schema` (tiết kiệm 150MB-200MB), buffer pool 128MB.
   - `redis`: Giới hạn `64MB`.
   - `etcd`: Giới hạn `96MB`.
   - `minio`: Giới hạn `192MB`.
   - `milvus`: Giới hạn `896MB` (phù hợp vector index kích thước vừa và nhỏ).
   - `neo4j`: Giới hạn `640MB` (Heap initial 128MB, Heap max 384MB, Pagecache 128MB).
   - `ai-service`: Giới hạn `1024MB` (Model MiniLM-L12-v2 + PyTorch CPU + FastAPI uvicorn).
   - `backend`: Giới hạn `384MB`, gán biến `NODE_OPTIONS="--max-old-space-size=384"`.
   - `frontend`: Giới hạn `64MB` (Nginx static serving).
   - **Tổng đỉnh sử dụng thực tế**: ~2.5GB – 2.9GB RAM, dư ~1.1GB cho Linux OS Kernel và Cache.
2. **Kích hoạt 8GB Swap File**: Trích từ 128GB SSD của server để làm vùng đệm an toàn tuyệt đối chống OOM Killer khi biên dịch.
3. **Biên dịch tuần tự (Sequential Build)**: Biên dịch từng container một thay vì song song.
4. **Khởi động phân tầng (Staged Startup)**: Bật tuần tự Core Storage → Vector/Graph DB → AI Microservice → Web & API.

---

## 🛠️ 2. Chuẩn Bị Server VPS Trước Khi Deploy

### Bước 2.1: Cập nhật hệ thống và cài đặt Docker & Docker Compose
Trên VPS mới, chạy các lệnh sau với quyền `root` hoặc `sudo`:

```bash
# Cập nhật packages
sudo apt-get update && sudo apt-get upgrade -y

# Cài đặt các công cụ cơ bản
sudo apt-get install -y curl git ufw htop

# Cài đặt Docker engine chính thức (nếu chưa có)
curl -fsSL https://get.docker.com -o get-docker.sh
sudo sh get-docker.sh

# Cài đặt Docker Compose Plugin v2
sudo apt-get install -y docker-compose-plugin

# Phân quyền cho user hiện tại chạy docker không cần sudo (tùy chọn)
sudo usermod -aG docker $USER
newgrp docker
```

### Bước 2.2: Clone mã nguồn dự án về Server
```bash
cd ~
git clone <URL_REPO_CUA_BAN> forestry-law-webapp
cd forestry-law-webapp
```

---

## ⚙️ 3. Cấu Hình Biến Môi Trường (.env)

Trước khi chạy script deploy, bắt buộc cấu hình các file `.env`:

### 3.1. File `.env` tại thư mục gốc:
```bash
cp .env.example .env
nano .env
```
Điền mật khẩu an toàn cho CSDL:
```env
DB_PASSWORD=MatKhauDatabaseBaoMat123!
DB_NAME=ForestryLawDB
REDIS_PASSWORD=MatKhauRedisBaoMat123!
NEO4J_USER=neo4j
NEO4J_PASSWORD=MatKhauNeo4jBaoMat123!
CORS_ORIGINS=http://localhost:8080,http://<IP_HOAC_DOMAIN_CUA_BAN>
MILVUS_URL=http://milvus:19530
MILVUS_COLLECTION=luat_lam_nghiep_2026
NEO4J_URI=bolt://neo4j:7687
EMBEDDING_MODEL_NAME=sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2
GEMINI_MODEL=gemini-2.5-flash
```

### 3.2. File `backend/.env`:
```bash
cp backend/.env.example backend/.env
nano backend/.env
```
Điền ít nhất các giá trị sau:
- `JWT_SECRET`: Chuỗi khóa bảo mật ngẫu nhiên ít nhất 32 ký tự.
- `GEMINI_API_KEY`: API Key lấy từ Google AI Studio.
- `DB_PASSWORD`: Khớp với `DB_PASSWORD` ở `.env` gốc.
- `REDIS_PASSWORD`: Khớp với `REDIS_PASSWORD` ở `.env` gốc.
- `NEO4J_PASSWORD`: Khớp với `NEO4J_PASSWORD` ở `.env` gốc.

---

## 🚀 4. Thực Hiện Deploy Bằng Script Tự Động

Chỉ cần cấp quyền thực thi và chạy file `deploy.sh`:

```bash
chmod +x deploy.sh
./deploy.sh
```

### Script `deploy.sh` sẽ tự động thực hiện:
1. **Tạo 8GB Swap File** (nếu hệ thống chưa có đủ Swap) và cấu hình `swappiness=10`.
2. **Dọn rác Docker Cache** để giải phóng RAM và SSD.
3. **Build tuần tự**:
   - `[1/3]` Build Frontend
   - `[2/3]` Build Backend
   - `[3/3]` Build AI Service
4. **Khởi động 4 tầng dịch vụ**:
   - Tầng 1: `mysql`, `redis`, `etcd`, `minio` (đợi healthy).
   - Tầng 2: `neo4j`, `milvus` (đợi healthy).
   - Tầng 3: `ai-service` (đợi load model và healthy).
   - Tầng 4: `backend`, `frontend`.
5. **In báo cáo trạng thái** RAM tiêu thụ thực tế bằng `docker stats --no-stream`.

---

## 👑 5. Tạo Hoặc Đặt Lại Mật Khẩu Tài Khoản Admin

Sau khi hệ thống khởi động thành công, chạy script tạo tài khoản Admin:

```bash
chmod +x create-admin.sh
./create-admin.sh
```
*Script sẽ hỏi Tên đăng nhập, Mật khẩu, Email hoặc bạn có thể nhấn Enter để nhận giá trị mặc định (`admin` / `Admin@123456`). Tài khoản này sẽ được tự động băm mật khẩu PBKDF2-SHA512 và gán quyền `admin` tại `ID = 1`.*

Hoặc chạy nhanh với tham số truyền vào:
```bash
./create-admin.sh <username> <password> <email>
# Ví dụ:
./create-admin.sh myadmin "MatKhauBaoMat@2026" admin@forestry.vn
```

---

## 🌐 6. Kiểm Tra Các Đường Dẫn Dịch Vụ Sau Khi Deploy

Giả sử IP máy chủ của bạn là `103.x.x.x`:
- **Giao diện người dùng Web App (Frontend)**: `http://103.x.x.x:8080`
- **Swagger API Documentation (Backend)**: `http://103.x.x.x:3001/api-docs`
- **Tài liệu API AI Microservice**: `http://103.x.x.x:8001/docs`
- **Neo4j Browser Console**: `http://103.x.x.x:7474`

---

## 🔧 6. Các Lệnh Vận Hành Thường Dùng (Cheatsheet)

### Theo dõi lượng RAM sử dụng trực tiếp:
```bash
docker stats
```

### Xem log của từng container:
```bash
# Xem log Backend
docker compose logs -f backend

# Xem log AI Microservice
docker compose logs -f ai-service

# Xem log Nginx Frontend
docker compose logs -f frontend
```

### Khởi động lại 1 dịch vụ cụ thể:
```bash
docker compose restart backend
```

### Dừng toàn bộ hệ thống (giữ nguyên dữ liệu database):
```bash
docker compose down
```

### Dọn dẹp cache đĩa cứng định kỳ:
```bash
docker system prune -f
```

---

## ❓ 7. Xử Lý Sự Cố Thường Gặp (Troubleshooting)

1. **Lỗi `curl: (7) Failed to connect to localhost port 8001` ở AI Service khi vừa khởi động:**
   - *Nguyên nhân*: Lần đầu tiên chạy, PyTorch cần tải mô hình embedding multilingual (~470MB) từ HuggingFace về volume `ai_model_cache`.
   - *Khắc phục*: Hãy kiên nhẫn chờ 1-2 phút trong lúc container tải xong model, healthcheck sẽ tự động chuyển sang `healthy`.

2. **Lỗi không đăng nhập được Admin:**
   - Kiểm tra xem database đã được khởi tạo dữ liệu mẫu chưa:
   ```bash
   docker compose exec backend npm run seed:mysql
   ```

3. **Lỗi cổng mạng (Port already in use):**
   - Đảm bảo các cổng `8080`, `3001`, `8001`, `3306`, `6379`, `7474`, `19530` không bị chiếm dụng bởi các service cài trực tiếp trên máy chủ (`apache2`, `nginx`, `mysql-server` ngoài host).
