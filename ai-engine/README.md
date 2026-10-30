# AI Engine — Forestry Law Web App

Bộ scripts Python để xử lý dữ liệu pháp luật và tích hợp AI (Gemini, Milvus, Neo4j).

## Cấu trúc

```
ai-engine/
├── scripts/                # Scripts xử lý & import dữ liệu
│   ├── chunking.py         # Phân đoạn văn bản pháp luật
│   ├── pdf_to_markdown.py  # Chuyển đổi PDF → Markdown
│   ├── json_to_milvus.py   # Import vector embeddings vào Milvus
│   ├── json_to_neo4j.py    # Xây dựng knowledge graph Neo4j
│   └── hybrid_gemini_cli.py # CLI tìm kiếm kết hợp Hybrid Search
├── data/                   # Dữ liệu luật lâm nghiệp (gitignored)
│   ├── luatlamnghiep_2026.json
│   └── luatlamnghiep_2026.md
├── tests/                  # Test scripts
│   ├── test_search.py
│   └── check_milvus.py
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

### Xử lý và Import dữ liệu

```bash
# Bước 1: Phân đoạn văn bản pháp luật từ JSON
python scripts/chunking.py

# Bước 2: Import vào Milvus (Vector DB)
python scripts/json_to_milvus.py

# Bước 3: Xây dựng Knowledge Graph Neo4j
python scripts/json_to_neo4j.py
```

### CLI Tìm kiếm

```bash
# Tìm kiếm hybrid (vector + keyword) qua Gemini
python scripts/hybrid_gemini_cli.py
```

### Chạy Tests

```bash
python tests/test_search.py
python tests/check_milvus.py
```

## Lưu ý

- Dữ liệu trong `data/` đã được thêm vào `.gitignore` (file JSON lớn)
- Backend NestJS đọc trực tiếp file `data/luatlamnghiep_2026.json` cho chatbot module
- Cần có Milvus và Neo4j instance đang chạy cho các scripts import

### Biến môi trường runtime

- `MILVUS_URL`, `MILVUS_COLLECTION`: Cấu hình kết nối Milvus Vector DB.
- `NEO4J_URI`, `NEO4J_USER`, `NEO4J_PASSWORD`: Cấu hình kết nối Neo4j Knowledge Graph.
- `LLM_PROVIDER`: Chế độ LLM (`tunnel` hoặc `local`). Mặc định: `tunnel`.
- `TUNNEL_API_URL`: URL endpoint `/v1/chat/completions` qua Cloudflare Tunnel (Google Colab hoặc máy chủ GPU từ xa).
- `TUNNEL_MODEL_NAME`: Tên mô hình OpenAI-compatible (ví dụ: `Qwen/Qwen3.5-4B`).
- `TUNNEL_TIMEOUT`: Thời gian chờ tối đa khi suy luận từ xa (mặc định: `120` giây).
- `LOCAL_MODEL_NAME`, `LOCAL_MODEL_FILENAME`: Cấu hình mô hình GGUF cục bộ (dùng làm fallback khi `LLM_PROVIDER=local`).
- `CORS_ORIGINS`: Danh sách origin phân tách bằng dấu phẩy, ví dụ `http://localhost:3000,http://localhost:5173`.

### Kiểm tra kết nối Tunnel

```bash
# Kiểm tra trực tiếp kết nối tới mô hình trên Google Colab qua Cloudflare Tunnel
python tests/test_tunnel_llm.py
```

Endpoint `/health` chỉ trả HTTP 200 khi embedding model và Milvus collection đã sẵn sàng. Trạng thái kết nối LLM được báo cáo tại trường `dependencies.local_qwen` và `dependencies.llm_ready`.
