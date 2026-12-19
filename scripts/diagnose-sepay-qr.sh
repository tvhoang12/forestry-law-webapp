#!/usr/bin/env bash
# ============================================================================
#  diagnose-sepay-qr.sh — Vì sao trang không hiện mã QR SePay
#
#  Mã QR đến từ ĐÂU (không phải từ webhook):
#    POST /api/payment/checkout  -> backend trả { orderCode, qrCodeUrl, bankInfo, ... }
#    PricingPlans.jsx mở PaymentModal, modal đặt <img src={qrCodeUrl}>
#    qrCodeUrl = https://qr.sepay.vn/img?acc=<SEPAY_BANK_ACCOUNT>&bank=<SEPAY_BANK_NAME>
#                 &amount=<giá>&des=<orderCode>
#    Webhook /hooks/sepay-payment CHỈ dùng để đổi trạng thái đơn sang 'completed'.
#    => Không có QR nghĩa là /api/payment/checkout không trả được dữ liệu cho trình duyệt.
#
#  LƯU Ý: services/api.js huỷ mọi request sau 3.5 GIÂY (AbortController).
#         Checkout chậm hơn 3.5s -> trình duyệt bỏ request -> modal không có dữ liệu
#         -> KHÔNG CÓ QR, trong khi nginx chỉ ghi mã 499 và backend không báo lỗi gì.
#
#  Mặc định script CHỈ ĐỌC. Chỉ khi bạn tự thêm --token thì nó mới gọi checkout thật
#  (việc này TẠO MỘT ĐƠN pending THẬT trong DB; không có tiền nào bị chuyển).
#
#  Cách dùng:
#    ./scripts/diagnose-sepay-qr.sh                 # kiểm tra cấu hình + ảnh QR + độ trễ
#    ./scripts/diagnose-sepay-qr.sh --watch         # theo dõi log trực tiếp trong lúc bạn bấm mua
#    ./scripts/diagnose-sepay-qr.sh --token <JWT>   # tái hiện checkout thật, xem JSON trả về
#      (lấy JWT: mở trang web, F12 > Console > localStorage.getItem('token'))
#    Thêm --plan pro|max để chọn gói (mặc định pro)
# ============================================================================
set -uo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"
TOKEN=""; PLAN="pro"; WATCH=0; USER_ID=""

while [ $# -gt 0 ]; do
  case "$1" in
    -t|--token) TOKEN="${2:-}"; shift 2 ;;
    -u|--user)  USER_ID="${2:-}"; shift 2 ;;
    --plan)     PLAN="${2:-pro}"; shift 2 ;;
    -w|--watch) WATCH=1; shift ;;
    -h|--help)  sed -n '2,32p' "${BASH_SOURCE[0]}"; exit 0 ;;
    *) echo "Tham số lạ: $1"; exit 2 ;;
  esac
done

if [ -t 1 ]; then C_R=$'\033[31m'; C_G=$'\033[32m'; C_Y=$'\033[33m'; C_B=$'\033[36m'; C_D=$'\033[2m'; C_0=$'\033[0m'
else C_R=""; C_G=""; C_Y=""; C_B=""; C_D=""; C_0=""; fi
FAILS=(); WARNS=()
sec()  { printf '\n%s===== %s =====%s\n' "$C_B" "$*" "$C_0"; }
ok()   { printf '  %s[ OK ]%s %s\n' "$C_G" "$C_0" "$*"; }
bad()  { printf '  %s[FAIL]%s %s\n' "$C_R" "$C_0" "$*"; FAILS+=("$*"); }
warn() { printf '  %s[WARN]%s %s\n' "$C_Y" "$C_0" "$*"; WARNS+=("$*"); }
info() { printf '  %s[info]%s %s\n' "$C_D" "$C_0" "$*"; }
raw()  { sed 's/^/        /'; }

DOCKER="docker"
docker ps >/dev/null 2>&1 || { sudo -n docker ps >/dev/null 2>&1 && DOCKER="sudo docker" || { echo "Không gọi được docker; chạy bằng sudo."; }; }
BE=forestry-backend; FE=forestry-frontend

