#!/usr/bin/env bash
# Dùng: run_model.sh <tag> <served_name> <hf_repo_or_path> [tham số vLLM thêm...]
# Biến: SKIP_START=1 dùng lại vllm-eval đang chạy, SKIP_EVAL=1, SKIP_LOAD=1, POOL=<tệp json>, EVAL_WORKERS, LEVELS, THINK_FLAG=false khi máy chủ không nhận chat_template_kwargs.
set -u
TAG=$1; NAME=$2; MODEL=$3; shift 3
NET=forestry_forestry-network
B=/home/ubuntu/llm-eval/bench
OUT=$B/out/$TAG
IMG=${VLLM_IMAGE:-vllm/vllm-openai:latest}
mkdir -p "$OUT"
cd /home/ubuntu/forestry

if [ "${SKIP_START:-0}" != 1 ]; then
docker rm -f vllm-eval >/dev/null 2>&1
python3 $B/sysmon.py "$OUT/sys_coldstart.csv" & MON=$!
t0=$(date +%s.%N)
docker run -d --name vllm-eval -p 127.0.0.1:8100:8000 --gpus all --ipc=host --network $NET -e VLLM_ALLOW_LONG_MAX_MODEL_LEN=1 \
  -e HF_HUB_OFFLINE=1 -v /home/ubuntu/.cache/huggingface:/root/.cache/huggingface \
  "$IMG" --model "$MODEL" --served-model-name "$NAME" --max-model-len 16384 "$@" > "$OUT/docker_run.log" 2>&1
ready=0
for i in $(seq 1 240); do
  if curl -fs http://127.0.0.1:8100/v1/models >/dev/null 2>&1; then ready=1; break; fi
  docker ps -q -f name=^vllm-eval$ | grep -q . || break
  sleep 5
done
t1=$(date +%s.%N)
kill $MON
docker logs vllm-eval > "$OUT/vllm_start.log" 2>&1
if [ $ready -ne 1 ]; then echo "$TAG: vLLM không khởi động được"; docker rm -f vllm-eval >/dev/null; exit 1; fi
python3 -c "print('cold_start_seconds=%.1f' % ($t1-$t0))" > "$OUT/coldstart.txt"
nvidia-smi --query-gpu=memory.used --format=csv,noheader,nounits | sed 's/^/gpu_idle_mib=/' >> "$OUT/coldstart.txt"
echo "$TAG: sẵn sàng sau $(cat $OUT/coldstart.txt | head -1)"
fi

if [ "${SKIP_EVAL:-0}" != 1 ]; then
  python3 $B/sysmon.py "$OUT/sys_eval.csv" & MON=$!
  docker compose run --rm --no-deps -T \
    -e TUNNEL_API_URL=http://vllm-eval:8000/v1/chat/completions -e TUNNEL_MODEL_NAME="$NAME" -e TUNNEL_SEND_THINKING_FLAG=${THINK_FLAG:-true} \
    -v "$OUT":/out -v $B/evaluate_llm.py:/app/scripts/evaluate_llm.py:ro \
    --entrypoint python ai-service -X utf8 scripts/evaluate_llm.py run --workers "${EVAL_WORKERS:-4}" --out /out/eval.json > "$OUT/eval.log" 2>&1 < /dev/null
  kill $MON
  echo "$TAG: đánh giá xong $(date -u +%T)"
fi

if [ "${SKIP_LOAD:-0}" != 1 ]; then
  POOL=${POOL:-$B/pool_shared.json}
  [ -s "$POOL" ] || POOL=$OUT/eval.json
  [ -s $B/pool_shared.json ] || cp "$OUT/eval.json" $B/pool_shared.json
  cp "$POOL" "$OUT/pool.json"
  python3 $B/sysmon.py "$OUT/sys_load.csv" & MON=$!
  docker run --rm --network $NET -v $B:/b:ro -v "$OUT":/out --entrypoint python3 "$IMG" -I /b/loadgen.py \
    --url http://vllm-eval:8000/v1/chat/completions --metrics http://vllm-eval:8000/metrics \
    --model "$NAME" --calls /out/pool.json --levels "${LEVELS:-1,2,4,8,16}" $([ "${THINK_FLAG:-true}" = true ] && echo --thinking-flag) \
    --out /out/load.json > "$OUT/load.log" 2>&1
  kill $MON
  echo "$TAG: đo tải xong $(date -u +%T)"
fi
docker logs vllm-eval > "$OUT/vllm.log" 2>&1
docker rm -f vllm-eval >/dev/null
