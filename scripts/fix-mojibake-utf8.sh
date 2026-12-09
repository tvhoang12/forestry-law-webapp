#!/usr/bin/env bash
#
# fix-mojibake-utf8.sh — Dò và sửa chữ tiếng Việt bị mã hóa hai lần trong MySQL.
#
# TRIỆU CHỨNG: dữ liệu lấy từ database hiển thị sai trên giao diện, ví dụ
#   "Gói Plus"        ->  "GÃ³i Plus"
#   "Dành cho cá nhân" -> "DÃ nh cho cÃ¡ nhÃ¢n"
#   "Trợ lý chuyên gia" -> "Trá»£ lÃ½ chuyÃªn gia"
# trong khi chữ cứng trong mã nguồn giao diện vẫn đúng.
#
# NGUYÊN NHÂN: hàng dữ liệu được ghi qua một kết nối MySQL thỏa thuận charset
# latin1 (phổ biến nhất: chạy `docker exec -i forestry-mysql mysql ... < file.sql`
# trong container không đặt LANG, máy khách mặc định về latin1). Máy chủ hiểu
# nhầm byte UTF-8 là latin1 rồi chuyển tiếp sang utf8mb4 -> chuỗi bị mã hóa hai
# lần. Đọc ra bằng kết nối utf8mb4 thì ra đúng chuỗi hỏng đang thấy.
#
# Cách dùng (chạy tại thư mục gốc dự án, trên máy chủ có container MySQL):
#   bash scripts/fix-mojibake-utf8.sh            # chỉ dò, không ghi gì (mặc định)
#   bash scripts/fix-mojibake-utf8.sh --fix      # sao lưu rồi sửa dữ liệu
#
# Biến môi trường tùy chọn:
#   MYSQL_CONTAINER=forestry-mysql   tên container MySQL
#   ONLY_TABLE=SubscriptionPlans     chỉ xử lý một bảng
#
# LƯU Ý: luôn chạy chế độ dò trước, đọc kỹ cột "truoc -> sau" rồi mới --fix.

set -euo pipefail

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; CYAN='\033[0;36m'; NC='\033[0m'
info()  { echo -e "${CYAN}[INFO]${NC} $*"; }
ok()    { echo -e "${GREEN}[OK]${NC} $*"; }
warn()  { echo -e "${YELLOW}[WARN]${NC} $*"; }
fail()  { echo -e "${RED}[LỖI]${NC} $*" >&2; exit 1; }
step()  { echo; echo -e "${CYAN}======== $* ========${NC}"; }

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR/.."

MODE="check"
[ "${1:-}" = "--fix" ] && MODE="fix"
[ -n "${1:-}" ] && [ "$MODE" != "fix" ] && fail "Tham số không hợp lệ: $1 (chỉ nhận --fix)"

MYSQL_CONTAINER="${MYSQL_CONTAINER:-forestry-mysql}"
ONLY_TABLE="${ONLY_TABLE:-}"

# ---------------------------------------------------------------- tiền kiểm tra
step "1/4 Kiểm tra môi trường"

[ -f .env ] || fail "Không thấy .env tại $(pwd)"
command -v docker >/dev/null 2>&1 || fail "Chưa có docker"
docker inspect "$MYSQL_CONTAINER" >/dev/null 2>&1 \
    || fail "Không thấy container '$MYSQL_CONTAINER' (đặt MYSQL_CONTAINER=... nếu tên khác)"

DB_PASSWORD="$(grep -hE '^DB_PASSWORD=' .env | head -1 | cut -d= -f2-)"
DB_NAME="$(grep -hE '^DB_NAME=' .env | head -1 | cut -d= -f2- | tr -d '[:space:]')"
[ -n "$DB_PASSWORD" ] || fail "DB_PASSWORD rỗng trong .env"
[ -n "$DB_NAME" ]     || fail "DB_NAME rỗng trong .env"
ok "Container $MYSQL_CONTAINER, database $DB_NAME, chế độ: $MODE"

# --default-character-set=utf8mb4 là bắt buộc, nếu không chính script này lại
# đọc/ghi bằng latin1 và làm hỏng thêm một lần nữa.
mysql_run() {
    docker exec -i -e MYSQL_PWD="$DB_PASSWORD" "$MYSQL_CONTAINER" \
        mysql --default-character-set=utf8mb4 -u root "$DB_NAME" "$@"
}

mysql_run -e "SELECT 1;" >/dev/null 2>&1 || fail "Không đăng nhập được MySQL bằng DB_PASSWORD trong .env"

# Mẫu nhận dạng: một ký tự dẫn của chuỗi UTF-8 bị đọc nhầm thành latin1
# (Ã, Â, Ä, Å, Æ, á») kèm ngay sau là ký tự trong dải U+0080–U+00BF.
# Tiếng Việt viết đúng không bao giờ sinh ra các cặp này.
PATTERN='Ã[\\x{80}-\\x{BF}]|Â[\\x{80}-\\x{BF}]|Ä[\\x{80}-\\x{BF}]|Å[\\x{80}-\\x{BF}]|Æ[\\x{80}-\\x{BF}]|á[\\x{BA}\\x{BB}]'

# Biểu thức phục hồi: lấy lại đúng byte gốc rồi diễn giải là utf8mb4.
fix_expr() { echo "CONVERT(BINARY(CONVERT(\`$1\` USING latin1)) USING utf8mb4)"; }

