#!/usr/bin/env bash
# Chạy lại PhoGPT-4B-Chat sau batch13 với config đã sửa kiểu attn_pdrop (0.0 -> 0) để transformers mới đọc được.
cd /home/ubuntu/llm-eval/bench
IMG=vllm/vllm-openai:latest
until grep -q "batch13 xong" batch13.log; do sleep 30; done
docker stop vllm >/dev/null && echo "đã dừng vllm production $(date -u +%T)"
rm -rf out/phogpt-4b-chat-fp8-k151
VLLM_IMAGE=vllm/vllm-openai:v0.27.1 THINK_FLAG=false ./run_model.sh phogpt-4b-chat-fp8-k151 vinai/PhoGPT-4B-Chat /root/.cache/huggingface/phogpt-4b-chat-local \
  --gpu-memory-utilization 0.90 --quantization fp8 --chat-template /root/.cache/huggingface/phogpt_template.jinja
docker start vllm >/dev/null
for i in $(seq 1 150); do
  docker exec vllm python3 -c "import urllib.request;urllib.request.urlopen(\"http://127.0.0.1:8000/v1/models\",timeout=3)" 2>/dev/null && break
  sleep 5
done
echo "vllm production bật lại $(date -u +%T)"
docker run --rm --network forestry_forestry-network --entrypoint curl $IMG -s -m 300 -X POST http://ai-service:8001/api/v1/rag/chat \
  -H "Content-Type: application/json" -d "{\"message\":\"Chủ rừng gồm những đối tượng nào?\",\"session_id\":\"smoke-$(date +%s)\",\"user_tier\":\"paid\"}" | head -c 300
echo
echo "batch14 xong $(date -u +%T)"
