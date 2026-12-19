#!/usr/bin/env bash
#
# setup-admin-tunnel.sh — Mở trang quản trị ra ngoài qua Cloudflare Tunnel + Cloudflare Access.
#
# Chạy TRÊN MÁY CHỦ, tại thư mục gốc dự án:
#   bash scripts/setup-admin-tunnel.sh              # dán token ở prompt (cách nên dùng)
#
# Chỉ kiểm tra điều kiện, không cài gì:
#   bash scripts/setup-admin-tunnel.sh --check
#
# Kiểm chứng Access đã chặn thật (chạy ở ĐÂU CŨNG ĐƯỢC, không cần sudo, cron được):
#   bash scripts/setup-admin-tunnel.sh --verify admin.forestrylaw.app
#
# Gỡ tunnel, trả về trạng thái chỉ vào được bằng SSH tunnel:
#   bash scripts/setup-admin-tunnel.sh --uninstall
#
# Cổng đổi được qua biến môi trường, mặc định ADMIN_PORT=8081 và PUBLIC_PORT tự dò 80 rồi 8080.
#
# Script KHÔNG mở thêm cổng nào trên máy chủ. cloudflared chạy trên host và gọi vào
# 127.0.0.1:$ADMIN_PORT mà docker-compose.yml đã publish cho trang quản trị, nên:
#   - Security Group của EC2 không phải sửa (vẫn chỉ 22 và 80);
#   - docker-compose.yml, nginx, backend, frontend không phải sửa;
#   - cách vào bằng SSH tunnel vẫn chạy song song, dùng làm đường dự phòng.
#
# THỨ TỰ trên Cloudflare dashboard — làm đúng thứ tự này thì không có khoảnh khắc nào
# trang quản trị mở công khai (xem tai_lieu_ky_thuat/huong_dan_cloudflare_tunnel_admin.md):
#   1. Zero Trust > Settings > Authentication: bật One-time PIN
#   2. Zero Trust > Access > Applications: tạo app self-hosted cho admin.forestrylaw.app
#      (PATH ĐỂ TRỐNG), policy Allow với CHỈ "Include > Emails"; chép AUD tag
#   3. Zero Trust > Networks > Tunnels: tạo tunnel, chép token, chạy script này
#   4. Trong tunnel đó, Public hostname: admin -> forestrylaw.app -> HTTP -> 127.0.0.1:$ADMIN_PORT
#      kèm "Protect with Access" (team name + AUD tag ở bước 2)
#   5. bash scripts/setup-admin-tunnel.sh --verify admin.forestrylaw.app
#
# BẢO MẬT TOKEN. Token là bí mật: ai có nó dựng được connector cho tunnel của bạn.
# Script không in token ra và nhận nó qua prompt ẩn, nên nó KHÔNG vào ~/.bash_history.
#
# `cloudflared service install <TOKEN>` tự ghi token vào /etc/cloudflared/token (quyền 600,
# root) rồi trỏ unit vào đó bằng --token-file, nên token KHÔNG nằm trong tệp unit và
# `systemctl show cloudflared -p ExecStart` không làm lọt token. (Đã kiểm trên cloudflared
# 2026.12.0; `service install --help` ghi rõ hành vi này.)
#
# Chỗ rò rỉ KHÔNG tránh được: cloudflared chỉ nhận token dưới dạng tham số dòng lệnh, nên
# sudo ghi nguyên dòng lệnh kèm token vào /var/log/auth.log (và journald nhân bản lại).
# Truyền qua biến môi trường KHÔNG cứu được: sudo ghi cả trường ENV=, và bản cloudflared
# hiện tại không đọc TUNNEL_TOKEN. Vì vậy: cài xong thì XOAY TOKEN trên dashboard — token
# cũ trong log lập tức thành vô giá trị. Đó là cách xử lý sạch duy nhất.

set -euo pipefail

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; CYAN='\033[0;36m'; NC='\033[0m'
info()  { echo -e "${CYAN}[INFO]${NC} $*"; }
ok()    { echo -e "${GREEN}[OK]${NC} $*"; }
warn()  { echo -e "${YELLOW}[WARN]${NC} $*"; }
fail()  { echo -e "${RED}[LỖI]${NC} $*" >&2; exit 1; }
step()  { echo; echo -e "${CYAN}======== $* ========${NC}"; }