FE_PORT="$($DOCKER port "$FE" 80/tcp 2>/dev/null | head -1 | sed -E 's/.*:([0-9]+)$/\1/')"
if [ -z "$FE_PORT" ]; then for c in 8080 80; do curl -sS -o /dev/null --max-time 4 "http://127.0.0.1:$c/" 2>/dev/null && { FE_PORT=$c; break; }; done; fi
NGX="http://127.0.0.1:${FE_PORT:-80}"

beenv() { $DOCKER exec "$BE" sh -c "printenv $1" 2>/dev/null | tr -d '\r'; }

sec "0. Bối cảnh"
echo "  Thời điểm : $(date '+%F %T %Z')"
echo "  Nginx host: $NGX"
FE_STARTED="$($DOCKER inspect -f '{{.State.StartedAt}}' "$FE" 2>/dev/null)"
echo "  Container frontend khởi động: ${FE_STARTED:-?}"
info "Mỗi lần dựng lại container frontend là access log nginx bị xoá sạch -> muốn bắt lỗi phải dùng --watch"

# ---------- 1. biến tạo QR ----------
sec "1. Các biến dựng nên URL ảnh QR (đọc trong container backend)"
ACC="$(beenv SEPAY_BANK_ACCOUNT)"; BANK="$(beenv SEPAY_BANK_NAME)"; ACCNAME="$(beenv SEPAY_ACCOUNT_NAME)"
printf '  SEPAY_BANK_ACCOUNT = %s\n' "${ACC:-<KHÔNG CÓ>}"
printf '  SEPAY_BANK_NAME    = %s\n' "${BANK:-<KHÔNG CÓ>}"
printf '  SEPAY_ACCOUNT_NAME = %s\n' "${ACCNAME:-<KHÔNG CÓ>}"
if [ -z "$ACC" ] || [ -z "$BANK" ]; then
  warn "Thiếu biến tài khoản nhận tiền -> payment.service.ts dùng giá trị mặc định ghi cứng trong code (BIDV / SBSEPAY8GFFSS4YDNGC). Ảnh QR vẫn hiện được, nhưng tiền sẽ đi vào tài khoản mặc định đó, không phải tài khoản của bạn."
  ACC="${ACC:-SBSEPAY8GFFSS4YDNGC}"; BANK="${BANK:-BIDV}"
else
  ok "Có đủ biến tài khoản nhận tiền"
fi

# ---------- 2. ảnh QR có tải được không ----------
sec "2. Thử tải chính ảnh QR mà modal sẽ nhúng"
QRURL="https://qr.sepay.vn/img?acc=${ACC}&bank=${BANK}&amount=149000&des=TESTCHECK"
echo "  URL: $QRURL"
tmp="$(mktemp)"; trap 'rm -f "$tmp"' EXIT
code="$(curl -sS -o "$tmp" -w '%{http_code}' --max-time 15 "$QRURL" 2>/dev/null)"
ctype="$(file -b --mime-type "$tmp" 2>/dev/null)"; size="$(wc -c <"$tmp" 2>/dev/null)"
if [ "${code:-000}" = "200" ] && [ "${size:-0}" -gt 1000 ] && [ "$ctype" = "image/png" ]; then
  ok "Từ host: HTTP 200, ảnh PNG ${size} byte -> nguồn ảnh QR hoạt động"
else
  bad "Từ host: HTTP ${code:-000}, loại=${ctype:-?}, ${size:-0} byte -> không lấy được ảnh QR"
fi
res="$($DOCKER exec "$BE" node -e "
  const https=require('https');
  const t=setTimeout(()=>{console.log('TIMEOUT');process.exit(0)},12000);
  https.get('$QRURL',{headers:{'User-Agent':'health-check'}},r=>{clearTimeout(t);let n=0;r.on('data',c=>n+=c.length);r.on('end',()=>{console.log('HTTP '+r.statusCode+' '+n+' byte '+(r.headers['content-type']||''));process.exit(0)})}).on('error',e=>{clearTimeout(t);console.log('ERR '+e.code);process.exit(0)});
" 2>&1 | tail -1)"
case "$res" in
  "HTTP 200"*) ok "Từ container backend: $res" ;;
  *) warn "Từ container backend: $res (ảnh QR do TRÌNH DUYỆT tải, nên lỗi ở đây không chắc gây mất QR)" ;;
esac

