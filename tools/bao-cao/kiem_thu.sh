#!/usr/bin/env bash
set -u
cd "$(dirname "$0")/../.."
ROOT=$(pwd)
OUT=${OUT:-ket_qua_kiem_thu.txt}
exec > >(tee "$OUT") 2>&1

ADMIN_EMAIL=${ADMIN_EMAIL:?Dat ADMIN_EMAIL}
ADMIN_PASSWORD=${ADMIN_PASSWORD:?Dat ADMIN_PASSWORD}
FREE_EMAIL=${FREE_EMAIL:-}
FREE_PASSWORD=${FREE_PASSWORD:-}
BACKEND=${BACKEND:-http://127.0.0.1:3001}
PARTS=${PARTS:-1 2 3 4 5 6 7}
WORK=$(mktemp -d)
trap 'docker run --rm -v "$WORK:/w" alpine rm -rf /w/backend >/dev/null 2>&1; rm -rf "$WORK"' EXIT

want() { case " $PARTS " in *" $1 "*) return 0 ;; esac; return 1; }
env_get() { grep -E "^$1=" .env 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '"'"'"; }
sec() { printf '\n## %s\n' "$1"; }
AI_IMAGE=$(docker inspect forestry-ai-service --format '{{.Config.Image}}')
NET=$(docker inspect forestry-mysql --format '{{range $k,$v := .NetworkSettings.Networks}}{{$k}}{{end}}')

api_test() {
  docker run --rm --network host -v "$ROOT:/w:ro" -w /w \
    -e ADMIN_EMAIL="$ADMIN_EMAIL" -e ADMIN_PASSWORD="$ADMIN_PASSWORD" \
    -e PUBLIC_URL=http://127.0.0.1:80 -e ADMIN_URL=http://127.0.0.1:8081 \
    -e CHAT_REAL_AI=1 -e AI_ENGINE_URL=http://127.0.0.1:8001 -e RUN_RATE_LIMIT_TESTS=1 -e NO_COLOR=1 \
    node:20 bash tools/api-test/api-test.sh --base-url "$BACKEND" --only "$1" 2>&1 \
    | sed -r 's/\x1b\[[0-9;]*m//g' | grep -E 'FAIL|SKIP|PASS +[0-9]+|Tổng|LỖI|Lỗi'
}

login() {
  local body
  body=$(python3 -c 'import sys,json; print(json.dumps({"username":sys.argv[1],"password":sys.argv[2]}))' "$1" "$2")
  curl -s -o "$WORK/login.json" -w '%{http_code}' -X POST "$BACKEND/api/auth/signin" \
    -H 'Content-Type: application/json' -d "$body" > "$WORK/login.code"
  python3 - "$WORK/login.json" "$WORK/login.code" <<'PY'
import sys, json
try:
    d = json.load(open(sys.argv[1], encoding="utf-8"))
except Exception:
    d = {}
t = d.get("token", "")
if t:
    print(t)
else:
    print("loi dang nhap: HTTP", open(sys.argv[2]).read(), d.get("code"), d.get("message"), file=sys.stderr)
PY
}

sec "Thong tin lan chay"
date -u '+%Y-%m-%d %H:%M UTC'
git log -1 --format='commit %h %s'
git describe --tags --always
echo "phan chay: $PARTS"

if want 1; then
sec "1. Kiem thu don vi dich vu AI"
docker run --rm --network none -e PYTHONDONTWRITEBYTECODE=1 -e PYTHONUTF8=1 \
  -v "$ROOT/ai-engine:/work:ro" -w /work --entrypoint python "$AI_IMAGE" \
  -m unittest discover -s tests/unit 2>&1 | tail -n 6
fi

if want 2; then
sec "2. Danh gia truy hoi"
for MODE in lexical service; do
  echo "### che do $MODE"
  docker exec forestry-ai-service python -X utf8 scripts/evaluate_retrieval.py --mode "$MODE" 2>&1 | grep -v -iE 'warning|loading|batches'
done
fi

