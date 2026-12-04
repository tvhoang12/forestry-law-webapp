#!/usr/bin/env bash
# ==============================================================================
# Forestry Law Web App — Create/Reset Admin Account Script
# ==============================================================================
# In this system, admin authorization strictly requires:
#   1. role = 'admin'
#   2. id = ADMIN_USER_ID (configured as 1 in backend/.env)
#   3. password hashed using PBKDF2-HMAC-SHA512, 210000 iterations, 64-byte key, stored as
#      pbkdf2_sha512$210000$<salt hex>$<hash hex>  (same as backend/src/common/security/password-hash.util.ts)
#
# Cách dùng: ./create-admin.sh [username] [password] [email] [phone]
#   Bỏ trống password thì script hỏi mật khẩu ở chế độ ẩn (khuyên dùng): mật khẩu truyền qua tham số
#   dòng lệnh sẽ nằm trong lịch sử shell.
#
# An toàn:
#   - Mật khẩu không bao giờ được in ra; chỉ đi vào bộ băm qua stdin (không qua tham số tiến trình).
#   - Tên đăng nhập, email, số điện thoại được kiểm tra định dạng (không cho dấu nháy, dấu \ ...), rồi
#     mã hóa hex và truyền vào container MySQL bằng biến môi trường. Câu SQL chỉ chứa chuỗi hex, ghép
#     thành biến người dùng MySQL bằng UNHEX(): không giá trị nào được chèn nguyên văn vào câu SQL.
#   - Username/email đang thuộc tài khoản khác thì dừng và báo lỗi, không xóa tài khoản đó.
# ==============================================================================
set -euo pipefail

GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
CYAN='\033[0;36m'
NC='\033[0m'

fail() {
    echo -e "${RED}[ERROR] $*${NC}" >&2
    exit 1
}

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

if [ -n "$ADMIN_PASS" ]; then
    echo -e "${YELLOW}[WARN] Mật khẩu truyền qua tham số dòng lệnh sẽ nằm trong lịch sử shell. Lần sau nên bỏ trống để nhập ẩn.${NC}"
fi

if [ -z "$ADMIN_USER" ]; then
    read -r -p "👉 Nhập Tên đăng nhập Admin [mặc định: admin]: " input_user || input_user=""
    ADMIN_USER="${input_user:-admin}"
fi

if [ -z "$ADMIN_PASS" ]; then
    # Không có mật khẩu mặc định: nhập ẩn (không hiện trên màn hình) và nhập lại để xác nhận.
    read -r -s -p "👉 Nhập Mật khẩu Admin (không hiển thị khi gõ): " ADMIN_PASS || ADMIN_PASS=""
    echo
    read -r -s -p "👉 Nhập lại Mật khẩu Admin: " ADMIN_PASS_CONFIRM || ADMIN_PASS_CONFIRM=""
    echo
    if [ "$ADMIN_PASS" != "$ADMIN_PASS_CONFIRM" ]; then
        fail "Hai lần nhập mật khẩu không khớp."
    fi
    unset ADMIN_PASS_CONFIRM
fi

if [ -z "$ADMIN_EMAIL" ]; then
    read -r -p "👉 Nhập Email Admin [mặc định: admin@forestry.vn]: " input_email || input_email=""
    ADMIN_EMAIL="${input_email:-admin@forestry.vn}"
fi

# 2. Kiểm tra dữ liệu nhập. Các mẫu dưới đây không cho phép dấu nháy, dấu \, khoảng trắng hay ký tự
#    điều khiển, nên giá trị hợp lệ không thể làm thay đổi câu lệnh SQL hay shell.
#    Liệt kê chữ cái tường minh thay cho dải A-Z: dải ký tự trong regex phụ thuộc locale của máy.
UPPER='ABCDEFGHIJKLMNOPQRSTUVWXYZ'
LOWER='abcdefghijklmnopqrstuvwxyz'
DIGIT='0123456789'
ALNUM="${UPPER}${LOWER}${DIGIT}"
RE_USERNAME="^[${ALNUM}._-]{3,100}\$"
RE_EMAIL="^[${ALNUM}._%+-]+@[${ALNUM}-]+(\\.[${ALNUM}-]+)*\\.[${UPPER}${LOWER}]{2,}\$"
RE_PHONE="^(0[${DIGIT}]{9}|\\+84[${DIGIT}]{9})\$"

if ! [[ "$ADMIN_USER" =~ $RE_USERNAME ]]; then
    fail "Tên đăng nhập không hợp lệ: chỉ gồm chữ cái không dấu, chữ số và các ký tự . _ - (3–100 ký tự)."
fi
if [ "${#ADMIN_EMAIL}" -gt 255 ] || ! [[ "$ADMIN_EMAIL" =~ $RE_EMAIL ]]; then
    fail "Email không hợp lệ (ví dụ đúng: admin@forestry.vn; không được chứa dấu nháy, dấu \\ hay khoảng trắng)."
fi
if ! [[ "$ADMIN_PHONE" =~ $RE_PHONE ]]; then
    fail "Số điện thoại không hợp lệ: 10 chữ số bắt đầu bằng 0, hoặc +84 và 9 chữ số."