# ---------------------------------------------------------------- dò
step "2/4 Dò các cột chữ có dấu hiệu mã hóa hai lần"

TABLE_FILTER=""
[ -n "$ONLY_TABLE" ] && TABLE_FILTER="AND TABLE_NAME = '$ONLY_TABLE'"

COLUMNS="$(mysql_run -N -B -e "
    SELECT CONCAT(TABLE_NAME, '\t', COLUMN_NAME)
    FROM information_schema.COLUMNS
    WHERE TABLE_SCHEMA = '$DB_NAME'
      AND DATA_TYPE IN ('char','varchar','text','tinytext','mediumtext','longtext','json')
      $TABLE_FILTER
    ORDER BY TABLE_NAME, ORDINAL_POSITION;
")"

[ -n "$COLUMNS" ] || fail "Không tìm thấy cột kiểu chữ nào trong $DB_NAME"

AFFECTED_FILE="$(mktemp)"
trap 'rm -f "$AFFECTED_FILE"' EXIT

while IFS=$'\t' read -r TBL COL; do
    [ -z "${TBL:-}" ] && continue
    CNT="$(mysql_run -N -B -e "
        SELECT COUNT(*) FROM \`$TBL\`
        WHERE CAST(\`$COL\` AS CHAR) REGEXP '$PATTERN';
    " 2>/dev/null || echo 0)"
    if [ "${CNT:-0}" -gt 0 ]; then
        echo -e "$TBL\t$COL\t$CNT" >> "$AFFECTED_FILE"
        warn "$TBL.$COL — $CNT hàng hỏng"
        mysql_run -e "
            SELECT LEFT(CAST(\`$COL\` AS CHAR), 60) AS 'dang luu',
                   LEFT($(fix_expr "$COL"), 60)     AS 'sau khi sua'
            FROM \`$TBL\`
            WHERE CAST(\`$COL\` AS CHAR) REGEXP '$PATTERN'
            LIMIT 3;
        " 2>/dev/null || true
    fi
done <<< "$COLUMNS"

if [ ! -s "$AFFECTED_FILE" ]; then
    ok "Không có cột nào bị mã hóa hai lần. Dữ liệu trong database đang đúng."
    echo
    info "Nếu giao diện vẫn hiện chữ hỏng thì lỗi nằm ở tầng khác (bản build cũ của"
    info "backend, hoặc proxy). Kiểm tra byte thật trả về:"
    info "  curl -s https://<ten-mien>/api/subscription/plans | hexdump -C | head"
    exit 0
fi

TOTAL_COLS="$(wc -l < "$AFFECTED_FILE")"
echo
warn "Tổng cộng $TOTAL_COLS cột bị ảnh hưởng."

if [ "$MODE" = "check" ]; then
    echo
    info "Đang ở chế độ chỉ dò, chưa ghi gì. Chạy lại với --fix để sửa:"
    info "  bash scripts/fix-mojibake-utf8.sh --fix"
    exit 0
fi

# ---------------------------------------------------------------- sao lưu
step "3/4 Sao lưu trước khi sửa"

BACKUP_DIR="backups"
mkdir -p "$BACKUP_DIR"
BACKUP_FILE="$BACKUP_DIR/${DB_NAME}_truoc-khi-sua-mojibake_$(date +%Y%m%d_%H%M%S).sql.gz"
docker exec -e MYSQL_PWD="$DB_PASSWORD" "$MYSQL_CONTAINER" \
    mysqldump --default-character-set=utf8mb4 --single-transaction --routines \
    -u root "$DB_NAME" | gzip > "$BACKUP_FILE"
[ -s "$BACKUP_FILE" ] || fail "Sao lưu thất bại, dừng lại để không mất dữ liệu"
ok "Đã sao lưu: $BACKUP_FILE ($(du -h "$BACKUP_FILE" | cut -f1))"
info "Khôi phục nếu cần: gunzip -c $BACKUP_FILE | docker exec -i $MYSQL_CONTAINER mysql --default-character-set=utf8mb4 -u root -p $DB_NAME"

# ---------------------------------------------------------------- sửa
step "4/4 Sửa dữ liệu"

while IFS=$'\t' read -r TBL COL CNT; do
    [ -z "${TBL:-}" ] && continue
    # WHERE giữ nguyên: chỉ hàng khớp mẫu mới bị ghi đè, hàng đang đúng không bị đụng tới.
    mysql_run -e "
        UPDATE \`$TBL\`
        SET \`$COL\` = $(fix_expr "$COL")
        WHERE CAST(\`$COL\` AS CHAR) REGEXP '$PATTERN';
    " || fail "Sửa $TBL.$COL thất bại — khôi phục từ $BACKUP_FILE"
    REMAIN="$(mysql_run -N -B -e "
        SELECT COUNT(*) FROM \`$TBL\` WHERE CAST(\`$COL\` AS CHAR) REGEXP '$PATTERN';
    ")"
    if [ "${REMAIN:-0}" -eq 0 ]; then
        ok "$TBL.$COL — đã sửa $CNT hàng"
    else
        warn "$TBL.$COL — còn $REMAIN hàng chưa sạch (có thể bị mã hóa ba lần, chạy lại script)"
    fi
done < "$AFFECTED_FILE"

echo
ok "Xong. Tải lại trang (Ctrl+Shift+R) để kiểm tra."
info "Để tránh tái diễn: mọi lệnh nạp SQL vào container phải kèm --default-character-set=utf8mb4"
