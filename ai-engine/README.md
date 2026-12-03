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
- `LLM_PROVIDER`: Chọn đúng một nguồn mô hình, không có fallback. `tunnel` (mặc định) gọi máy chủ Qwen từ xa; `local` nạp file GGUF trong tiến trình (cần `llama-cpp-python`).
- `TUNNEL_API_URL`: URL máy chủ OpenAI-compatible (vLLM, llama.cpp server, Ollama...). Chấp nhận dạng `https://<server>`, `https://<server>/v1` hoặc `https://<server>/v1/chat/completions`. Thiếu biến này thì service dừng ngay khi khởi động.
- `TUNNEL_MODEL_NAME`: Tên mô hình mà máy chủ phục vụ (ví dụ: `Qwen/Qwen3.5-4B`). Khi khởi động, service gọi `/v1/models` và cảnh báo nếu tên không khớp.
- `TUNNEL_TIMEOUT`: Thời gian chờ tối đa cho một lần gọi mô hình (mặc định: `120` giây).
- `TUNNEL_API_KEY`: Gửi dạng `Authorization: Bearer ...` nếu máy chủ yêu cầu.
- `TUNNEL_SEND_THINKING_FLAG`: Gửi `chat_template_kwargs.enable_thinking` để Qwen3 chỉ bật `<think>` ở câu hỏi phức tạp (mặc định: `true`). Đặt `false` nếu máy chủ từ chối trường lạ.
- `LLM_MAX_TOKENS`: Giới hạn token sinh cho bước tổng hợp câu trả lời (mặc định: `2048`).
- `LOCAL_MODEL_NAME`, `LOCAL_MODEL_FILENAME`, `LOCAL_MODEL_PATH`: Cấu hình mô hình GGUF khi `LLM_PROVIDER=local`.
- `CORS_ORIGINS`: Danh sách origin phân tách bằng dấu phẩy, ví dụ `http://localhost:3000,http://localhost:5173`.

Khi chạy bằng Docker Compose, `TUNNEL_API_URL` phải nằm trong file `.env` ở thư mục gốc: khối `environment` của `ai-service` ghi đè giá trị trong `backend/.env`.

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

Endpoint `/health` chỉ trả HTTP 200 khi embedding model và Milvus collection đã sẵn sàng. Trạng thái mô hình ngôn ngữ nằm ở trường `dependencies.llm` (provider, model, lần gọi thành công gần nhất, lỗi gần nhất).