if want 3; then
sec "3. Kiem thu tich hop backend"
DBP=$(env_get DB_PASSWORD)
DBN=$(env_get DB_NAME)
TESTDB=forestry_it_$$
docker exec -e MYSQL_PWD="$DBP" forestry-mysql mysql -uroot -e "CREATE DATABASE $TESTDB CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;"
docker exec -e MYSQL_PWD="$DBP" forestry-mysql sh -c "mysqldump -uroot --no-data --skip-triggers $DBN | mysql -uroot $TESTDB"
docker exec -e MYSQL_PWD="$DBP" forestry-mysql sh -c "mysqldump -uroot --no-create-info $DBN SubscriptionPlans | mysql -uroot $TESTDB"
cp -r backend "$WORK/backend"
rm -rf "$WORK/backend/node_modules" "$WORK/backend/dist" "$WORK/backend/.env"
docker run --rm --network "$NET" -v "$WORK/backend:/app" -w /app --env-file backend/.env \
  -e DB_HOST=forestry-mysql -e DB_PORT=3306 -e DB_USER=root -e DB_PASSWORD="$DBP" -e DB_NAME="$TESTDB" -e NODE_ENV=test \
  node:20-slim sh -c 'npm ci --no-audit --no-fund --loglevel=error >/dev/null 2>&1 && npm test 2>&1' \
  | grep -vE 'duration_ms|injected env|^\s*$|^\s*(\.\.\.|---)$|npm notice|^> ' | tail -n 60
docker exec -e MYSQL_PWD="$DBP" forestry-mysql mysql -uroot -e "DROP DATABASE $TESTDB;"
fi

if want 5; then
sec "5. Hoi dap voi mo hinh that va thoi gian phan hoi"
python3 - "$ROOT/ai-engine/scripts/eval/retrieval_eval.jsonl" > "$WORK/questions.txt" <<'PY'
import sys, json
rows = [json.loads(l) for l in open(sys.argv[1], encoding="utf-8") if l.strip()]
pick = [r for r in rows if r["kind"] == "semantic"][:6] + [r for r in rows if r["kind"] == "citation"][:2] + [r for r in rows if r["kind"] == "out_of_scope"][:2]
for r in pick:
    print(r["question"])
PY
touch "$WORK/times.txt" "$WORK/stats.txt" "$WORK/gpu.txt"
( while :; do docker stats --no-stream --format '{{.Name}} {{.MemUsage}}' >> "$WORK/stats.txt"; nvidia-smi --query-gpu=memory.used --format=csv,noheader >> "$WORK/gpu.txt" 2>/dev/null; sleep 2; done ) &
STATS_PID=$!

ask() {
  local tier=$1 token=$2 q=$3 sid=${4:-}
  local body
  body=$(python3 -c 'import sys,json; d={"message":sys.argv[1]}; sys.argv[2] and d.update(sessionId=sys.argv[2]); print(json.dumps(d, ensure_ascii=False))' "$q" "$sid")
  curl -s -o "$WORK/resp.json" -w '%{http_code} %{time_total}' --max-time 320 -X POST "$BACKEND/api/chatbot/message" \
    -H "Authorization: Bearer $token" -H 'Content-Type: application/json' -d "$body" > "$WORK/meta.txt"
  read -r code secs < "$WORK/meta.txt"
  echo "$tier $code $secs" >> "$WORK/times.txt"
  python3 - "$tier" "$code" "$secs" "$q" "$WORK/resp.json" <<'PY'
import sys, json
tier, code, secs, q, path = sys.argv[1:]
try:
    d = json.load(open(path, encoding="utf-8"))
except Exception:
    d = {}
print(f"- [{tier}] HTTP {code}, {float(secs):.1f} s: {q}")
if code.startswith("2"):
    refs = d.get("references") or []
    cites = sorted({str(r.get("citation") or r.get("article_no") or r) for r in refs})[:8] if isinstance(refs, list) else refs
    print(f"  trich dan: {cites}")
    if d.get("rewrittenQuery"):
        print(f"  cau hoi viet lai: {d['rewrittenQuery']}")
    print(f"  duong xu ly: {d.get('retrievalMethod')}; token: {(d.get('tokenUsage') or {}).get('totalTokens')}")
    print("  tra loi: " + " ".join(str(d.get("response", "")).split())[:400])
    open(path + ".sid", "w").write(d.get("sessionId", ""))
else:
    print(f"  loi: {d.get('code')} {d.get('message')}")
PY
}

