#!/usr/bin/env bash
# ============================================================================
#  diagnose-sepay-502.sh — Chẩn đoán lỗi trang thanh toán SePay (sandbox)
#
#  Triệu chứng gốc (console trình duyệt):
#    FORESTRY93579020261209:1  Failed to load resource: ... status of 502
#    => Request thật đang lỗi là:  GET /api/payment/order/<ORDER_CODE>
#       (PaymentModal.jsx poll 2.5s/lần) -> nginx (frontend) -> backend:3001
#    502 = nginx (hoặc Cloudflare) KHÔNG nhận được phản hồi hợp lệ từ backend.
#
#  Script này CHỈ ĐỌC, không sửa, không restart gì cả.
#
#  Cách dùng trên server:
#    chmod +x scripts/diagnose-sepay-502.sh
#    ./scripts/diagnose-sepay-502.sh
#    ./scripts/diagnose-sepay-502.sh -o FORESTRY93579020261209 -d forestrylaw.app
#
#  Tham số:
#    -o, --order CODE     Mã đơn hàng cần soi (mặc định: lấy đơn mới nhất trong DB)
#    -d, --domain HOST    Domain công khai (mặc định: lấy từ backend/.env FRONTEND_URL)
#    -p, --project DIR    Thư mục dự án (mặc định: thư mục cha của script)
#    -n, --no-public      Bỏ qua phần gọi ra domain công khai
#    -h, --help
# ============================================================================
set -uo pipefail

# ---------- tham số ----------
SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
ORDER_CODE=""
DOMAIN=""
SKIP_PUBLIC=0

while [ $# -gt 0 ]; do
  case "$1" in
    -o|--order)   ORDER_CODE="${2:-}"; shift 2 ;;
    -d|--domain)  DOMAIN="${2:-}"; shift 2 ;;
    -p|--project) PROJECT_DIR="${2:-}"; shift 2 ;;
    -n|--no-public) SKIP_PUBLIC=1; shift ;;
    -h|--help)    sed -n '2,30p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) echo "Tham số lạ: $1 (dùng -h để xem hướng dẫn)"; exit 2 ;;
  esac
done

# ---------- màu & helper ----------
if [ -t 1 ]; then
  C_R=$'\033[31m'; C_G=$'\033[32m'; C_Y=$'\033[33m'; C_B=$'\033[36m'; C_D=$'\033[2m'; C_0=$'\033[0m'
else
  C_R=""; C_G=""; C_Y=""; C_B=""; C_D=""; C_0=""
fi

FAILS=(); WARNS=()
sec()  { printf '\n%s===== %s =====%s\n' "$C_B" "$*" "$C_0"; }
ok()   { printf '  %s[ OK ]%s %s\n'   "$C_G" "$C_0" "$*"; }
bad()  { printf '  %s[FAIL]%s %s\n'   "$C_R" "$C_0" "$*"; FAILS+=("$*"); }
warn() { printf '  %s[WARN]%s %s\n'   "$C_Y" "$C_0" "$*"; WARNS+=("$*"); }
info() { printf '  %s[info]%s %s\n'   "$C_D" "$C_0" "$*"; }
raw()  { sed 's/^/        /'; }

# mã HTTP của 1 URL; trả 000 nếu không kết nối được
http_code() {
  local url="$1" tmo="${2:-10}" out
  out="$(curl -sS -o /dev/null -w '%{http_code}' --max-time "$tmo" "$url" 2>/dev/null)"
  case "$out" in ''|000) echo "000" ;; *) echo "$out" ;; esac
}

# ---------- 0. môi trường ----------
sec "0. Môi trường & công cụ"
echo "  Thời điểm chạy : $(date '+%F %T %Z')"
echo "  Host           : $(hostname)"
echo "  Thư mục dự án  : $PROJECT_DIR"

DOCKER="docker"
if ! docker ps >/dev/null 2>&1; then
  if sudo -n docker ps >/dev/null 2>&1; then
    DOCKER="sudo docker"; info "Dùng 'sudo docker' (user hiện tại không thuộc nhóm docker)"
  else
    bad "Không gọi được 'docker ps'. Hãy chạy lại script bằng sudo."
    DOCKER="docker"
  fi