# ---------- 3. độ trễ so với timeout 3.5s của frontend ----------
sec "3. Độ trễ API so với ngưỡng 3500ms mà frontend tự huỷ request"
info "services/api.js: setTimeout(() => controller.abort(), options.timeout || 3500)"
tot=0; n=0; mx=0; dead=0
for i in 1 2 3 4 5 6 7 8; do
  read -r hc t < <(curl -sS -o /dev/null -w '%{http_code} %{time_total}' --max-time 20 "$NGX/api/subscription/plans" 2>/dev/null)
  if [ -z "${t:-}" ] || [ "${hc:-000}" = "000" ]; then
    printf '        lần %d: KHÔNG KẾT NỐI ĐƯỢC\n' "$i"; dead=$((dead+1)); continue
  fi
  ms="$(awk "BEGIN{printf \"%d\", $t*1000}")"
  printf '        lần %d: %s ms (HTTP %s)\n' "$i" "$ms" "$hc"
  tot=$((tot+ms)); n=$((n+1)); [ "$ms" -gt "$mx" ] && mx=$ms
done
[ "$dead" -gt 0 ] && bad "$dead/8 lần gọi $NGX/api/subscription/plans không kết nối được"
if [ "$n" -gt 0 ]; then
  avg=$((tot/n))
  echo "  trung bình=${avg}ms  cao nhất=${mx}ms  (ngưỡng huỷ: 3500ms)"
  if [ "$mx" -ge 3500 ]; then
    bad "Có lần vượt 3500ms -> trình duyệt sẽ HUỶ request, modal không nhận được dữ liệu => mất QR. nginx ghi mã 499, backend không báo lỗi."
  elif [ "$mx" -ge 2000 ]; then
    warn "Cao nhất ${mx}ms, đã sát ngưỡng 3500ms -> checkout (nặng hơn: tra gói + INSERT đơn) dễ vượt ngưỡng"
  else
    ok "Độ trễ còn xa ngưỡng 3500ms"
  fi
else
  bad "Không gọi được $NGX/api/subscription/plans"
fi