fi
# Cùng quy tắc với backend (UserService.validatePasswordStrength, LoginUserDto tối đa 128 ký tự).
if [ "${#ADMIN_PASS}" -lt 8 ] || [ "${#ADMIN_PASS}" -gt 128 ] \
    || ! [[ "$ADMIN_PASS" =~ [$UPPER] ]] || ! [[ "$ADMIN_PASS" =~ [$LOWER] ]] \
    || ! [[ "$ADMIN_PASS" =~ [$DIGIT] ]] || ! [[ "$ADMIN_PASS" =~ [^$ALNUM] ]]; then
    fail "Mật khẩu phải dài 8–128 ký tự, có ít nhất 1 chữ in hoa, 1 chữ thường, 1 chữ số và 1 ký tự đặc biệt."
fi

echo -e "\n${BLUE}[INFO] Đang tạo chuỗi băm mật khẩu bảo mật (PBKDF2-SHA512)...${NC}"

# 3. Generate PBKDF2 hash (using backend container Node.js, host Node.js, or Python).
# Ba cách cho cùng một kết quả: salt hex 16 byte dùng nguyên chuỗi làm đầu vào PBKDF2, 210000 vòng.
# Mật khẩu đi vào qua stdin, không nằm trong tham số tiến trình (ps không thấy được).
HASHED_PASSWORD=""
PBKDF2_ITERATIONS=210000
NODE_HASH_JS="
    const crypto = require('crypto');
    const password = require('fs').readFileSync(0, 'utf8');
    const iterations = Number(process.argv[1]);
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.pbkdf2Sync(password, salt, iterations, 64, 'sha512').toString('hex');
    console.log('pbkdf2_sha512\$' + iterations + '\$' + salt + '\$' + hash);
"

# Method A: Via docker container backend
if docker compose ps -q backend &> /dev/null && [ "$(docker inspect -f '{{.State.Running}}' "$(docker compose ps -q backend 2>/dev/null)" 2>/dev/null)" = "true" ]; then
    HASHED_PASSWORD=$(printf '%s' "$ADMIN_PASS" | docker compose exec -T backend node -e "$NODE_HASH_JS" "$PBKDF2_ITERATIONS" 2>/dev/null || true)
fi

# Method B: Via local node (if available)
if [ -z "$HASHED_PASSWORD" ] && command -v node &> /dev/null; then
    HASHED_PASSWORD=$(printf '%s' "$ADMIN_PASS" | node -e "$NODE_HASH_JS" "$PBKDF2_ITERATIONS" 2>/dev/null || true)
fi

# Method C: Via python3 (exact mathematical equivalent of Node.js crypto.pbkdf2Sync)
if [ -z "$HASHED_PASSWORD" ] && command -v python3 &> /dev/null; then
    HASHED_PASSWORD=$(printf '%s' "$ADMIN_PASS" | python3 -c "
import hashlib, secrets, sys
password = sys.stdin.buffer.read()
iterations = int(sys.argv[1])
salt = secrets.token_hex(16)
hash_val = hashlib.pbkdf2_hmac('sha512', password, salt.encode('utf-8'), iterations, 64).hex()
print(f'pbkdf2_sha512\${iterations}\${salt}\${hash_val}')
" "$PBKDF2_ITERATIONS" 2>/dev/null || true)
fi

unset ADMIN_PASS

if ! [[ "$HASHED_PASSWORD" =~ ^pbkdf2_sha512\$${PBKDF2_ITERATIONS}\$[0-9a-f]{32}\$[0-9a-f]{128}$ ]]; then
    fail "Không thể tạo mật khẩu băm (yêu cầu Node.js trong container backend hoặc python3 trên host)."
fi

# 4. Read ADMIN_USER_ID from backend/.env if available, default to 1
TARGET_ADMIN_ID=1
if [ -f "backend/.env" ]; then
    ENV_ADMIN_ID=$(grep -E '^ADMIN_USER_ID=' backend/.env | cut -d '=' -f2 | tr -d ' "\r\n' || true)
    if [ -n "$ENV_ADMIN_ID" ]; then
        TARGET_ADMIN_ID="$ENV_ADMIN_ID"
    fi
fi
if ! [[ "$TARGET_ADMIN_ID" =~ ^[1-9][0-9]{0,9}$ ]]; then
    fail "ADMIN_USER_ID trong backend/.env phải là số nguyên dương."
fi

echo -e "${BLUE}[INFO] Đang ghi tài khoản Admin vào CSDL MySQL (ID = $TARGET_ADMIN_ID)...${NC}"

# 5. Insert or Update User into MySQL Container
# Mỗi giá trị được mã hóa hex (chỉ gồm 0-9a-f) rồi truyền qua biến môi trường của container. Script
# trong container kiểm tra lại đúng là hex, ghép vào câu SQL dạng UNHEX('...') và gán cho biến người
# dùng MySQL; câu INSERT chỉ tham chiếu các biến đó. Biến được gắn rõ collation utf8mb4_unicode_ci của
# bảng Users (CONVERT ... USING utf8mb4 mặc định cho utf8mb4_0900_ai_ci, so sánh với cột sẽ báo lỗi
# "Illegal mix of collations").
to_hex() {
    printf '%s' "$1" | od -An -v -tx1 | tr -d ' \n'
}

MYSQL_SCRIPT='
set -eu
for value in "$ADMIN_USERNAME_HEX" "$ADMIN_EMAIL_HEX" "$ADMIN_PHONE_HEX" "$ADMIN_PASSWORD_HASH_HEX"; do
  case "$value" in
    ""|*[!0-9a-f]*) echo "[ERROR] Dữ liệu truyền vào container MySQL không phải chuỗi hex." >&2; exit 2 ;;
  esac
