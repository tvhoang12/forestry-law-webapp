# AI Engine — Forestry Law Web App

Dịch vụ FastAPI (cổng 8001) và các script dữ liệu cho chatbot pháp luật: truy hồi lai Milvus + BM25,
đồ thị Neo4j, mô hình ngôn ngữ Qwen qua API tương thích OpenAI (`LLM_PROVIDER`). Không dùng Gemini.

## Cấu trúc

```
ai-engine/
├── data_RAG_new.zip            # Dữ liệu nguồn (processed/*.json, raw_crawled/*.md), có trong image
├── scripts/
│   ├── rag_pipeline.py         # Chu trình dữ liệu: extract → build → validate → milvus → neo4j
│   ├── build_rag_corpus.py     # Dựng kho rag_corpus_v2.json + báo cáo (độ phủ, trùng lặp, độ dài)
│   ├── json_to_milvus.py       # Nhúng theo cửa sổ token, nạp collection Milvus (có manifest)
│   ├── corpus_to_neo4j.py      # Nạp đồ thị VanBan/Chuong/Dieu/Khoan, id Điều {document_id}::D{n}
│   ├── evaluate_retrieval.py   # hit@k, MRR, quét ngưỡng trên eval/retrieval_eval.jsonl
│   ├── luatlamnghiep_2026.json # Ghi chú lịch sử sửa đổi của Luật Lâm nghiệp (đầu vào của build)
│   └── json_to_neo4j.py, update_neo4j_comprehensive.py, hybrid_gemini_cli.py  # Script cũ, đã ngừng dùng (thoát với lỗi)
├── src/services/
│   ├── legal_text.py           # Chuẩn hóa văn bản, định danh Điều/Khoản, tách từ (thuần Python)
│   ├── hybrid_ranker.py        # BM25 + vector + RRF, ưu tiên trích dẫn, ngưỡng bằng chứng (thuần Python)
│   └── rag_service.py          # Milvus/Neo4j + ghép ngữ cảnh cho LLM
├── data/                       # Kết quả giải nén và kho dựng ra (gitignored)
├── tests/unit/                 # Kiểm thử ngoại tuyến (không cần Milvus, Neo4j, mô hình)
└── requirements.txt
```

## Cài đặt

```bash
# Tạo và kích hoạt virtual environment
python -m venv .venv

# Windows
.venv\Scripts\activate

# macOS/Linux
source .venv/bin/activate

# Cài đặt dependencies
pip install -r requirements.txt
```

## Sử dụng

### Chu trình dữ liệu RAG

Kho `rag_corpus_v2` dựng từ `data_RAG_new.zip` là nguồn duy nhất cho Milvus và Neo4j. Mỗi đoạn là một
Khoản (hoặc phần dẫn của Điều) với `chunk_id` ổn định `{document_id}::D{điều}::{khoản}`; lược đồ đầy đủ ở
đầu file `scripts/build_rag_corpus.py`. Bước nào lỗi thì chu trình dừng, không bỏ qua.

```bash
# Trên máy chủ (dịch vụ rag-ingest, profile "ingest" trong docker-compose.yml)
docker compose --profile ingest run --rm rag-ingest all              # lần đầu với collection/đồ thị trống
docker compose --profile ingest run --rm rag-ingest all --recreate   # nạp lại, xóa collection và nút cũ
docker compose restart ai-service                                    # dựng lại kho BM25 trong bộ nhớ

# Chạy từng bước (cục bộ hoặc trong container)
python -X utf8 scripts/rag_pipeline.py extract    # giải nén zip vào data/
python -X utf8 scripts/rag_pipeline.py build      # data/processed/rag_corpus_v2.json + .report.json
python -X utf8 scripts/rag_pipeline.py validate
python -X utf8 scripts/rag_pipeline.py milvus [--recreate] [--overlap 32]
python -X utf8 scripts/rag_pipeline.py neo4j [--recreate]

# Tùy chọn: bổ sung Điều còn thiếu bằng cách tách bản thô raw_crawled (chỉ nhận văn bản qua đủ phép kiểm)
python -X utf8 scripts/build_rag_corpus.py --include-raw-full all
```

