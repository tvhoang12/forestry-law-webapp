#!/usr/bin/env bash
# Đo tải toàn hệ thống trên máy chủ thật. Dùng: sysload.sh <thư mục kết quả> [web|search|chat ...]
B=$(cd "$(dirname "$0")" && pwd)
OUT=${1:?out dir}; shift
PHASES=${*:-web search chat}
IMG=${IMG:-vllm/vllm-openai:latest}
NET=${NET:-forestry_forestry-network}
EVAL=${EVAL:-$B/../eval/retrieval_eval.jsonl}
mkdir -p "$OUT"
JS=$(curl -s http://127.0.0.1/ | grep -o '/assets/index-[^"]*\.js' | head -1)
python3 - "$OUT" "$JS" "$EVAL" <<'PY'
import json, sys
out, js, ev = sys.argv[1:4]
web = [{"name": "trang_chu", "method": "GET", "url": "http://127.0.0.1/"},
       {"name": "tep_js", "method": "GET", "url": "http://127.0.0.1" + js},
       {"name": "ds_van_ban", "method": "GET", "url": "http://127.0.0.1/api/documents"},
       {"name": "ds_tin_tuc", "method": "GET", "url": "http://127.0.0.1/api/news?page=1&limit=10"},
       {"name": "tim_tin_tuc", "method": "GET", "url": "http://127.0.0.1/api/news?search=r%E1%BB%ABng&limit=10"},
       {"name": "goi_cuoc", "method": "GET", "url": "http://127.0.0.1/api/subscription/plans"}]
qs = [json.loads(l)["question"] for l in open(ev, encoding="utf-8") if l.strip()]
search = [{"name": "truy_hoi", "method": "POST", "url": "http://ai-service:8001/api/v1/rag/search",
           "body": {"query": q, "top_k": 8}} for q in qs]
chat = [{"name": "hoi_dap", "method": "POST", "url": "http://ai-service:8001/api/v1/rag/chat", "unique_session": True,
         "body": {"message": q, "user_tier": "paid", "history": []}} for q in qs]
for n, t in (("web", web), ("search", search), ("chat", chat)):
    json.dump(t, open(f"{out}/targets_{n}.json", "w", encoding="utf-8"), ensure_ascii=False)
PY
stats() { while :; do docker stats --no-stream --format '{{.Name}},{{.CPUPerc}},{{.MemUsage}}' | sed "s/^/$(date +%s),/"; sleep 2; done; }
run() {
  local name=$1 net=$2 levels=$3 dur=$4 to=$5
  python3 "$B/sysmon.py" "$OUT/sys_$name.csv" & local MON=$!
  stats > "$OUT/docker_$name.csv" 2>/dev/null & local ST=$!
  docker run --rm --network "$net" -v "$B":/b:ro -v "$OUT":/out --entrypoint python3 "$IMG" -I /b/httpload.py \
    --targets "/out/targets_$name.json" --levels "$levels" --duration "$dur" --timeout "$to" --out "/out/$name.json" \
    > "$OUT/$name.log" 2>&1
  kill $MON $ST 2>/dev/null; wait $MON $ST 2>/dev/null
  echo "$name xong $(date -u +%T)"
}
python3 "$B/sysmon.py" "$OUT/sys_idle.csv" & MON=$!; sleep 30; kill $MON
for p in $PHASES; do
  case $p in
    web) run web host 1,4,16,64,128,256 30 30 ;;
    search) run search "$NET" 1,2,4,8,16 60 60 ;;
    chat) run chat "$NET" 1,2,4,8,16 240 300 ;;
  esac
done