usage() {
  cat <<'USAGE'
Dùng: bash scripts/setup-admin-tunnel.sh [chế độ]

  (không tham số)        Cài connector cloudflared thành dịch vụ systemd
  --check                Chỉ kiểm tra điều kiện trên máy chủ, không cài gì
  --verify [hostname]    Kiểm chứng Cloudflare Access đã chặn thật (thuần curl, không cần sudo)
  --uninstall            Gỡ connector, trả về trạng thái chỉ vào được bằng SSH tunnel
  --force                Gỡ-cài-lại connector không hỏi lại (dùng kèm chế độ cài)
  -h, --help             In trợ giúp này

Biến môi trường:
  ADMIN_PORT       Cổng trang quản trị trên loopback của máy chủ (mặc định 8081)
  PUBLIC_PORT      Cổng trang công khai (mặc định: tự dò 80 rồi 8080)
  ADMIN_HOSTNAME   Hostname quản trị, dùng cho --verify nếu không truyền tham số
  PUBLIC_HOSTNAME  Tên miền công khai cho --verify (mặc định: bỏ nhãn đầu của ADMIN_HOSTNAME)
  CF_TUNNEL_TOKEN  Token tunnel. Chỉ dùng cho tự động hóa — token sẽ vào shell history
                   và /proc/<pid>/environ. Bình thường cứ để script hỏi ở prompt.
USAGE
}

MODE=install
FORCE=0
HOST="${ADMIN_HOSTNAME:-}"

while [ $# -gt 0 ]; do
  case "$1" in
    --check)     MODE=check ;;
    --uninstall) MODE=uninstall ;;
    --force)     FORCE=1 ;;
    --verify)
      MODE=verify
      case "${2:-}" in
        ''|--*) : ;;
        *) HOST="$2"; shift ;;
      esac
      ;;
    -h|--help)   usage; exit 0 ;;
    *)           usage >&2; fail "Tham số không hiểu: $1" ;;
  esac
  shift
done

ADMIN_PORT="${ADMIN_PORT:-8081}"
ADMIN_URL="http://127.0.0.1:${ADMIN_PORT}"
UNIT=/etc/systemd/system/cloudflared.service

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR/.."

# ================================================================ chế độ --verify
# Thuần curl: chạy được từ laptop hay từ máy chủ, không cần sudo, cắm cron được.
# Canary là /health: route này KHÔNG có guard (backend/src/app.controller.ts) và
# nginx-common.conf được include vào cả hai server block, nên nó trả 200 cho mọi
# người. Thấy 200 qua hostname quản trị tức là Access chưa chặn gì cả.

# In "<mã HTTP> <location>"; lỗi kết nối thì mã là 000.
# Thử lại tối đa 3 lần, nhưng CHỈ khi không kết nối được: một cú trượt mạng không được
# biến thành báo động giả khi chạy trong cron. Mã HTTP thật thì nhận ngay, không thử lại.
probe() {
  local headers code loc attempt
  for attempt in 1 2 3; do
    headers="$(curl -sS -o /dev/null -D - --max-time 10 "$1" 2>/dev/null | tr -d '\r')" || true
    code="$(printf '%s\n' "$headers" | awk '/^HTTP\//{c=$2} END{if (c=="") print "000"; else print c}')"
    [ "$code" != "000" ] && break
    [ "$attempt" -lt 3 ] && sleep 2
  done
  loc="$(printf '%s\n' "$headers" | awk 'tolower($1)=="location:"{print $2}' | tail -1)"
  printf '%s %s\n' "$code" "$loc"
}

VERIFY_FAILED=0
verify_fail() { echo -e "${RED}[LỖI]${NC} $*" >&2; VERIFY_FAILED=1; }

# $1 = URL phải nằm sau Cloudflare Access
assert_access() {
  local url="$1" code loc
  read -r code loc <<<"$(probe "$url")"
  case "$code" in
    200)
      verify_fail "$url trả 200 — ACCESS CHƯA CHẶN, hostname đang MỞ CÔNG KHAI."
      echo -e "       ${RED}Xóa Public hostname trên dashboard NGAY, rồi tạo Access application trước.${NC}" >&2
      ;;
    30[0-9])
      case "$loc" in
        https://*.cloudflareaccess.com/cdn-cgi/access/login/*) ok "$url -> trang đăng nhập Access ($code)" ;;
        '') verify_fail "$url trả $code nhưng không có header Location" ;;
        *)  verify_fail "$url chuyển hướng tới $loc, không phải trang Access" ;;
      esac
      ;;
    401|403) ok "$url bị chặn tại connector ($code) — 'Protect with Access' đang bật" ;;
    000)     verify_fail "$url không kết nối được (DNS chưa có, hay tunnel chưa chạy?)" ;;
    502|503|530) verify_fail "$url trả $code — tunnel/route lỗi, connector có đang chạy không?" ;;
    *)       verify_fail "$url trả $code, ngoài dự kiến" ;;
  esac
}