fi
command -v curl >/dev/null 2>&1 || bad "Thiếu lệnh 'curl' trên host (apt-get install -y curl)"
command -v ss   >/dev/null 2>&1 || info "Không có 'ss' -> bỏ qua phần liệt kê cổng đang lắng nghe"

ENV_FILE="$PROJECT_DIR/backend/.env"
if [ -f "$ENV_FILE" ]; then
  ok "Tìm thấy backend/.env"
else
  bad "Không có $ENV_FILE -> backend sẽ chạy với cấu hình SePay mặc định (SP_TEST_*)"
fi

# đọc 1 biến trong .env (không source để tránh chạy mã lạ)
envget() {
  [ -f "$ENV_FILE" ] || return 0
  grep -E "^[[:space:]]*$1[[:space:]]*=" "$ENV_FILE" 2>/dev/null | tail -1 \
    | sed -E "s/^[[:space:]]*$1[[:space:]]*=[[:space:]]*//; s/^\"(.*)\"$/\1/; s/^'(.*)'$/\1/; s/[[:space:]]+$//"
}
mask() { local v="${1:-}"; local n=${#v}; [ "$n" -le 6 ] && { echo "***"; return; }; echo "${v:0:4}…${v: -2} (${n} ký tự)"; }

BE=forestry-backend
FE=forestry-frontend
DB=forestry-mysql

# FRONTEND_URL: ưu tiên giá trị THẬT trong container (compose có thể override .env)
FRONTEND_URL="$($DOCKER exec "$BE" sh -c 'printenv FRONTEND_URL' 2>/dev/null | tr -d '\r')"
FRONTEND_URL_FILE="$(envget FRONTEND_URL)"
if [ -n "$FRONTEND_URL" ]; then
  info "FRONTEND_URL trong container = $FRONTEND_URL (giá trị có hiệu lực)"
  [ -n "$FRONTEND_URL_FILE" ] && [ "$FRONTEND_URL_FILE" != "$FRONTEND_URL" ] && \
    info "backend/.env ghi $FRONTEND_URL_FILE nhưng bị compose override -> không phải lỗi"
else
  FRONTEND_URL="$FRONTEND_URL_FILE"
fi
if [ -z "$DOMAIN" ] && [ -n "$FRONTEND_URL" ]; then
  DOMAIN="$(echo "$FRONTEND_URL" | sed -E 's#^https?://##; s#/.*$##; s#:[0-9]+$##')"
fi
case "$DOMAIN" in
  localhost|127.0.0.1|0.0.0.0|"") DOMAIN="" ;;
esac
[ -n "$DOMAIN" ] && echo "  Domain kiểm tra: $DOMAIN" || info "Chưa biết domain -> dùng -d <domain> để kiểm tra đường công khai"

# Cổng host mà container nginx thực sự publish (server có thể dùng 80 thay vì 8080)
FE_PORT="$($DOCKER port "$FE" 80/tcp 2>/dev/null | head -1 | sed -E 's/.*:([0-9]+)$/\1/')"
if [ -z "$FE_PORT" ]; then
  for cand in 8080 80; do
    if curl -sS -o /dev/null --max-time 4 "http://127.0.0.1:$cand/" 2>/dev/null; then FE_PORT="$cand"; break; fi
  done
fi
FE_PORT="${FE_PORT:-8080}"
NGX="http://127.0.0.1:$FE_PORT"
echo "  Nginx (frontend) trên host: $NGX  [tự phát hiện từ 'docker port $FE 80']"

# ---------- 1. container ----------
sec "1. Trạng thái container"
$DOCKER ps -a --filter "name=forestry-" --filter "name=milvus-" \
  --format '  {{.Names}}\t{{.State}}\t{{.Status}}\t{{.Image}}' 2>/dev/null | column -t -s$'\t' || true

for c in "$BE" "$FE" "$DB" forestry-redis forestry-ai-service; do
  if ! $DOCKER inspect "$c" >/dev/null 2>&1; then
    [ "$c" = "$BE" ] || [ "$c" = "$FE" ] && bad "Không tồn tại container $c" || info "Không có container $c"
    continue
  fi
  read -r st health restarts oom exitc fin < <($DOCKER inspect -f \
    '{{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}none{{end}} {{.RestartCount}} {{.State.OOMKilled}} {{.State.ExitCode}} {{.State.FinishedAt}}' "$c" 2>/dev/null)
  started="$($DOCKER inspect -f '{{.State.StartedAt}}' "$c" 2>/dev/null | cut -c1-19 | tr 'T' ' ')"
  line="$c: status=$st health=$health restarts=$restarts oomkilled=$oom exit=$exitc started=$started(UTC)"
  if [ "$st" != "running" ]; then
    bad "$line  (lần dừng gần nhất: $fin)"
  elif [ "$oom" = "true" ]; then
    bad "$line  -> container ĐÃ TỪNG BỊ KILL VÌ HẾT RAM (nguyên nhân 502 rất điển hình)"
  elif [ "${restarts:-0}" -gt 0 ]; then
    warn "$line  -> đã khởi động lại ${restarts} lần, backend chết giữa lúc poll sẽ cho 502"
  elif [ "$health" = "unhealthy" ]; then
    bad "$line"
  else
    ok "$line"
  fi
done

# ---------- 2. RAM/CPU ----------
sec "2. Tài nguyên (giới hạn backend trong compose là mem_limit 384m / NODE max-old-space-size=384)"
$DOCKER stats --no-stream --format '  {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}\t{{.MemPerc}}' \
  "$BE" "$FE" "$DB" forestry-redis forestry-ai-service 2>/dev/null | column -t -s$'\t' || info "Không lấy được docker stats"
memperc="$($DOCKER stats --no-stream --format '{{.MemPerc}}' "$BE" 2>/dev/null | tr -d '% ')"
if [ -n "${memperc:-}" ]; then
  if awk "BEGIN{exit !(${memperc:-0} > 85)}"; then
    bad "Backend đang dùng ${memperc}% mem_limit -> sắp/đang bị OOM kill, gây 502 từng đợt"
  elif awk "BEGIN{exit !(${memperc:-0} > 70)}"; then
    warn "Backend đang dùng ${memperc}% mem_limit (384m) -> cần theo dõi"
  else
    ok "Backend dùng ${memperc}% mem_limit"
  fi
fi
echo "  RAM host:"; free -m 2>/dev/null | raw
if dmesg -T 2>/dev/null | grep -iE "killed process|out of memory" | tail -5 | grep -q .; then
  warn "Kernel log có dấu vết OOM:"
  dmesg -T 2>/dev/null | grep -iE "killed process|out of memory" | tail -5 | raw
fi

# ---------- 3. backend trực tiếp ----------
sec "3. Gọi backend trực tiếp trên host (http://127.0.0.1:3001)"
for u in "http://127.0.0.1:3001/health" "http://127.0.0.1:3001/"; do
  code="$(http_code "$u" 8)"
  case "$code" in
    200|204|404) ok "$u -> HTTP $code" ;;
    000) bad "$u -> không kết nối được (backend không lắng nghe 3001 / đã chết)" ;;
    *)   warn "$u -> HTTP $code" ;;
  esac