Collection Milvus phải đặt tên mới (ví dụ `MILVUS_COLLECTION=luat_lam_nghiep_v2`); collection cũ theo lược đồ
trước không được nạp. Mô tả collection chứa manifest (lược đồ, sha256 của kho, số đoạn, số cửa sổ, mô hình
embedding); ai-service từ chối collection lệch lược đồ, lệch mô hình hoặc nạp dở dang.

### Đánh giá truy hồi

```bash
# Trong container ai-service: dense + BM25 + RRF thật, quét RAG_MIN_SIMILARITY × RAG_MIN_LEXICAL_COVERAGE
docker compose exec ai-service python -X utf8 scripts/evaluate_retrieval.py --json /tmp/eval.json
# Ngoại tuyến, chỉ BM25 trên file kho
python -X utf8 scripts/evaluate_retrieval.py --mode lexical
```

### Thử truy hồi và hỏi đáp

```bash
# Chỉ truy hồi (không gọi mô hình ngôn ngữ): trả ngữ cảnh, danh sách căn cứ và điểm từng đoạn
curl -s -X POST http://localhost:8001/api/v1/rag/search -H 'Content-Type: application/json' \n  -d '{"query": "Điều 5 Luật Lâm nghiệp quy định gì?", "top_k": 5}'

# Hỏi đáp qua toàn bộ đồ thị tác tử (gọi máy chủ Qwen)
curl -s -X POST http://localhost:8001/api/v1/rag/chat -H 'Content-Type: application/json' \n  -d '{"message": "Chủ rừng có những quyền gì?", "user_tier": "free"}'
```

`scripts/hybrid_gemini_cli.py` (trả lời bằng Gemini) đã ngừng dùng và thoát với lỗi.

### Chạy Tests

```bash
# Kiểm thử ngoại tuyến (dựng kho từ zip, chia cửa sổ, đồ thị, xếp hạng, rag_service với bản giả)
python -X utf8 -m unittest discover -s tests/unit -v
```

## Lưu ý

- Dữ liệu trong `data/` đã được thêm vào `.gitignore`; chu trình tự giải nén từ `data_RAG_new.zip`
- Backend không đọc file dữ liệu nào; mọi truy hồi đi qua ai-service
- Bước milvus/neo4j cần Milvus và Neo4j đang chạy

### Biến môi trường runtime

- `MILVUS_URL`, `MILVUS_COLLECTION`: Cấu hình kết nối Milvus Vector DB. Collection phải được nạp bằng `scripts/rag_pipeline.py`.
- `RAG_TOP_K_FREE` (5), `RAG_TOP_K_PAID` (8): Số đoạn ngữ cảnh theo gói; không còn trần nào khác.
- `RAG_MIN_SIMILARITY` (0.45): Cosine tối thiểu giữa câu hỏi và đoạn để tính là có bằng chứng ngữ nghĩa.
- `RAG_MIN_LEXICAL_COVERAGE` (0.5): Tỉ lệ (theo IDF) từ khóa của câu hỏi có trong đoạn để tính là có bằng chứng từ vựng.
  Đoạn được giữ khi có ít nhất một bằng chứng (hoặc câu hỏi nêu đúng Điều đó); không đoạn nào đạt thì trả lời không tìm thấy.