# $1 = URL, $2 = mã HTTP mong đợi
assert_code() {
  local url="$1" want="$2" code loc
  read -r code loc <<<"$(probe "$url")"
  if [ "$code" = "$want" ]; then ok "$url -> $code"
  else verify_fail "$url trả $code, chờ $want"; fi
}

if [ "$MODE" = verify ]; then
  [ -n "$HOST" ] || { usage >&2; fail "Thiếu hostname: --verify admin.forestrylaw.app (hoặc đặt ADMIN_HOSTNAME)"; }
  command -v curl >/dev/null 2>&1 || fail "Chưa có curl"
  PUBLIC_HOST="${PUBLIC_HOSTNAME:-${HOST#*.}}"

  step "Hostname quản trị $HOST phải nằm sau Access"
  assert_access "https://${HOST}/health"
  assert_access "https://${HOST}/admin"
  # /api phải được phủ luôn: 401/404 ở đây nghĩa là Access bị đặt theo path, không phủ API.
  assert_access "https://${HOST}/api/user"

  step "Trang công khai $PUBLIC_HOST không được đổi"
  assert_code "https://${PUBLIC_HOST}/health"   200
  assert_code "https://${PUBLIC_HOST}/admin"    404
  assert_code "https://${PUBLIC_HOST}/api/user" 404

  echo
  if [ "$VERIFY_FAILED" -eq 0 ]; then
    ok "Tất cả phép thử đều đạt."
    echo
    info "Còn một phép thử phải làm tay, không tự động được: đăng nhập bằng một email"
    info "KHÔNG có trong Access policy và xác nhận bị từ chối. Xem Zero Trust > Logs > Access."
    exit 0
  fi
  fail "Có phép thử không đạt, xem các dòng LỖI ở trên."
fi

# ================================================================ quyền root
if [ "$(id -u)" -eq 0 ]; then SUDO=""; else
  command -v sudo >/dev/null 2>&1 || fail "Cần quyền root hoặc sudo"
  SUDO="sudo"
fi

# ================================================================ chế độ --uninstall
# PHẢI nằm trước tiền kiểm tra: gỡ là đường rollback, không được phụ thuộc vào việc
# trang quản trị đang trả 200 hay thư mục hiện tại có docker-compose.yml.
if [ "$MODE" = uninstall ]; then
  step "Gỡ connector cloudflared"
  if systemctl cat cloudflared.service >/dev/null 2>&1; then
    $SUDO cloudflared service uninstall || warn "cloudflared service uninstall trả lỗi, dọn tay bên dưới"
  else
    info "Chưa có dịch vụ cloudflared"
  fi

  # Dọn tay cả khi lệnh trên lỗi: unit mồ côi vẫn còn token trong ExecStart.
  # service install còn sinh thêm cloudflared-update.service/.timer.
  $SUDO systemctl disable --now cloudflared 2>/dev/null || true
  $SUDO systemctl disable --now cloudflared-update.timer 2>/dev/null || true
  $SUDO rm -f /etc/systemd/system/cloudflared.service \
              /etc/systemd/system/cloudflared-update.service \
              /etc/systemd/system/cloudflared-update.timer
  $SUDO rm -rf /etc/systemd/system/cloudflared.service.d
  $SUDO systemctl daemon-reload
  $SUDO systemctl reset-failed cloudflared 2>/dev/null || true
  ok "Đã dọn dịch vụ cloudflared trên máy chủ"

  warn "Trên dashboard: xóa Public hostname rồi xóa Tunnel."
  warn "NÊN GIỮ lại Access application — dựng lại hostname sau này là đã có sẵn lớp chặn."
  warn "Trang quản trị giờ chỉ vào được qua SSH tunnel: ssh -N -L ${ADMIN_PORT}:127.0.0.1:${ADMIN_PORT} <server>"
  exit 0
fi

# ---------------------------------------------------------------- 1. tiền kiểm tra
step "1/4 Kiểm tra máy chủ và cổng quản trị"