done
info "Nội dung /health:"; curl -sS --max-time 8 http://127.0.0.1:3001/health 2>/dev/null | head -c 600 | raw; echo

# ---------- 4. nginx -> backend trong mạng docker ----------
sec "4. Từ container nginx (frontend) gọi sang upstream http://backend:3001"
if $DOCKER inspect "$FE" >/dev/null 2>&1; then
  echo "  DNS 'backend' trong mạng docker:"
  $DOCKER exec "$FE" sh -c 'getent hosts backend 2>/dev/null || nslookup backend 2>/dev/null | tail -5' 2>/dev/null | raw \
    || bad "Container nginx KHÔNG phân giải được tên 'backend' -> nginx trả 502 ngay lập tức"
  echo "  Phản hồi HTTP từ upstream:"
  out="$($DOCKER exec "$FE" sh -c 'wget -S -T 8 -q -O /dev/null http://backend:3001/health 2>&1 | head -3' 2>/dev/null)"
  if echo "$out" | grep -qE "HTTP/1\.[01] (200|204|404)"; then
    ok "nginx -> backend:3001/health OK"; echo "$out" | raw
  else
    bad "nginx KHÔNG gọi được backend:3001 -> đây chính là nguồn 502"; echo "${out:-<không có phản hồi>}" | raw
  fi
  echo "  Cổng 3001 nhìn từ nginx container:"
  $DOCKER exec "$FE" sh -c 'wget -S -T 5 -q -O /dev/null http://backend:3001/ 2>&1 | head -1' 2>/dev/null | raw
  echo "  Cả hai container có cùng network?"
  $DOCKER inspect -f '        {{.Name}} -> {{range $k,$v := .NetworkSettings.Networks}}{{$k}} {{end}}' "$FE" "$BE" 2>/dev/null