- `RAG_DENSE_CANDIDATES` (40), `RAG_LEXICAL_CANDIDATES` (40), `RAG_RRF_K` (60): Số ứng viên mỗi nhánh và hằng số của Reciprocal Rank Fusion.
- `RAG_DEFAULT_DOCUMENT_ID` (`luat_16_2017_qh14`): Văn bản áp dụng khi câu hỏi chỉ nêu "Điều N".
- `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD`: Cấu hình kết nối Neo4j Knowledge Graph.
- `LLM_PROVIDER`: Chọn đúng một nguồn mô hình, không có fallback. `tunnel` (mặc định) gọi máy chủ Qwen từ xa; `local` nạp file GGUF trong tiến trình (cần `llama-cpp-python`).
- `TUNNEL_API_URL`: URL máy chủ OpenAI-compatible (vLLM, llama.cpp server, Ollama...). Chấp nhận dạng `https://<server>`, `https://<server>/v1` hoặc `https://<server>/v1/chat/completions`. Thiếu biến này thì service dừng ngay khi khởi động.
- `TUNNEL_MODEL_NAME`: Tên mô hình mà máy chủ phục vụ (ví dụ: `Qwen/Qwen3.5-4B`). Khi khởi động, service gọi `/v1/models` và cảnh báo nếu tên không khớp.
- `TUNNEL_TIMEOUT`: Thời gian chờ tối đa cho một lần gọi mô hình (mặc định: `120` giây).
- `TUNNEL_API_KEY`: Gửi dạng `Authorization: Bearer ...` nếu máy chủ yêu cầu.
- `TUNNEL_SEND_THINKING_FLAG`: Gửi `chat_template_kwargs.enable_thinking` để Qwen3 chỉ bật `<think>` ở câu hỏi phức tạp (mặc định: `true`). Đặt `false` nếu máy chủ từ chối trường lạ.
- `LLM_MAX_TOKENS`: Giới hạn token sinh cho bước tổng hợp câu trả lời (mặc định: `2048`).
- `LOCAL_MODEL_NAME`, `LOCAL_MODEL_FILENAME`, `LOCAL_MODEL_PATH`: Cấu hình mô hình GGUF khi `LLM_PROVIDER=local`.
- `CORS_ORIGINS`: Danh sách origin phân tách bằng dấu phẩy, ví dụ `http://localhost:3000,http://localhost:5173`.

Khi chạy bằng Docker Compose, `TUNNEL_API_URL` và `MILVUS_COLLECTION` phải nằm trong file `.env` ở thư mục gốc: khối `environment` của `ai-service` ghi đè giá trị trong `backend/.env`. Các biến `RAG_*` không nằm trong khối đó, đặt trong `backend/.env` (env_file của ai-service).

### Hành vi khi lỗi

Câu trả lời luôn do tác tử tổng hợp sinh ra từ các điều luật truy hồi. Không có đường trả lời thay thế:

| Tình huống | Mã HTTP của `/api/v1/rag/chat` |
|---|---|
| Máy chủ LLM lỗi, không kết nối được, hết thời gian chờ hoặc trả về nội dung rỗng | `502` |
| Milvus hoặc Neo4j không truy vấn được | `503` |
| Không có điều luật nào khớp câu hỏi | `200`, câu trả lời báo không tìm thấy |

Backend chuyển các lỗi này thành `502`, `503` hoặc `504` cho frontend và không trừ token.

### Kiểm tra kết nối

```bash
# Gọi thẳng mô hình đang cấu hình, không qua RAG
python tests/test_tunnel_llm.py

# Chạy hai lượt hội thoại qua toàn bộ đồ thị tác tử của service đang chạy
AI_SERVICE_URL=http://localhost:8001 python tests/test_multi_agent_chat.py
```

Endpoint `/health` chỉ trả HTTP 200 khi embedding model đã nạp, collection Milvus đúng lược đồ `rag_corpus_v2` đã nạp và kho BM25 trong bộ nhớ đã dựng (`dependencies.corpus_index`, lý do lỗi ở `dependencies.corpus_error`). Vì backend chờ ai-service healthy, phải chạy `rag-ingest` trước lần khởi động đầu tiên. Trạng thái mô hình ngôn ngữ nằm ở trường `dependencies.llm` (provider, model, lần gọi thành công gần nhất, lỗi gần nhất).