done
case "$ADMIN_ID" in
  ""|0*|*[!0-9]*) echo "[ERROR] ADMIN_ID không hợp lệ." >&2; exit 2 ;;
esac
export MYSQL_PWD="$MYSQL_ROOT_PASSWORD"
SQL_VARS="SET @admin_id = $ADMIN_ID;
SET @admin_username = CONVERT(UNHEX('"'"'$ADMIN_USERNAME_HEX'"'"') USING utf8mb4) COLLATE utf8mb4_unicode_ci;
SET @admin_email = CONVERT(UNHEX('"'"'$ADMIN_EMAIL_HEX'"'"') USING utf8mb4) COLLATE utf8mb4_unicode_ci;
SET @admin_phone = CONVERT(UNHEX('"'"'$ADMIN_PHONE_HEX'"'"') USING utf8mb4) COLLATE utf8mb4_unicode_ci;
SET @admin_password_hash = CONVERT(UNHEX('"'"'$ADMIN_PASSWORD_HASH_HEX'"'"') USING utf8mb4) COLLATE utf8mb4_unicode_ci;"

CONFLICTS=$(printf "%s\n%s\n" "$SQL_VARS" "SELECT IFNULL(GROUP_CONCAT(id ORDER BY id), '"''"') FROM Users WHERE (username COLLATE utf8mb4_unicode_ci = @admin_username OR email COLLATE utf8mb4_unicode_ci = @admin_email) AND id <> @admin_id;" \
  | mysql --default-character-set=utf8mb4 -u root -N -B "$MYSQL_DATABASE")
if [ -n "$CONFLICTS" ]; then
  echo "[ERROR] Tên đăng nhập hoặc email đã thuộc tài khoản khác (id: $CONFLICTS). Script không xóa tài khoản đó; hãy chọn tên đăng nhập/email khác hoặc tự xử lý tài khoản kia trước." >&2
  exit 3
fi

printf "%s\n%s\n" "$SQL_VARS" "INSERT INTO Users (id, username, password, email, role, firstName, lastName, phoneNumber, createdAt, updatedAt)
VALUES (@admin_id, @admin_username, @admin_password_hash, @admin_email, '"'"'admin'"'"', '"'"'Quản trị'"'"', '"'"'Viên'"'"', @admin_phone, NOW(), NOW())
ON DUPLICATE KEY UPDATE
  username = VALUES(username),
  password = VALUES(password),
  email = VALUES(email),
  role = '"'"'admin'"'"',
  firstName = VALUES(firstName),
  lastName = VALUES(lastName),
  phoneNumber = VALUES(phoneNumber),
  updatedAt = NOW();" \
  | mysql --default-character-set=utf8mb4 -u root "$MYSQL_DATABASE"
'

docker compose exec -T \
    -e ADMIN_ID="$TARGET_ADMIN_ID" \
    -e ADMIN_USERNAME_HEX="$(to_hex "$ADMIN_USER")" \
    -e ADMIN_EMAIL_HEX="$(to_hex "$ADMIN_EMAIL")" \
    -e ADMIN_PHONE_HEX="$(to_hex "$ADMIN_PHONE")" \
    -e ADMIN_PASSWORD_HASH_HEX="$(to_hex "$HASHED_PASSWORD")" \
    mysql sh -c "$MYSQL_SCRIPT"

echo -e "\n${GREEN}==============================================================${NC}"
echo -e "${GREEN}🎉 TẠO TÀI KHOẢN ADMIN THÀNH CÔNG!${NC}"
echo -e "${GREEN}==============================================================${NC}"
echo -e "  - ${CYAN}Tên đăng nhập (Username):${NC} ${YELLOW}$ADMIN_USER${NC}"
echo -e "  - ${CYAN}Mật khẩu (Password):     ${NC} (không hiển thị — dùng mật khẩu bạn vừa nhập)"
echo -e "  - ${CYAN}Email:                   ${NC} $ADMIN_EMAIL"
echo -e "  - ${CYAN}Vai trò (Role):          ${NC} admin"
echo -e "  - ${CYAN}Admin ID:                ${NC} $TARGET_ADMIN_ID (Khớp với ADMIN_USER_ID)"
echo -e "=============================================================="
echo -e "👉 Bạn có thể đăng nhập ngay tại: ${CYAN}http://<IP-SERVER>:8080/login${NC}"
echo -e "   Sau khi đăng nhập sẽ tự động chuyển hướng vào: ${CYAN}/admin${NC}\n"