else
  bad "Không có container $FE để kiểm tra đường nginx -> backend"
fi

# ---------- 5. đúng endpoint đang 502 ----------
sec "5. Gọi chính endpoint đang lỗi: /api/payment/order/<ORDER_CODE>"
TEST_ORDER="${ORDER_CODE:-FORESTRY00000020261209}"
info "Endpoint này có UserAuthGuard: KHÔNG kèm token thì 401 là ĐÚNG. Gặp 502 mới là lỗi."
for base in "$NGX" "http://127.0.0.1:3001"; do
  u="$base/api/payment/order/$TEST_ORDER"
  code="$(http_code "$u" 12)"
  case "$code" in
    401|403) ok "$u -> HTTP $code (định tuyến tới backend bình thường)" ;;
    502|504) bad "$u -> HTTP $code (TÁI HIỆN ĐƯỢC LỖI ở tầng $( [ "$base" = "$NGX" ] && echo nginx || echo backend ))" ;;
    000)     bad "$u -> không kết nối được" ;;
    404)     warn "$u -> 404 (route không khớp, kiểm tra global prefix 'api')" ;;
    500)     bad "$u -> 500 (lỗi trong backend, xem log mục 7)" ;;
    *)       warn "$u -> HTTP $code" ;;
  esac
done
echo "  Header đầy đủ qua nginx:"
curl -sS -D - -o /dev/null --max-time 12 "$NGX/api/payment/order/$TEST_ORDER" 2>/dev/null | head -12 | raw

if [ "$SKIP_PUBLIC" = "0" ] && [ -n "$DOMAIN" ]; then
  echo
  info "Qua domain công khai (đi qua Cloudflare nếu có):"
  for path in "/health" "/api/payment/order/$TEST_ORDER"; do
    u="https://$DOMAIN$path"
    code="$(http_code "$u" 15)"
    srv="$(curl -sS -D - -o /dev/null --max-time 15 "$u" 2>/dev/null | grep -iE '^(server|cf-ray|cf-cache-status):' | tr -d '\r' | paste -sd' ' -)"
    case "$code" in
      200|204|401|403) ok "$u -> HTTP $code   ${srv:-}" ;;
      502|504) bad "$u -> HTTP $code   ${srv:-}  (nếu header có cf-ray + server: cloudflare thì 502 do Cloudflare không tới được origin)" ;;
      000) bad "$u -> không kết nối được (DNS/tunnel/firewall)" ;;
      *) warn "$u -> HTTP $code   ${srv:-}" ;;
    esac
  done
fi

# ---------- 6. log nginx ----------
sec "6. Log nginx (frontend) — các dòng 502/upstream 2 giờ gần đây"
if $DOCKER inspect "$FE" >/dev/null 2>&1; then
  n="$($DOCKER logs "$FE" --since 2h 2>&1 | grep -cE '" 502 | 504 |upstream|no live upstreams|Connection refused|timed out' || true)"
  if [ "${n:-0}" -gt 0 ]; then
    bad "Có ${n} dòng nghi vấn trong log nginx (20 dòng cuối):"
    $DOCKER logs "$FE" --since 2h 2>&1 | grep -E '" 502 | 504 |upstream|no live upstreams|Connection refused|timed out' | tail -20 | raw
  else
    ok "Không thấy 502/upstream error trong log nginx 2h gần đây"
  fi
  BE_START_EPOCH="$(date -u -d "$($DOCKER inspect -f '{{.State.StartedAt}}' "$BE" 2>/dev/null)" +%s 2>/dev/null)"
  last502="$($DOCKER logs "$FE" --since 12h 2>&1 | grep -E '" 502 ' | tail -1)"
  if [ -n "$last502" ] && [ -n "${BE_START_EPOCH:-}" ]; then
    t="$(echo "$last502" | sed -nE 's#.*\[([0-9]{2})/([A-Za-z]{3})/([0-9]{4}):([0-9:]{8}) ([+-][0-9]{4})\].*#\1 \2 \3 \4 \5#p')"
    e502="$(date -d "$t" +%s 2>/dev/null)"
    if [ -n "${e502:-}" ]; then
      echo "  Đối chiếu mốc thời gian:"
      echo "        502 cuối cùng   : $t"
      echo "        backend start   : $($DOCKER inspect -f '{{.State.StartedAt}}' "$BE" 2>/dev/null)"
      if [ "$e502" -lt "$BE_START_EPOCH" ]; then
        ok "Mọi lần 502 đều xảy ra TRƯỚC khi backend khởi động -> 502 là hệ quả của lần backend down/deploy, đã hết sau khi backend lên"
      else
        bad "Có 502 xảy ra SAU khi backend đã khởi động -> lỗi còn sống, không phải do deploy"
      fi
    fi
  fi
  echo "  Các request /api/payment gần đây (mã 2xx/304 = đã lành):"
  $DOCKER logs "$FE" --since 2h 2>&1 | grep -E '/api/payment|/hooks/sepay' | tail -15 | raw
