#!/usr/bin/env bash
# Đẩy dữ liệu thô, kho RAG, danh mục web và PDF lên EC2; build lại ai-service, backend, frontend; nạp lại Milvus + Neo4j.
# Dùng: scripts/deploy-rag-corpus.sh [--no-ingest]
set -euo pipefail
cd "$(dirname "$0")/.."
HOST=ForestryEC2
SSH=(ssh -n -o KexAlgorithms=curve25519-sha256 "$HOST")
RSH="ssh -o KexAlgorithms=curve25519-sha256"

"${SSH[@]}" 'df -h / | tail -1; ps -eo args | grep -E "llm-eval/bench/batch[0-9]+\.sh" | grep -v grep && { echo "Đang có đợt đo mô hình, dừng."; exit 1; } || true'

rsync -az --info=stats1 -e "$RSH" -R \
  ai-engine/corpus/rag_corpus.json \
  ai-engine/data_RAG_new.zip \
  ai-engine/data/raw_crawled/official_2026/ \
  ai-engine/scripts/ \
  ai-engine/src/ \
  ai-engine/tests/ \
  backend/src/data/legal-documents.json \
  frontend/public/legal-pdfs/ \
  "$HOST":forestry/

"${SSH[@]}" 'cd ~/forestry && docker tag forestry-law-ai-service:latest forestry-law-ai-service:truoc-crawl-$(date +%Y%m%d) \
  && DOCKER_BUILDKIT=1 docker compose build ai-service backend frontend \
  && docker compose up -d --force-recreate --no-deps backend frontend'

[[ "${1:-}" == "--no-ingest" ]] && exit 0

"${SSH[@]}" 'cd ~/forestry && nohup sh -c "docker compose --profile ingest run --rm -e RAG_WINDOW_TOKENS=${RAG_WINDOW_TOKENS:-124} rag-ingest ingest --recreate && docker compose up -d --force-recreate --no-deps ai-service" > ~/rag-ingest-$(date +%Y%m%d-%H%M).log 2>&1 &'
echo "Đang nạp Milvus + Neo4j trên server (~35–60 phút). Theo dõi: ssh $HOST 'tail -f ~/rag-ingest-*.log'"
