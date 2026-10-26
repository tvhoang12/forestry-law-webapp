#!/usr/bin/env bash
# ==============================================================================
# Forestry Law Web App — Create/Reset Admin Account Script
# ==============================================================================
# In this system, admin authorization strictly requires:
#   1. role = 'admin'
#   2. id = ADMIN_USER_ID (configured as 1 in backend/.env)
#   3. password hashed using PBKDF2-SHA512 (1000 iterations, 64-byte key)
# ==============================================================================
set -eo pipefail

GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
NC='\033[0m'

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo -e "${GREEN}"
cat << "EOF"
  ==============================================================
   👑 FORESTRY LAW WEB APP — TẠO / ĐẶT LẠI TÀI KHOẢN ADMIN
  ==============================================================
EOF
echo -e "${NC}"

# Check if docker is running
if ! docker compose ps mysql &> /dev/null; then
    echo -e "${RED}[ERROR] Dịch vụ MySQL chưa được khởi động bằng Docker Compose!${NC}"
    echo -e "Vui lòng chạy: ${YELLOW}./deploy.sh${NC} hoặc ${YELLOW}docker compose up -d mysql${NC} trước."
    exit 1
fi

# 1. Gather Input
ADMIN_USER="${1:-}"
ADMIN_PASS="${2:-}"
ADMIN_EMAIL="${3:-}"
ADMIN_PHONE="${4:-0912345678}"

if [ -z "$ADMIN_USER" ]; then
    read -p "👉 Nhập Tên đăng nhập Admin [mặc định: admin]: " input_user
    ADMIN_USER="${input_user:-admin}"
fi

if [ -z "$ADMIN_PASS" ]; then
    read -p "👉 Nhập Mật khẩu Admin [mặc định: Admin@123456]: " input_pass
    ADMIN_PASS="${input_pass:-Admin@123456}"
fi

if [ -z "$ADMIN_EMAIL" ]; then
    read -p "👉 Nhập Email Admin [mặc định: admin@forestry.vn]: " input_email
    ADMIN_EMAIL="${input_email:-admin@forestry.vn}"
fi

echo -e "\n${BLUE}[INFO] Đang tạo chuỗi băm mật khẩu bảo mật (PBKDF2-SHA512)...${NC}"

# 2. Generate PBKDF2 hash (using backend container Node.js, host Node.js, or Python)
HASHED_PASSWORD=""

# Method A: Via docker container backend
if docker compose ps -q backend &> /dev/null && [ "$(docker inspect -f '{{.State.Running}}' "$(docker compose ps -q backend 2>/dev/null)" 2>/dev/null)" = "true" ]; then
    HASHED_PASSWORD=$(docker compose exec -T backend node -e "
        const crypto = require('crypto');
        const salt = crypto.randomBytes(16).toString('hex');
        const hash = crypto.pbkdf2Sync(process.argv[1], salt, 1000, 64, 'sha512').toString('hex');
        console.log(salt + ':' + hash);
    " "$ADMIN_PASS" 2>/dev/null || true)
fi

# Method B: Via local node (if available)
if [ -z "$HASHED_PASSWORD" ] && command -v node &> /dev/null; then
    HASHED_PASSWORD=$(node -e "
        const crypto = require('crypto');
        const salt = crypto.randomBytes(16).toString('hex');
        const hash = crypto.pbkdf2Sync(process.argv[1], salt, 1000, 64, 'sha512').toString('hex');
        console.log(salt + ':' + hash);
    " "$ADMIN_PASS" 2>/dev/null || true)
fi

# Method C: Via python3 (exact mathematical equivalent of Node.js crypto.pbkdf2Sync)
if [ -z "$HASHED_PASSWORD" ] && command -v python3 &> /dev/null; then
    HASHED_PASSWORD=$(python3 -c "
import hashlib, secrets, sys
salt = secrets.token_hex(16)
hash_val = hashlib.pbkdf2_hmac('sha512', sys.argv[1].encode('utf-8'), salt.encode('utf-8'), 1000, 64).hex()
print(f'{salt}:{hash_val}')
" "$ADMIN_PASS" 2>/dev/null || true)
fi

if [ -z "$HASHED_PASSWORD" ]; then
    echo -e "${RED}[ERROR] Không thể tạo mật khẩu băm (yêu cầu Node.js trong container backend hoặc python3 trên host).${NC}"
    exit 1
fi

echo -e "${BLUE}[INFO] Đang ghi tài khoản Admin vào CSDL MySQL (ID = 1)...${NC}"

# 3. Read ADMIN_USER_ID from backend/.env if available, default to 1
TARGET_ADMIN_ID=1
if [ -f "backend/.env" ]; then
    ENV_ADMIN_ID=$(grep -E '^ADMIN_USER_ID=' backend/.env | cut -d '=' -f2 | tr -d ' "\r\n')
    if [ -n "$ENV_ADMIN_ID" ]; then
        TARGET_ADMIN_ID="$ENV_ADMIN_ID"
    fi
fi

# 4. Insert or Update User into MySQL Container
docker compose exec -T mysql sh -c "mysql -u root -p\"\$MYSQL_ROOT_PASSWORD\" \"\$MYSQL_DATABASE\" -e \"
  -- Xóa trùng lặp username/email ở các ID khác để tránh lỗi UNIQUE constraint
  DELETE FROM Users WHERE (username = '$ADMIN_USER' OR email = '$ADMIN_EMAIL') AND id != $TARGET_ADMIN_ID;

  -- Chèn hoặc cập nhật bản ghi tại ID = $TARGET_ADMIN_ID
  INSERT INTO Users (id, username, password, email, role, firstName, lastName, phoneNumber, createdAt, updatedAt)
  VALUES (
    $TARGET_ADMIN_ID,
    '$ADMIN_USER',
    '$HASHED_PASSWORD',
    '$ADMIN_EMAIL',
    'admin',
    'Quản trị',
    'Viên',
    '$ADMIN_PHONE',
    NOW(),
    NOW()
  )
  ON DUPLICATE KEY UPDATE
    username = VALUES(username),
    password = VALUES(password),
    email = VALUES(email),
    role = 'admin',
    firstName = VALUES(firstName),
    lastName = VALUES(lastName),
    phoneNumber = VALUES(phoneNumber),
    updatedAt = NOW();
\""

echo -e "\n${GREEN}==============================================================${NC}"
echo -e "${GREEN}🎉 TẠO TÀI KHOẢN ADMIN THÀNH CÔNG!${NC}"
echo -e "${GREEN}==============================================================${NC}"
echo -e "  - ${CYAN}Tên đăng nhập (Username):${NC} ${YELLOW}$ADMIN_USER${NC}"
echo -e "  - ${CYAN}Mật khẩu (Password):     ${NC} ${YELLOW}$ADMIN_PASS${NC}"
echo -e "  - ${CYAN}Email:                   ${NC} $ADMIN_EMAIL"
echo -e "  - ${CYAN}Vai trò (Role):          ${NC} admin"
echo -e "  - ${CYAN}Admin ID:                ${NC} $TARGET_ADMIN_ID (Khớp với ADMIN_USER_ID)"
echo -e "=============================================================="
echo -e "👉 Bạn có thể đăng nhập ngay tại: ${CYAN}http://<IP-SERVER>:8080/login${NC}"
echo -e "   Sau khi đăng nhập sẽ tự động chuyển hướng vào: ${CYAN}/admin${NC}\n"