else
  info "Bỏ qua (không có container $FE)"
fi

# ---------- 7. log backend ----------
sec "7. Log backend — lỗi & dấu vết khởi động lại"
if $DOCKER inspect "$BE" >/dev/null 2>&1; then
  echo "  Số lần 'Nest application successfully started' trong 2h (>1 = đã restart):"
  cnt="$($DOCKER logs "$BE" --since 2h 2>&1 | grep -c "successfully started" || true)"
  if [ "${cnt:-0}" -gt 1 ]; then bad "Backend đã khởi động ${cnt} lần trong 2h -> chết và restart liên tục"; else info "  = ${cnt:-0}"; fi
  echo "  Dòng lỗi nghiêm trọng:"
  $DOCKER logs "$BE" --since 2h 2>&1 \
    | grep -iE "error|exception|FATAL|heap out of memory|ECONNREFUSED|ETIMEDOUT|ENOTFOUND|unhandled" \
    | grep -viE "ErrorFilter|error-handling" | tail -25 | raw
  echo "  Dòng liên quan thanh toán / SePay:"
  $DOCKER logs "$BE" --since 6h 2>&1 | grep -iE "sepay|payment|checkout|webhook|order" | tail -25 | raw
  echo "  Log 15 dòng cuối:"
  $DOCKER logs "$BE" --tail 15 2>&1 | raw
else
  info "Bỏ qua (không có container $BE)"
fi