# ---------- 4. bundle đã deploy ----------
sec "4. Bản build đang được phục vụ có khớp mã nguồn?"
echo "  Bundle mà index.html đang trỏ tới:"
curl -sS --max-time 10 "$NGX/" 2>/dev/null | grep -oE '/assets/[A-Za-z0-9._-]+\.js' | sort -u | raw
echo "  Các file JS có trong container:"
$DOCKER exec "$FE" sh -c 'ls -l /usr/share/nginx/html/assets/*.js 2>/dev/null' 2>/dev/null | raw
echo
echo "  Tìm dấu vết tính năng thanh toán trong TẤT CẢ file JS:"
# mỗi dòng: "nhãn|chuỗi cần tìm|thuộc về"
markers='QR VietQR|qr.sepay.vn|PaymentModal.jsx
Lớp CSS modal|payment-modal-card|PaymentModal.jsx
Gọi checkout|/payment/checkout|subscriptionApi.js
Poll đơn hàng|/payment/order/|subscriptionApi.js
Timeout 3500ms|3500|services/api.js'
miss_qr=0; miss_any=0
while IFS='|' read -r label needle origin; do
  [ -z "${label:-}" ] && continue
  hit="$($DOCKER exec "$FE" sh -c "grep -l -F -- '$needle' /usr/share/nginx/html/assets/*.js 2>/dev/null | head -1" 2>/dev/null | tr -d '\r')"
  if [ -n "$hit" ]; then
    printf '        CÓ        | %s | %s | nguồn: %s\n' "$label" "$(basename "$hit")" "$origin"
  else
    printf '        %sKHÔNG CÓ%s | %s | - | nguồn: %s\n' "$C_R" "$C_0" "$label" "$origin"
    miss_any=$((miss_any+1))
    [ "$needle" = "qr.sepay.vn" ] && miss_qr=1
  fi
done <<< "$markers"
echo
if [ "$miss_qr" = "1" ]; then
  bad "Bundle đang phục vụ KHÔNG chứa 'qr.sepay.vn' -> PaymentModal không nằm trong bản build này. Trang không thể hiện QR dù backend trả về đúng. Phải build lại frontend từ mã nguồn có tính năng thanh toán."
elif [ "$miss_any" -gt 0 ]; then
  warn "Bundle thiếu $miss_any dấu vết -> bản build có thể cũ hơn mã nguồn"
else
  ok "Bundle chứa đủ dấu vết của tính năng thanh toán"
fi
echo "  Ảnh image frontend được build lúc nào:"
img="$($DOCKER inspect -f '{{.Config.Image}}' "$FE" 2>/dev/null)"
$DOCKER image inspect "$img" -f '        image={{.RepoTags}} created={{.Created}}' 2>/dev/null \
  || $DOCKER image inspect "$($DOCKER inspect -f '{{.Image}}' "$FE" 2>/dev/null)" -f '        id={{.Id}} created={{.Created}}' 2>/dev/null \
  || info "không đọc được thông tin image"
echo "  Mã nguồn trên server (nơi docker build lấy code):"
if git -C "$PROJECT_DIR" rev-parse --git-dir >/dev/null 2>&1; then
  git -C "$PROJECT_DIR" log --oneline -1 2>/dev/null | sed 's/^/        commit: /'
  echo "        branch: $(git -C "$PROJECT_DIR" rev-parse --abbrev-ref HEAD 2>/dev/null)"
  if grep -rq "qr\.sepay\.vn" "$PROJECT_DIR/frontend/src" 2>/dev/null; then
    ok "Mã nguồn trên server CÓ PaymentModal (tìm thấy qr.sepay.vn trong frontend/src) -> chỉ cần build lại là xong"
  else
    bad "Mã nguồn trên server KHÔNG có qr.sepay.vn trong frontend/src -> server đang ở commit/branch cũ, phải git pull trước khi build"
  fi
else
  info "$PROJECT_DIR không phải git repo -> không đối chiếu được commit"
fi
echo "  CSP trong index.html đang phục vụ (img-src phải cho https):"
curl -sS --max-time 10 "$NGX/" 2>/dev/null | grep -o 'img-src[^;"]*' | head -1 | raw

# ---------- 5. gọi checkout thật ----------
sec "5. Tái hiện POST /api/payment/checkout"
if [ -z "$TOKEN" ]; then
  code="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 -X POST -H 'Content-Type: application/json' \
          --data "{\"planCode\":\"$PLAN\"}" "$NGX/api/payment/checkout" 2>/dev/null)"
  case "${code:-000}" in
    401|403) ok "Không kèm token -> HTTP $code (đúng: endpoint có UserAuthGuard). Đường đi tới backend thông." ;;
    502|504) bad "HTTP $code -> backend không phản hồi" ;;
    000) bad "Không kết nối được" ;;
    *) warn "HTTP $code (không mong đợi khi thiếu token)" ;;
  esac
  info "Muốn thấy JSON thật (có qrCodeUrl hay không) thì chạy lại với: --token <JWT lấy từ localStorage>"
  info "Lệnh gợi ý: ./scripts/diagnose-sepay-qr.sh --token \"\$(cat token.txt)\" --plan $PLAN"
else
  warn "Đang gọi checkout THẬT -> sẽ tạo thêm 1 đơn trạng thái pending trong SubscriptionOrders (không có giao dịch tiền)."
  body="$(mktemp)"
  hdr=(-H 'Content-Type: application/json' -H "Authorization: Bearer $TOKEN")
  [ -n "$USER_ID" ] && hdr+=(-H "x-user-id: $USER_ID")
  read -r code tsec < <(curl -sS -o "$body" -w '%{http_code} %{time_total}' --max-time 30 -X POST \
      "${hdr[@]}" --data "{\"planCode\":\"$PLAN\"}" "$NGX/api/payment/checkout" 2>/dev/null)
  ms="$(awk "BEGIN{printf \"%d\", ${tsec:-0}*1000}")"
  echo "  HTTP $code trong ${ms}ms"
  echo "  Phản hồi:"
  if command -v python3 >/dev/null 2>&1; then python3 -c 'import json,sys;d=json.load(open(sys.argv[1]));print(json.dumps(d,ensure_ascii=False,indent=2)[:1800])' "$body" 2>/dev/null | raw || head -c 1200 "$body" | raw
  else head -c 1200 "$body" | raw; fi
  echo
  case "${code:-000}" in
    200|201)
      if grep -q '"qrCodeUrl"' "$body"; then
        ok "Backend CÓ trả qrCodeUrl -> lỗi mất QR nằm ở phía trình duyệt/frontend, không phải backend"
        qr="$(python3 -c 'import json,sys;print(json.load(open(sys.argv[1])).get("qrCodeUrl",""))' "$body" 2>/dev/null)"
        if [ -n "$qr" ]; then
          c2="$(curl -sS -o /dev/null -w '%{http_code}' --max-time 15 "$qr" 2>/dev/null)"
          [ "$c2" = "200" ] && ok "Tải được ảnh từ qrCodeUrl vừa trả về (HTTP 200)" || bad "qrCodeUrl trả về HTTP $c2"
        fi
      else
        bad "Phản hồi 200 nhưng KHÔNG có trường qrCodeUrl -> modal không có gì để hiện"
      fi
      if [ "$ms" -ge 3500 ]; then
        bad "Checkout mất ${ms}ms > 3500ms: trình duyệt đã huỷ request trước khi nhận được JSON => đây chính là lý do không thấy QR"
      elif [ "$ms" -ge 2000 ]; then
        warn "Checkout mất ${ms}ms, sát ngưỡng huỷ 3500ms -> lúc server tải nặng sẽ mất QR"
      else
        ok "Checkout mất ${ms}ms, trong ngưỡng 3500ms"
      fi ;;
    500) bad "HTTP 500 -> xem log backend; thường do cặp SEPAY_MERCHANT_ID/SECRET_KEY sai môi trường" ;;
    401|403) bad "HTTP $code -> token hết hạn, lấy lại token mới từ localStorage" ;;
    502|504) bad "HTTP $code -> backend không phản hồi" ;;
    *) warn "HTTP ${code:-000}" ;;
  esac
  rm -f "$body"
  echo "  Log backend ngay sau lần gọi này:"
  $DOCKER logs "$BE" --tail 25 2>&1 | grep -iE "payment|sepay|checkout|error" | tail -10 | raw
fi

# ---------- 6. theo dõi trực tiếp ----------
if [ "$WATCH" = "1" ]; then
  sec "6. Theo dõi trực tiếp — hãy mở trang và bấm mua gói NGAY BÂY GIỜ (Ctrl-C để dừng)"
  echo "  Ý nghĩa mã trong log nginx:"
  echo "        499 = TRÌNH DUYỆT tự huỷ request (trúng timeout 3500ms)  -> mất QR"
  echo "        500 = backend lỗi (xem dòng log backend kèm theo)"
  echo "        504 = backend quá chậm, nginx hết hạn chờ"
  echo "        200 = checkout thành công, QR phải hiện"
  echo
  trap 'echo; echo "  Đã dừng theo dõi."; exit 0' INT
  $DOCKER logs -f --since 1s "$FE" 2>&1 | grep --line-buffered -E "/api/payment|/hooks/sepay" | sed -u 's/^/  [nginx] /' &
  p1=$!
  $DOCKER logs -f --since 1s "$BE" 2>&1 | grep --line-buffered -iE "payment|sepay|checkout|error" | sed -u 's/^/  [back ] /' &
  p2=$!
  wait $p1 $p2
fi

# ---------- tổng kết ----------
sec "TỔNG KẾT"
if [ "${#FAILS[@]}" -gt 0 ]; then
  printf '  %sLỗi (%d):%s\n' "$C_R" "${#FAILS[@]}" "$C_0"; for f in "${FAILS[@]}"; do echo "    - $f"; done
fi
if [ "${#WARNS[@]}" -gt 0 ]; then
  printf '  %sCảnh báo (%d):%s\n' "$C_Y" "${#WARNS[@]}" "$C_0"; for w in "${WARNS[@]}"; do echo "    - $w"; done
fi
[ "${#FAILS[@]}" -eq 0 ] && [ "${#WARNS[@]}" -eq 0 ] && echo "  Không thấy bất thường ở thời điểm chạy."
cat <<'TXT'

  Mã QR KHÔNG đến từ webhook. Thứ tự sự việc đúng là:
    1. Trình duyệt POST /api/payment/checkout
    2. Backend tạo đơn pending + trả qrCodeUrl (ảnh ở qr.sepay.vn)
    3. Modal hiện QR, rồi poll /api/payment/order/<mã> mỗi 2.5s
    4. Khách chuyển khoản -> SePay POST /hooks/sepay-payment -> đơn thành 'completed'
    5. Lần poll kế tiếp thấy 'completed' -> modal báo thành công
  Mất QR = tắc ở bước 1-2. Đơn mãi 'pending' = tắc ở bước 4.
TXT
echo
