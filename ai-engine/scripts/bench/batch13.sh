#!/usr/bin/env bash
# Đo thêm PhoGPT-4B-Chat, Phi-4-mini-instruct, Mistral-Small-24B-Instruct-2501, Aya-Expanse-32B trên kho 151 văn bản; bản lượng tử hóa, không bật chế độ suy nghĩ.
cd /home/ubuntu/llm-eval/bench
B=/home/ubuntu/llm-eval/bench
HFC=/home/ubuntu/.cache/huggingface
IMG=vllm/vllm-openai:latest

dl() {
  local repo=$1; shift
  docker run --rm -e HF_TOKEN="$(cat /home/ubuntu/llm-eval/.hftoken)" -v $HFC:/root/.cache/huggingface --entrypoint hf $IMG download "$repo" "$@" >/dev/null 2>$B/dl_err.log \
    && echo "$repo: tải xong $(date -u +%T)" || { echo "$repo: LỖI tải $(tail -2 $B/dl_err.log)"; return 1; }
}
drop() {
  docker run --rm -v $HFC:/c -v $B:/b:ro --entrypoint sh $IMG -c "rm -rf '/c/hub/models--$1' && python3 /b/prune_orphans.py --delete"
  df -h / | tail -1
}

docker run --rm -v $HFC:/c -v $B:/b:ro --entrypoint cp $IMG /b/phogpt_template.jinja /c/phogpt_template.jinja
docker stop vllm >/dev/null && echo "đã dừng vllm production $(date -u +%T)"

VLLM_IMAGE=vllm/vllm-openai:v0.27.1 THINK_FLAG=false ./run_model.sh phogpt-4b-chat-fp8-k151 vinai/PhoGPT-4B-Chat vinai/PhoGPT-4B-Chat \
  --gpu-memory-utilization 0.90 --quantization fp8 --chat-template /root/.cache/huggingface/phogpt_template.jinja

dl microsoft/Phi-4-mini-instruct && \
THINK_FLAG=false ./run_model.sh phi4-mini-fp8-k151 microsoft/Phi-4-mini-instruct microsoft/Phi-4-mini-instruct \
  --gpu-memory-utilization 0.90 --quantization fp8
drop microsoft--Phi-4-mini-instruct

dl RedHatAI/Mistral-Small-24B-Instruct-2501-quantized.w4a16 && \
THINK_FLAG=false ./run_model.sh mistral-small-2501-w4a16-k151 mistralai/Mistral-Small-24B-Instruct-2501 RedHatAI/Mistral-Small-24B-Instruct-2501-quantized.w4a16 \
  --gpu-memory-utilization 0.90
drop RedHatAI--Mistral-Small-24B-Instruct-2501-quantized.w4a16

dl kevinbazira/aya-expanse-32b-gptq-4bit && {
THINK_FLAG=false ./run_model.sh aya-expanse-32b-gptq4-k151 CohereForAI/aya-expanse-32b kevinbazira/aya-expanse-32b-gptq-4bit \
  --gpu-memory-utilization 0.97 --max-num-seqs 8 \
  || THINK_FLAG=false ./run_model.sh aya-expanse-32b-gptq4-eager-k151 CohereForAI/aya-expanse-32b kevinbazira/aya-expanse-32b-gptq-4bit \
  --gpu-memory-utilization 0.98 --max-num-seqs 4 --enforce-eager; }
drop kevinbazira--aya-expanse-32b-gptq-4bit

docker start vllm >/dev/null
for i in $(seq 1 150); do
  docker exec vllm python3 -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8000/v1/models',timeout=3)" 2>/dev/null && break
  sleep 5
done
echo "vllm production bật lại $(date -u +%T)"
docker run --rm --network forestry_forestry-network --entrypoint curl $IMG -s -m 300 -X POST http://ai-service:8001/api/v1/rag/chat \
  -H "Content-Type: application/json" -d "{\"message\":\"Chủ rừng gồm những đối tượng nào?\",\"session_id\":\"smoke-$(date +%s)\",\"user_tier\":\"paid\"}" | head -c 300
echo
echo "batch13 xong $(date -u +%T)"