# ---------- 8. cấu hình SePay ----------
sec "8. Cấu hình SePay trong backend/.env"
if [ -f "$ENV_FILE" ]; then
  S_ENV="$(envget SEPAY_ENV)"; S_MID="$(envget SEPAY_MERCHANT_ID)"; S_KEY="$(envget SEPAY_SECRET_KEY)"
  S_WH="$(envget SEPAY_WEBHOOK_SECRET)"; S_WHU="$(envget SEPAY_WEBHOOK_URL)"; S_PFX="$(envget SEPAY_ORDER_PREFIX)"
  S_BANK="$(envget SEPAY_BANK_NAME)"; S_ACC="$(envget SEPAY_BANK_ACCOUNT)"
  echo "  SEPAY_ENV            = ${S_ENV:-<rỗng -> mặc định sandbox>}"
  echo "  SEPAY_MERCHANT_ID    = ${S_MID:-<rỗng>}"
  echo "  SEPAY_SECRET_KEY     = $(mask "${S_KEY:-}")"
  echo "  SEPAY_WEBHOOK_SECRET = $(mask "${S_WH:-}")"
  echo "  SEPAY_WEBHOOK_URL    = ${S_WHU:-<rỗng>}"
  echo "  SEPAY_ORDER_PREFIX   = ${S_PFX:-<rỗng -> mặc định HGHGI>}"
  echo "  SEPAY_BANK_NAME/ACC  = ${S_BANK:-<rỗng>} / ${S_ACC:-<rỗng>}"
  echo "  FRONTEND_URL         = ${FRONTEND_URL:-<rỗng>}"

  [ "${S_ENV:-sandbox}" = "sandbox" ] && ok "Đang ở chế độ sandbox (đúng như mô tả)" || warn "SEPAY_ENV=${S_ENV} (không phải sandbox)"
  [ -z "${S_MID:-}" ] || [ "${S_MID}" = "SP_TEST_MERCHANT_ID" ] && warn "SEPAY_MERCHANT_ID còn là giá trị mẫu -> SePay sẽ từ chối phiên thanh toán" || ok "Có SEPAY_MERCHANT_ID riêng"
  [ -z "${S_KEY:-}" ] || [ "${S_KEY}" = "SP_TEST_MERCHANT_SECRET_KEY" ] && warn "SEPAY_SECRET_KEY còn là giá trị mẫu" || ok "Có SEPAY_SECRET_KEY riêng"
  case "${S_ENV:-sandbox}|${S_MID:-}" in
    sandbox\|*LIVE*|sandbox\|*live*)
      warn "SEPAY_ENV=sandbox nhưng SEPAY_MERCHANT_ID có dạng LIVE ($S_MID) -> kiểm tra lại cặp merchant_id/secret_key có đúng của môi trường sandbox; sai cặp thì /payment/checkout trả 500 (không phải 502)" ;;
    production\|*TEST*|production\|*test*)
      warn "SEPAY_ENV=production nhưng SEPAY_MERCHANT_ID có dạng TEST ($S_MID) -> không khớp môi trường" ;;
  esac
  if [ -n "$DOMAIN" ] && [ -n "${S_WHU:-}" ] && ! echo "$S_WHU" | grep -q "$DOMAIN"; then
    warn "SEPAY_WEBHOOK_URL ($S_WHU) không trùng domain đang chạy ($DOMAIN) -> SePay không gọi về được, đơn treo 'pending'"
  fi
  if [ -n "$DOMAIN" ] && [ -n "${FRONTEND_URL:-}" ] && ! echo "$FRONTEND_URL" | grep -q "$DOMAIN"; then
    warn "FRONTEND_URL ($FRONTEND_URL) không trùng domain ($DOMAIN) -> success_url/cancel_url trả về sai nơi"
  fi
  echo "  Biến SEPAY_* thực tế bên trong container backend:"
  $DOCKER exec "$BE" sh -c 'env | grep -E "^SEPAY_|^FRONTEND_URL" | sed -E "s/(SECRET|KEY)=.*/\1=***/"' 2>/dev/null | sort | raw \
    || info "Không đọc được env trong container"
  echo "  Thư viện sepay-pg-node trong container:"
  $DOCKER exec "$BE" sh -c 'cat node_modules/sepay-pg-node/package.json 2>/dev/null | grep -E "\"(name|version)\"" || echo "KHÔNG TÌM THẤY module sepay-pg-node"' 2>/dev/null | raw
fi

# ---------- 9. ra ngoài tới SePay sandbox ----------
sec "9. Kết nối từ container backend ra SePay sandbox"
if $DOCKER inspect "$BE" >/dev/null 2>&1; then
  # Endpoint THẬT mà SDK dùng (client.js): https://pay-sandbox.sepay.vn/v1/checkout/init
  S_ENV_NOW="$($DOCKER exec "$BE" sh -c 'printenv SEPAY_ENV' 2>/dev/null | tr -d '\r')"
  if [ "${S_ENV_NOW:-sandbox}" = "sandbox" ]; then
    CK_HOST=pay-sandbox.sepay.vn; API_HOST=pgapi-sandbox.sepay.vn
  else
    CK_HOST=pay.sepay.vn; API_HOST=pgapi.sepay.vn
  fi
  for target in "$CK_HOST|/v1/checkout/init" "$API_HOST|/v1" "qr.sepay.vn|/img?acc=TEST&bank=BIDV&amount=1000&des=TEST"; do
    h="${target%%|*}"; pth="${target#*|}"
    res="$($DOCKER exec "$BE" node -e "
      const https=require('https');
      const t=setTimeout(()=>{console.log('TIMEOUT sau 12s');process.exit(0);},12000);
      const req=https.request({host:'$h',path:'$pth',method:'GET',headers:{'User-Agent':'health-check'}},r=>{clearTimeout(t);console.log('HTTP '+r.statusCode);process.exit(0);});
      req.on('error',e=>{clearTimeout(t);console.log('ERR '+e.code+' '+e.message);process.exit(0);});
      req.end();
    " 2>&1 | tail -1)"
    case "$res" in
      "HTTP 5"*) bad "https://$h$pth -> $res (endpoint SePay thật sự đang lỗi phía họ)" ;;
      HTTP*)     ok "https://$h$pth -> $res (cổng SePay sống; 200/302/400/405 đều chấp nhận được)" ;;
      *)         bad "https://$h$pth -> $res (backend không ra được internet / DNS lỗi)" ;;
    esac
  done
  info "Kiểm tra thêm gốc domain:"
  for host in "$CK_HOST" qr.sepay.vn; do
    res="$($DOCKER exec "$BE" node -e "
      const https=require('https');
      const t=setTimeout(()=>{console.log('TIMEOUT sau 10s');process.exit(0);},10000);
      const req=https.request({host:'$host',path:'/',method:'HEAD',headers:{'User-Agent':'health-check'}},r=>{clearTimeout(t);console.log('HTTP '+r.statusCode);process.exit(0);});
      req.on('error',e=>{clearTimeout(t);console.log('ERR '+e.code+' '+e.message);process.exit(0);});
      req.end();
    " 2>&1 | tail -1)"
    case "$res" in
      "HTTP 5"*) warn "$host -> $res (ra được internet, nhưng SePay trả 5xx; với HEAD / thì thường vô hại — cổng checkout dùng path khác)" ;;
      HTTP*) ok "$host -> $res" ;;
      *)     bad "$host -> $res (backend không ra được internet / DNS lỗi -> createCheckout sẽ 500)" ;;
    esac
  done