command -v systemctl >/dev/null 2>&1 || fail "Không thấy systemd; dùng cách chạy cloudflared trong docker (xem tài liệu)"
command -v curl >/dev/null 2>&1 || fail "Chưa có curl"
[ -f docker-compose.yml ] || warn "Không thấy docker-compose.yml tại $(pwd) — cài connector vẫn được, chỉ là không kiểm chứng được cấu hình"

# Cổng quản trị phải nghe, và phải CHỈ nghe trên loopback.
if command -v ss >/dev/null 2>&1; then
  ADMIN_BINDS="$(ss -ltnH 2>/dev/null | awk '{print $4}' | grep -E ":${ADMIN_PORT}\$" || true)"
  if [ -z "$ADMIN_BINDS" ]; then
    warn "Không thấy cổng ${ADMIN_PORT} trong danh sách cổng đang nghe"
    warn "Kiểm tra: docker compose ps frontend; và dòng \"127.0.0.1:${ADMIN_PORT}:${ADMIN_PORT}\" trong docker-compose.yml"
  else
    NON_LOOPBACK="$(printf '%s\n' "$ADMIN_BINDS" | grep -vE '^(127\.0\.0\.1|\[::1\])' || true)"
    if [ -n "$NON_LOOPBACK" ]; then
      echo "$NON_LOOPBACK" >&2
      fail "Cổng quản trị ${ADMIN_PORT} đang nghe ngoài loopback (xem trên). Trang quản trị đang phơi ra NIC của máy chủ — sửa docker-compose.yml về \"127.0.0.1:${ADMIN_PORT}:${ADMIN_PORT}\" trước khi dựng tunnel."
    fi
    ok "Cổng ${ADMIN_PORT} chỉ nghe trên loopback"
  fi
fi

# Không dùng -f: cần đọc mã HTTP cả khi 4xx. Lỗi kết nối thì curl tự ghi 000.
http_code() { curl -s -o /dev/null -w '%{http_code}' --max-time 5 "$1" 2>/dev/null || true; }

ADMIN_CODE="$(http_code "${ADMIN_URL}/admin")"
[ "$ADMIN_CODE" = "200" ] || fail "GET ${ADMIN_URL}/admin trả ${ADMIN_CODE:-000}, chờ 200. Chạy 'docker compose up -d frontend', hoặc đặt ADMIN_PORT nếu máy chủ dùng cổng khác"
ok "Trang quản trị trả 200 tại ${ADMIN_URL}/admin"

# Cổng công khai: mặc định dò 80 rồi 8080, vì cấu hình trên máy chủ có thể khác repo.
if [ -n "${PUBLIC_PORT:-}" ]; then
  PUBLIC_PORTS="$PUBLIC_PORT"
else
  PUBLIC_PORTS="80 8080"
fi
PUBLIC_FOUND=""
for port in $PUBLIC_PORTS; do
  code="$(http_code "http://127.0.0.1:${port}/admin")"
  [ "$code" = "000" ] && continue
  PUBLIC_FOUND="$port"
  if [ "$code" = "404" ]; then
    ok "Cổng công khai ${port} trả 404 cho /admin (đúng thiết kế)"
  else
    warn "GET http://127.0.0.1:${port}/admin trả ${code}, chờ 404; xem lại frontend/nginx.conf"
  fi
  break
done
[ -n "$PUBLIC_FOUND" ] || warn "Không dò được cổng công khai (đã thử: ${PUBLIC_PORTS}); đặt PUBLIC_PORT nếu máy chủ dùng cổng khác"

if [ "$MODE" = check ]; then
  echo
  ok "Điều kiện đã đủ."
  info "URL phải điền vào Public hostname của dashboard: 127.0.0.1:${ADMIN_PORT}"
  info "Chạy lại không kèm --check để cài connector."
  exit 0
fi

# ---------------------------------------------------------------- 2. cài cloudflared
step "2/4 Cài cloudflared"

if command -v cloudflared >/dev/null 2>&1; then
  ok "Đã có cloudflared $(cloudflared --version 2>/dev/null | head -1)"
