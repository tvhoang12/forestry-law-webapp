# Hướng Dẫn Cài Đặt Môi Trường & Quy Trình Git Cho Team

> **Dự án:** Forestry Law WebApp (`forestry-law-webapp`)  
> **Repository:** https://github.com/tvhoang12/forestry-law-webapp.git  
> **Môi trường:** NestJS (`backend/`), React + Vite (`frontend/`), Python FastAPI (`ai-engine/`); chạy đầy đủ bằng Docker Compose (xem [README.md](../README.md))

---

## 📋 Mục Lục
1. [Yêu Cầu Tiền Đề & Cài Đặt Ban Đầu](#1-yêu-cầu-tiền-đề--cài-đặt-ban-đầu)
2. [Clone Dự Án & Cài Đặt Thuộc Tính (Dependencies)](#2-clone-dự-án--cài-đặt-thuộc-tính-dependencies)
3. [Quy Trình Tạo Branch Mới (Feature Branch)](#3-quy-trình-tạo-branch-mới-feature-branch)
4. [Lưu Thay Đổi (Commit) & Push Code lên GitHub](#4-lưu-thay-đổi-commit--push-code-lên-github)
5. [Tạo Pull Request (PR) & Merge Code](#5-tạo-pull-request-pr--merge-code)
6. [Quy Tắc Đặt Tên & Viết Commit Message](#6-quy-tắc-đặt-tên--viết-commit-message)
7. [Các Lưu Ý Quan Trọng & Xử Lý Sự Cố Thường Gặp](#7-các-lưu-ý-quan-trọng--xử-lý-sự-cố-thường-gặp)

---

## 1. Yêu Cầu Tiền Đề & Cài Đặt Ban Đầu

*Lưu ý: Phần này chỉ cần thực hiện 1 lần duy nhất khi bạn bắt đầu thiết lập máy tính.*

### 1.1 Cài Đặt Node.js & npm
1. Tải bản **Node.js LTS** (Long Term Support) từ trang chủ: [https://nodejs.org/](https://nodejs.org/)
2. Chạy file cài đặt, giữ nguyên các thiết lập mặc định (Next -> Next -> Finish).
3. Mở **Terminal** (macOS/Linux) hoặc **Command Prompt / Git Bash** (Windows) để kiểm tra:
   ```bash
   node -v
   npm -v
   ```
   *(Nếu hiển thị phiên bản Node.js và npm là đã cài thành công).*

### 1.2 Cấu Hình Thông Tin Git Ban Đầu
Thiết lập tên và email cá nhân để các commit trên GitHub ghi nhận đúng tên tác giả:
```bash
git config --global user.name "Họ Và Tên Của Bạn"
git config --global user.email "email-dang-ky-github-cua-ban@gmail.com"
```
Kiểm tra lại cấu hình:
```bash
git config --global --list
```

---

## 2. Clone Dự Án & Cài Đặt Thuộc Tính (Dependencies)

### 2.1 Clone Repository về Máy
Mở thư mục bạn muốn chứa project (ví dụ: `Projects` hoặc `Desktop`), nhấp chuột phải chọn **Open in Terminal** / **Git Bash Here**:
```bash
git clone https://github.com/tvhoang12/forestry-law-webapp.git
```

### 2.2 Di Chuyển Vào Thư Mục & Cài Đặt Package
Mỗi phần có thư viện riêng; cài trong từng thư mục con:
```bash
cd forestry-law-webapp
cd backend && npm install && cd ..
cd frontend && npm install && cd ..
# ai-engine (Python 3.11): tạo virtualenv rồi pip install -r ai-engine/requirements.txt (xem README.md)
```
*`package.json` ở thư mục gốc là phần còn lại của bản cũ (backend từng đặt ở gốc), không dùng để chạy hệ thống; không cần `npm install` ở gốc.*

### 2.3 Cấu Hình Biến Môi Trường (Environment Variables)
Mỗi file mẫu `.env.example` được sao chép thành `.env` cùng thư mục rồi điền giá trị thật:
* `.env.example` ở thư mục gốc: biến cho Docker Compose.
* `backend/.env.example`, `frontend/.env.example`, `ai-engine/.env.example`: khi chạy từng phần trực tiếp.
* Ý nghĩa từng biến: xem [README.md](../README.md) và [ai-engine/README.md](../ai-engine/README.md).
* *Lưu ý: Không bao giờ commit file `.env` chứa mật khẩu/key riêng tư lên GitHub.*

---

## 3. Quy Trình Tạo Branch Mới (Feature Branch)

> **QUY TẮC VÀNG:** Tuyệt đối **KHÔNG** làm việc hay commit trực tiếp trên branch `main`.

Trước khi bắt đầu làm bất kỳ tính năng hay sửa lỗi nào, luôn luôn tạo một nhánh (branch) riêng.

### Bước 1: Cập nhật branch `main` mới nhất
```bash
git checkout main
git pull origin main
```

### Bước 2: Tạo và chuyển sang branch mới
Đặt tên branch theo cấu trúc: `feature/ten-tinh-nang` hoặc `fix/ten-loi`.

```bash
# Ví dụ 1: Làm giao diện tìm kiếm
git checkout -b feature/giao-dien-tim-kiem

# Ví dụ 2: Sửa lỗi hiển thị danh mục
git checkout -b fix/hien-thi-danh-muc
```

---

## 4. Lưu Thay Đổi (Commit) & Push Code lên GitHub

Sau khi hoàn thành phần công việc của bạn:

### Bước 1: Kiểm tra trạng thái các file đã sửa
```bash
git status
```

### Bước 2: Thêm các file đã thay đổi vào Staging Area
```bash
# Thêm tất cả thay đổi
git add .

# Hoặc chỉ thêm file cụ thể
git add src/components/Search.js
```

### Bước 3: Tạo Commit kèm mô tả rõ ràng
```bash
git commit -m "feat: bổ sung giao diện tìm kiếm văn bản luật"
```

### Bước 4: Push branch lên GitHub
Ở lần push đầu tiên của branch mới, dùng cờ `-u`:
```bash
git push -u origin feature/giao-dien-tim-kiem
```
*(Từ các lần push sau trên branch này, bạn chỉ cần gõ `git push`).*

---

## 5. Tạo Pull Request (PR) & Merge Code

1. Truy cập vào Repository trên GitHub: [https://github.com/tvhoang12/forestry-law-webapp.git](https://github.com/tvhoang12/forestry-law-webapp.git)
2. Bạn sẽ thấy một banner màu vàng xuất hiện với nút **"Compare & pull request"**. Nhấn vào nút này.
3. **Điền thông tin PR:**
   * **Title:** Tóm tắt ngắn gọn thay đổi (ví dụ: `[Feat] Thêm thanh tìm kiếm văn bản`).
   * **Description:** Mô tả chi tiết những việc đã làm, giao diện đã thay đổi (có thể đính kèm ảnh chụp màn hình).
4. Nhấn **Create pull request**.
5. Gửi link PR vào nhóm làm việc để reviewer kiểm tra code.
6. Sau khi PR được **Approve** và **Merge** vào `main`:
   * Chuyển về nhánh `main` ở máy bạn: `git checkout main`
   * Kéo code mới nhất về: `git pull origin main`
   * Xoá branch cũ trên máy local: `git branch -d feature/giao-dien-tim-kiem`

---

## 6. Quy Tắc Đặt Tên & Viết Commit Message

### 6.1 Quy tắc đặt tên Branch
* `feature/<tên-tính-năng>`: Thêm tính năng mới (ví dụ: `feature/chatbot-integration`)
* `fix/<tên-lỗi>`: Sửa lỗi (ví dụ: `fix/login-validation-error`)
* `docs/<tài-liệu>`: Cập nhật tài liệu, README (ví dụ: `docs/api-documentation`)
* `refactor/<tên-chức-năng>`: Tối ưu hoá/cấu trúc lại code nhưng không đổi tính năng.

### 6.2 Quy tắc viết Commit Message (Conventional Commits)
* `feat:` Tính năng mới cho người dùng.
* `fix:` Sửa lỗi/bug.
* `docs:` Thay đổi liên quan đến tài liệu, comment.
* `style:` Thay đổi định dạng code (khoảng trắng, dấu chấm phẩy, không ảnh hưởng logic).
* `refactor:` Sửa đổi code không phải fix bug cũng không phải thêm feature.
* `test:` Thêm hoặc sửa các đoạn code test.

---

## 7. Các Lưu Ý Quan Trọng & Xử Lý Sự Cố Thường Gặp

### 7.1 Luôn giữ file `.gitignore`
Đảm bảo file `.gitignore` trong project luôn chứa (cùng các dòng khác đã có):
```text
node_modules/
dist/
.env
backend/.env
frontend/.env
.DS_Store
```

### 7.2 Xử lý khi bị Merge Conflict (Xung đột Code)
Nếu khi `git pull origin main` hoặc khi merge PR bị báo Conflict:
1. Mở VS Code (hoặc editor bạn dùng).
2. VS Code sẽ highlight các vùng code bị xung đột (`Current Change` vs `Incoming Change`).
3. Thảo luận với người viết đoạn code đó để chọn giữ lại đoạn nào (hoặc kết hợp cả hai).
4. Lưu file lại, chạy `git add .`, sau đó `git commit -m "fix: resolve merge conflict"` và `git push`.

### 7.3 Bị quên pull code mới trước khi tạo branch?
Nếu bạn lỡ tạo branch từ code `main` cũ:
```bash
git checkout main
git pull origin main
git checkout feature/your-branch-name
git rebase main   # Hoặc git merge main
```