else
  info "Bỏ qua"
fi

# ---------- 9b. đường webhook ----------
sec "9b. Đường webhook SePay: POST /hooks/sepay-payment"
info "Gọi thử KHÔNG kèm chữ ký: backend phải trả 401/400 (từ chối ở bước kiểm chữ ký, không ghi dữ liệu)."
probe_hook() {
  local base="$1" label="$2" code
  code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 12 -X POST \
          -H 'Content-Type: application/json' --data '{}' "$base/hooks/sepay-payment" 2>/dev/null)"
  case "${code:-000}" in
    400|401|403) ok "$label -> HTTP $code (đường webhook thông, chữ ký bị từ chối như mong đợi)" ;;
    404) bad "$label -> 404 (nginx/backend không có route /hooks/sepay-payment -> SePay không xác nhận được, đơn treo pending)" ;;
    502|504) bad "$label -> HTTP $code (webhook không tới được backend)" ;;
    000) bad "$label -> không kết nối được" ;;
    200|201) warn "$label -> HTTP $code (nhận cả request không chữ ký — cần xem lại kiểm chữ ký)" ;;
    *) warn "$label -> HTTP $code" ;;
  esac
}
probe_hook "$NGX" "qua nginx nội bộ ($NGX)"
if [ "$SKIP_PUBLIC" = "0" ] && [ -n "$DOMAIN" ]; then
  probe_hook "https://$DOMAIN" "từ ngoài internet (https://$DOMAIN)"
  info "Đây là đường SePay dùng để xác nhận thanh toán. Không thông thì đơn mãi ở trạng thái pending."
fi

# ---------- 10. đơn hàng trong DB ----------
sec "10. Đơn hàng trong MySQL (bảng SubscriptionOrders)"
DB_USER="$(envget DB_USER)"; DB_PASSWORD="$(envget DB_PASSWORD)"; DB_NAME="$(envget DB_NAME)"
DB_USER="${DB_USER:-root}"; DB_NAME="${DB_NAME:-ForestryLawDB}"
if $DOCKER inspect "$DB" >/dev/null 2>&1 && [ -n "${DB_PASSWORD:-}" ]; then
  mysqlq() { $DOCKER exec -e MYSQL_PWD="$DB_PASSWORD" "$DB" mysql -u"$DB_USER" -D"$DB_NAME" --table -e "$1" 2>&1 | grep -v "Using a password"; }
  echo "  10 đơn mới nhất:"
  mysqlq "SELECT orderCode, userId, planCode, amount, paymentStatus, createdAt FROM SubscriptionOrders ORDER BY createdAt DESC LIMIT 10;" | raw
  if [ -n "$ORDER_CODE" ]; then
    echo "  Chi tiết đơn $ORDER_CODE:"
    mysqlq "SELECT * FROM SubscriptionOrders WHERE orderCode='$ORDER_CODE'\\G" | raw
  fi
  echo "  Số đơn pending quá 30 phút (webhook chưa về):"
  mysqlq "SELECT COUNT(*) AS pending_qua_30p FROM SubscriptionOrders WHERE paymentStatus='pending' AND createdAt < NOW() - INTERVAL 30 MINUTE;" | raw