else
  info "Thêm kho gói của Cloudflare rồi cài cloudflared"
  $SUDO mkdir -p --mode=0755 /usr/share/keyrings
  curl -fsSL https://pkg.cloudflare.com/cloudflare-main.gpg \
    | $SUDO tee /usr/share/keyrings/cloudflare-main.gpg >/dev/null
  echo 'deb [signed-by=/usr/share/keyrings/cloudflare-main.gpg] https://pkg.cloudflare.com/cloudflared any main' \
    | $SUDO tee /etc/apt/sources.list.d/cloudflared.list >/dev/null
  # Error-Mode=any: apt-get update có thể trả 0 khi chỉ một kho lỗi; ở đây cần biết ngay.
  $SUDO apt-get update -o APT::Update::Error-Mode=any \
    -o Dir::Etc::sourcelist=/etc/apt/sources.list.d/cloudflared.list \
    -o Dir::Etc::sourceparts=- -o APT::Get::List-Cleanup=0
  $SUDO apt-get install -y cloudflared
  ok "Đã cài $(cloudflared --version 2>/dev/null | head -1)"
fi

# ---------------------------------------------------------------- 3. đăng ký connector
step "3/4 Đăng ký connector bằng token của tunnel"

TOKEN="${CF_TUNNEL_TOKEN:-}"
if [ -n "$TOKEN" ]; then
  warn "Đang lấy token từ biến môi trường CF_TUNNEL_TOKEN — cách này để token lại trong"
  warn "shell history và /proc/<pid>/environ. Bình thường cứ để script hỏi ở prompt."
else
  [ -t 0 ] || fail "Không có tty để nhập token. Đặt CF_TUNNEL_TOKEN nếu chạy tự động."
  echo "Dán token của tunnel (Zero Trust > Networks > Tunnels > tunnel của bạn > Install connector)."
  echo "Ký tự nhập vào không hiện ra màn hình."
  read -rsp "CF_TUNNEL_TOKEN: " TOKEN; echo
fi

# Copy-paste hay kèm \r, \n hoặc space; cloudflared sẽ báo lỗi khó hiểu.
TOKEN="${TOKEN//[$'\t\r\n ']/}"
[ -n "$TOKEN" ] || fail "Không có token, dừng"
case "$TOKEN" in
  eyJ*) : ;;
  *) warn "Token thường bắt đầu bằng 'eyJ'; kiểm tra lại đã chép đúng chuỗi chưa" ;;
esac

if systemctl cat cloudflared.service >/dev/null 2>&1; then
  warn "Đã có dịch vụ cloudflared trên máy này; cài lại sẽ trỏ connector sang tunnel của token mới."
  if [ "$FORCE" -eq 0 ]; then
    [ -t 0 ] || fail "Đã có dịch vụ cloudflared. Chạy lại kèm --force để gỡ và cài lại."
    read -r -p "Gỡ dịch vụ hiện có rồi cài lại? [y/N] " answer
    case "$answer" in [yY]|[yY][eE][sS]) : ;; *) fail "Dừng theo yêu cầu" ;; esac
  fi
  $SUDO cloudflared service uninstall || true
  $SUDO rm -f "$UNIT"
  $SUDO systemctl daemon-reload
fi

# cloudflared chỉ nhận token dưới dạng tham số (xem `cloudflared service install --help`),
# nên sudo sẽ ghi dòng lệnh kèm token vào /var/log/auth.log. Không có đường nào tránh:
# truyền qua biến môi trường thì sudo ghi cả trường ENV=, mà bản hiện tại cũng không đọc
# TUNNEL_TOKEN. Cách xử lý sạch là xoay token sau khi cài (nhắc lại ở cuối script).
warn "sudo sẽ ghi token vào /var/log/auth.log và journald — cloudflared không có đường nào khác."
warn "Cài xong hãy XOAY TOKEN trên dashboard; script sẽ nhắc lại ở cuối."
$SUDO cloudflared service install "$TOKEN"
unset TOKEN
ok "Đã đăng ký connector"

for unit_file in "$UNIT" /etc/systemd/system/cloudflared-update.service /etc/systemd/system/cloudflared-update.timer; do
  if [ -f "$unit_file" ]; then $SUDO chmod 600 "$unit_file"; fi
done
[ -f "$UNIT" ] || warn "Không thấy $UNIT; kiểm tra tay các tệp unit của cloudflared"

# Token thật nằm ở đây, không nằm trong unit. cloudflared đặt 600 nhưng cứ kiểm cho chắc.
TOKEN_FILE=/etc/cloudflared/token
if $SUDO test -f "$TOKEN_FILE"; then
  TOKEN_MODE="$($SUDO stat -c '%a %U:%G' "$TOKEN_FILE" 2>/dev/null || echo '?')"
  case "$TOKEN_MODE" in
    "600 root:root") ok "$TOKEN_FILE đúng quyền 600 root:root" ;;
    *) $SUDO chown root:root "$TOKEN_FILE"; $SUDO chmod 600 "$TOKEN_FILE"
       warn "$TOKEN_FILE đang là '$TOKEN_MODE'; đã đặt lại về 600 root:root" ;;
  esac
