#!/usr/bin/env bash
set -u
cd "$(dirname "$0")/../.."
OUT=${OUT:-ket_qua_may_chu.txt}
exec > >(tee "$OUT") 2>&1

env_get() { grep -E "^$1=" .env 2>/dev/null | tail -1 | cut -d= -f2- | tr -d '"'"'"; }
sec() { printf '\n## %s\n' "$1"; }

sec "Thoi diem do"
date -u '+%Y-%m-%d %H:%M UTC'
git log -1 --format='commit %h %s' 2>/dev/null
git describe --tags --always 2>/dev/null

sec "He dieu hanh"
. /etc/os-release && echo "$PRETTY_NAME"
uname -m

sec "CPU"
lscpu | grep -E '^(Model name|CPU\(s\)|Thread\(s\) per core)'

sec "Bo nho"
free -h

sec "GPU"
nvidia-smi --query-gpu=name,memory.total,memory.used,driver_version --format=csv 2>/dev/null || echo "khong co nvidia-smi"

sec "O dia"
df -h / | tail -1

sec "Docker"
docker --version
docker compose version

sec "Trang thai container"
docker compose ps --format 'table {{.Service}}\t{{.Image}}\t{{.Status}}'
docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}' | grep -iv forestry | grep -iv milvus

sec "Image dang dung"
docker ps --format '{{.Image}}' | sort -u | while read -r img; do
  docker image inspect "$img" --format "$img  {{.Size}}" 2>/dev/null | awk '{printf "%s  %.0f MB\n", $1, $2/1048576}'
done

sec "Phien ban thanh phan"
echo "MySQL: $(docker exec forestry-mysql mysqld --version 2>/dev/null | grep -oE 'Ver [0-9.]+')"
echo "Redis: $(docker exec forestry-redis redis-server --version 2>/dev/null | grep -oE 'v=[0-9.]+')"
echo "Neo4j: $(docker exec forestry-neo4j neo4j --version 2>/dev/null | tail -1)"
echo "Milvus: $(docker inspect milvus-standalone --format '{{.Config.Image}}' 2>/dev/null)"
echo "Node.js (backend): $(docker exec forestry-backend node --version 2>/dev/null)"
echo "Nginx: $(docker exec forestry-frontend nginx -v 2>&1 | grep -oE '[0-9.]+$')"
echo "Python (dich vu AI): $(docker exec forestry-ai-service python --version 2>/dev/null)"
docker exec forestry-ai-service pip list 2>/dev/null | grep -iE '^(fastapi|uvicorn|torch|sentence-transformers|pymilvus|neo4j|langgraph|langchain-core|transformers) '
docker exec forestry-backend sh -c 'for p in @nestjs/core mysql2 sepay-pg-node jsonwebtoken; do printf "%s " $p; node -p "require(\"$p/package.json\").version" 2>/dev/null; done'

sec "May chu mo hinh ngon ngu"
VLLM=$(docker ps --format '{{.Names}} {{.Image}}' | awk '/vllm/{print $1; exit}')
if [ -n "$VLLM" ]; then
  echo "container: $VLLM ($(docker inspect "$VLLM" --format '{{.Config.Image}}'))"
  docker exec "$VLLM" python3 -c 'import vllm; print("vLLM", vllm.__version__)' 2>/dev/null
  docker exec "$VLLM" sh -c 'curl -s localhost:8000/v1/models || python3 -c "import urllib.request;print(urllib.request.urlopen(\"http://localhost:8000/v1/models\").read().decode())"' 2>/dev/null | python3 -c 'import sys,json; d=json.load(sys.stdin); [print("model:", m["id"], "max_model_len:", m.get("max_model_len")) for m in d["data"]]' 2>/dev/null
else
  echo "TUNNEL_API_URL=$(env_get TUNNEL_API_URL | sed -E 's#//[^/@]*@#//#')"
fi
echo "TUNNEL_MODEL_NAME=$(docker exec forestry-ai-service printenv TUNNEL_MODEL_NAME 2>/dev/null)"

sec "Kho du lieu"
docker exec -i forestry-ai-service python - <<'PY' 2>&1 | grep -v Warning
import os, json
from pymilvus import connections, Collection
connections.connect(uri=os.environ["MILVUS_URL"])
c = Collection(os.environ["MILVUS_COLLECTION"])
c.load()
print("Milvus collection:", c.name, "so cua so:", c.num_entities)
try:
    m = json.loads(c.description)
    print("Ban ke:", {k: m.get(k) for k in ("schema", "embedding_model", "chunk_count", "window_count")})
except Exception:
    print("Mo ta:", c.description[:200])
PY
docker exec forestry-neo4j sh -c 'cypher-shell -u "${NEO4J_AUTH%%/*}" -p "${NEO4J_AUTH#*/}" --format plain "MATCH (n) RETURN labels(n)[0] AS nhan, count(*) AS so ORDER BY nhan; MATCH ()-[r]->() RETURN type(r) AS quan_he, count(*) AS so ORDER BY quan_he;"' 2>&1
DBP=$(env_get DB_PASSWORD); DBN=$(env_get DB_NAME)
docker exec -e MYSQL_PWD="$DBP" forestry-mysql mysql -uroot -N -e "SELECT COUNT(*) FROM information_schema.tables WHERE table_schema='$DBN';" 2>/dev/null | sed 's/^/So bang MySQL: /'

sec "Cong dang nghe"
ss -tlnH | awk '{print $4}' | sort -u

sec "Tai nguyen khi ranh"
docker stats --no-stream --format 'table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}'
nvidia-smi --query-gpu=memory.used,utilization.gpu --format=csv 2>/dev/null

sec "Gioi han tai nguyen"
docker ps -q | xargs docker inspect --format '{{.Name}} cpus={{.HostConfig.NanoCpus}} mem={{.HostConfig.Memory}}' | awk '{gsub("/","",$1); split($2,a,"="); split($3,b,"="); printf "%s  CPU %.2f  RAM %d MB\n", $1, a[2]/1e9, b[2]/1048576}'

echo
echo "Da ghi $OUT"