else
  info "Bỏ qua (không có container $DB hoặc không đọc được DB_PASSWORD trong .env)"
fi

# ---------- 11. CSP & lớp proxy phía trước ----------
sec "11. CSP đang được phục vụ & lớp proxy phía trước"
csp="$(curl -sS --max-time 10 "$NGX/index.html" 2>/dev/null | grep -o 'content="[^"]*Content-Security[^"]*"' | head -1)"
csp="${csp:-$(curl -sS --max-time 10 "$NGX/" 2>/dev/null | grep -o "Content-Security-Policy[^>]*" | head -1)}"
if [ -n "$csp" ]; then
  echo "$csp" | head -c 700 | raw; echo
  if echo "$csp" | grep -q "cloudflareinsights"; then
    ok "CSP đã cho phép static.cloudflareinsights.com"
  else
    warn "CSP chưa có static.cloudflareinsights.com -> log 'beacon.min.js violates CSP' (chỉ chặn analytics của Cloudflare, KHÔNG gây 502)"
  fi
  echo "$csp" | grep -q "sepay.vn" && ok "CSP đã cho phép *.sepay.vn và pay-sandbox.sepay.vn" || bad "CSP thiếu domain sepay.vn"
else
  warn "Không đọc được CSP từ trang đang phục vụ tại $NGX"
fi
echo "  Cổng đang lắng nghe (80/443/3001/8080):"
ss -ltnp 2>/dev/null | grep -E ':(80|443|3001|8080) ' | raw || info "không lấy được"
echo "  Tiến trình/dịch vụ proxy phía trước:"
pgrep -a -f "cloudflared|caddy|haproxy" 2>/dev/null | raw || info "không thấy cloudflared/caddy/haproxy"
systemctl is-active nginx 2>/dev/null | sed 's/^/        nginx host: /' || true

# ---------- tổng kết ----------
sec "TỔNG KẾT"
if [ "${#FAILS[@]}" -eq 0 ] && [ "${#WARNS[@]}" -eq 0 ]; then
  echo "  Không phát hiện lỗi nào ở thời điểm chạy script."
  echo "  502 có thể chỉ xuất hiện từng đợt (backend bị OOM kill rồi tự restart)."
  echo "  Hãy mở lại trang thanh toán cho lỗi tái hiện, rồi chạy ngay script này lần nữa."
else
  if [ "${#FAILS[@]}" -gt 0 ]; then
    printf '  %sLỗi (%d):%s\n' "$C_R" "${#FAILS[@]}" "$C_0"
    for f in "${FAILS[@]}"; do echo "    - $f"; done
  fi
  if [ "${#WARNS[@]}" -gt 0 ]; then
    printf '  %sCảnh báo (%d):%s\n' "$C_Y" "${#WARNS[@]}" "$C_0"
    for w in "${WARNS[@]}"; do echo "    - $w"; done
  fi
fi

cat <<'TXT'

  Đọc kết quả theo thứ tự:
   1) Mục 3/4 fail  -> backend chết hoặc nginx không tới được backend:3001  => 502 ở nginx.
      Xem tiếp mục 1 (oomkilled/restarts) và mục 2 (mem_limit 384m của backend).
   2) Mục 3/4 OK nhưng mục 5 qua domain vẫn 502 (header có cf-ray)
      -> 502 do Cloudflare/tunnel, không phải do ứng dụng.
   3) Mục 5 trả 401 ở cả hai cổng -> đường đi đã lành, 502 lúc trước là sự cố nhất thời.
   4) Mục 9 fail -> backend không ra được internet, /payment/checkout sẽ 500 (khác 502).
   5) Dòng 'beacon.min.js violates CSP' là của Cloudflare Insights, vô hại với thanh toán.

  Lệnh theo dõi khi tái hiện lỗi (chạy song song 2 cửa sổ):
    docker logs -f forestry-backend
    docker logs -f forestry-frontend | grep -E ' 502 |upstream'
TXT
echo
