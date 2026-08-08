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
