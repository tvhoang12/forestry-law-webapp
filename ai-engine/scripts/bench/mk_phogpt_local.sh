# Dùng: docker run --rm -v ~/.cache/huggingface:/c -v ~/llm-eval/bench:/b:ro --entrypoint bash vllm/vllm-openai:v0.27.1 /b/mk_phogpt_local.sh
set -e
S=$(ls -d /c/hub/models--vinai--PhoGPT-4B-Chat/snapshots/*)
D=/c/phogpt-4b-chat-local
rm -rf $D; mkdir -p $D
for f in $S/*; do t=$(readlink -f $f); ln -s "../${t#/c/}" $D/$(basename $f); done
rm $D/config.json
python3 - "$S/config.json" "$D/config.json" <<"PY"
import json,sys
c=json.load(open(sys.argv[1]))
for k in ("emb_pdrop","resid_pdrop"): c[k]=0
c["attn_config"]["attn_pdrop"]=0
json.dump(c,open(sys.argv[2],"w"),indent=2)
PY
python3 -c "
from transformers import AutoConfig
c=AutoConfig.from_pretrained(\"$D\"); print(type(c).__name__, c.max_seq_len, c.attn_config)"