else
  warn "Không thấy $TOKEN_FILE — bản cloudflared này lưu token ở chỗ khác, kiểm tra tay"
fi
$SUDO systemctl daemon-reload
$SUDO systemctl enable --now cloudflared

# ---------------------------------------------------------------- 4. kiểm tra lại
step "4/4 Kiểm tra connector"

# systemctl is-active một mình không đủ: token sai thì unit ở activating (auto-restart)
# và kết quả đọc sau vài giây là ngẫu nhiên. Bằng chứng thật là dòng log đăng ký.
REGISTERED=0
for _ in $(seq 1 15); do
  LOG="$($SUDO journalctl -u cloudflared --since "-3 min" --no-pager 2>/dev/null || true)"
  if printf '%s\n' "$LOG" | grep -q "Registered tunnel connection"; then
    REGISTERED=1; break
  fi
  if printf '%s\n' "$LOG" | grep -qiE "invalid tunnel (token|secret)|Couldn't connect to tunnel|token is invalid|Unauthorized"; then
    break
  fi
  sleep 2
done

if [ "$REGISTERED" -eq 1 ]; then
  ok "Connector đã đăng ký được với Cloudflare"
else
  echo
  $SUDO journalctl -u cloudflared -n 40 --no-pager || true
  fail "Không thấy 'Registered tunnel connection' sau 30 giây. Token sai, hết hạn, hoặc tunnel đã bị xóa — xem log ở trên."
fi

systemctl is-active --quiet cloudflared || warn "Dịch vụ không ở trạng thái active, xem 'systemctl status cloudflared'"

echo
ok "Xong phần trên máy chủ."
cat <<EOF

  Còn mấy việc trên Cloudflare dashboard. Làm ĐÚNG THỨ TỰ này, nếu không sẽ có một
  khoảng thời gian trang quản trị mở công khai cho cả Internet:

  1) Zero Trust > Access > Applications > Add an application > Self-hosted
       Application domain : admin.forestrylaw.app   (ĐỂ TRỐNG phần path!)
       Session duration   : 24 hours
       Identity providers : chỉ One-time PIN
                            (bật ở Settings > Authentication > Login methods nếu chưa có)
       Policy: Action Allow, CHỈ dùng "Include > Emails" với email từng thành viên.

       ĐỪNG thêm "Include > IP ranges": Include là "hoặc", thêm vào là ai ở đúng IP
       vào được mà KHÔNG CẦN mã OTP. Muốn bắt buộc cả hai thì để IP ở "Require".

       Xong thì mở app vừa tạo > tab Overview > chép Application Audience (AUD) Tag.

  2) Zero Trust > Networks > Tunnels > <tunnel của bạn>
     Tab thêm hostname công khai ("Public hostname" hoặc "Published application routes"):
       Subdomain : admin
       Domain    : forestrylaw.app
       Type      : HTTP
       URL       : 127.0.0.1:${ADMIN_PORT}
     Rồi Additional application settings > Access > Protect with Access:
       điền team name + AUD tag ở bước 1.
     (DNS CNAME được tạo tự động, không phải tự thêm bản ghi.)

     "Protect with Access" làm cloudflared tự verify JWT của Access trên máy chủ, nên
     dù Access application bị xóa hay policy sai thì hostname vẫn KHÔNG mở ra Internet.

  3) Kiểm chứng:
       bash scripts/setup-admin-tunnel.sh --verify admin.forestrylaw.app
     rồi thử đăng nhập bằng một email KHÔNG có trong policy, phải bị từ chối.

  4) XOAY TOKEN. Token vừa dùng đã bị sudo ghi vào /var/log/auth.log và journald.
     Zero Trust > Networks > Tunnels > <tunnel> > Configure > refresh token, rồi chạy lại
     script này với token mới. Xoay xong thì chuỗi trong log thành vô giá trị.
     Kiểm tra còn sót: sudo grep -c eyJ /var/log/auth.log

  Cổng ${ADMIN_PORT} vẫn chỉ nghe trên 127.0.0.1, Security Group không đổi. Đường dự phòng
  khi Cloudflare hỏng:  ssh -N -L ${ADMIN_PORT}:127.0.0.1:${ADMIN_PORT} <server>
EOF