ADMIN_TOKEN=$(login "$ADMIN_EMAIL" "$ADMIN_PASSWORD")
FREE_TOKEN=""
[ -n "$FREE_EMAIL" ] && FREE_TOKEN=$(login "$FREE_EMAIL" "$FREE_PASSWORD")
for tier in tra_phi free; do
  [ "$tier" = tra_phi ] && TOKEN=$ADMIN_TOKEN || TOKEN=$FREE_TOKEN
  [ -z "$TOKEN" ] && { echo "bo qua goi $tier: khong dang nhap duoc"; continue; }
  echo "### goi $tier"
  while IFS= read -r q; do ask "$tier" "$TOKEN" "$q"; done < "$WORK/questions.txt"
  rm -f "$WORK/resp.json.sid"
  ask "$tier" "$TOKEN" "Chủ rừng gồm những đối tượng nào?"
  ask "$tier" "$TOKEN" "Vậy họ có quyền gì?" "$(cat "$WORK/resp.json.sid" 2>/dev/null)"
done
kill $STATS_PID 2>/dev/null

echo "### thong ke thoi gian"
python3 - "$WORK/times.txt" <<'PY'
import sys, statistics
rows = [l.split() for l in open(sys.argv[1]) if l.strip()]
for tier in ("tra_phi", "free"):
    r = [x for x in rows if x[0] == tier]
    if not r:
        continue
    ok = [float(x[2]) for x in r if x[1].startswith("2")]
    codes = {}
    for x in r:
        codes[x[1]] = codes.get(x[1], 0) + 1
    if ok:
        print(f"{tier}: {len(r)} cau, thanh cong {len(ok)}, trung vi {statistics.median(ok):.1f} s, nho nhat {min(ok):.1f} s, lon nhat {max(ok):.1f} s, ma HTTP {codes}")
    else:
        print(f"{tier}: {len(r)} cau, khong cau nao thanh cong, ma HTTP {codes}")
PY

echo "### bo nho lon nhat khi dang tra loi"
python3 - "$WORK/stats.txt" "$WORK/gpu.txt" <<'PY'
import sys, re
unit = {"B": 1/2**20, "KiB": 1/1024, "MiB": 1, "GiB": 1024}
peak = {}
for line in open(sys.argv[1]):
    m = re.match(r"(\S+) ([\d.]+)(\w+) / ([\d.]+)(\w+)", line)
    if m:
        v = float(m.group(2)) * unit.get(m.group(3), 1)
        peak[m.group(1)] = max(peak.get(m.group(1), 0), v)
for k in sorted(peak):
    print(f"{k}: {peak[k]:.0f} MiB")
g = [int(re.sub(r"\D", "", l)) for l in open(sys.argv[2]) if re.sub(r"\D", "", l)]
if g:
    print(f"GPU: {max(g)} MiB")
PY
fi

if want 4; then
sec "4. Kiem thu API dau cuoi"
api_test health,auth,user,news,documents,user-info,subscription,payment,chatbot,admin,security,ai-engine,nginx
fi

if want 6; then
sec "6. Bi mat trong ma nguon"
echo "tep .env trong git: $(git ls-files | grep -cE '(^|/)\.env$')"
echo "tep .env.example trong git: $(git ls-files | grep -cE '(^|/)\.env\.example$')"
fi

if want 7; then
sec "7. Trang thai dich vu"
docker compose ps --format 'table {{.Service}}\t{{.Status}}'
fi

if want 4; then
sec "4b. Gioi han dang nhap sai"
api_test ratelimit
fi

echo
echo "Da ghi $OUT"
