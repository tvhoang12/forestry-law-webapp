# AI Engine — Forestry Law Web App

Dịch vụ FastAPI (cổng 8001) và các script dữ liệu cho chatbot pháp luật: truy hồi lai Milvus + BM25,
đồ thị Neo4j, mô hình ngôn ngữ Qwen qua API tương thích OpenAI (`LLM_PROVIDER`). Không dùng Gemini.

## Cấu trúc

```
ai-engine/
├── corpus/rag_corpus.json      # Kho RAG một file (rag_corpus_v3): nguồn duy nhất cho Milvus và Neo4j, có trong image
├── data_RAG_new.zip            # Dữ liệu nguồn (processed/*.json, raw_crawled/*.md) để dựng lại kho; không vào image
├── scripts/
│   ├── rag_pipeline.py         # Chu trình dữ liệu: build → validate → milvus → neo4j (nhóm "ingest", "all")
│   ├── build_rag_corpus.py     # Dựng corpus/rag_corpus.json từ dữ liệu nguồn (báo cáo nằm trong file)
│   ├── legal_parser.py         # Tách toàn văn bản thô thành Chương/Điều/Khoản, chia Khoản dài
│   ├── json_to_milvus.py       # Nhúng theo cửa sổ token, nạp collection Milvus (có manifest)
│   ├── corpus_to_neo4j.py      # Nạp đồ thị VanBan/Chuong/Dieu/Khoan, id Điều {document_id}::D{n}
│   ├── evaluate_retrieval.py   # hit@k, MRR, quét ngưỡng trên eval/retrieval_eval.jsonl
│   ├── luatlamnghiep_2026.json # Ghi chú lịch sử sửa đổi của Luật Lâm nghiệp (đầu vào của build)
│   ├── article_examples.json   # Ví dụ minh hoạ theo Điều (đầu vào của build, chỉ ví dụ đã duyệt vào kho)
│   └── json_to_neo4j.py, update_neo4j_comprehensive.py, hybrid_gemini_cli.py  # Script cũ, đã ngừng dùng (thoát với lỗi)
├── src/services/
│   ├── legal_text.py           # Chuẩn hóa văn bản, định danh Điều/Khoản, tách từ (thuần Python)
│   ├── corpus_store.py         # Lược đồ, đọc/ghi và kiểm tra file kho (sha256, trường suy ra lúc đọc)
│   ├── hybrid_ranker.py        # BM25 + vector + RRF, ưu tiên trích dẫn, ngưỡng bằng chứng (thuần Python)
│   └── rag_service.py          # Milvus/Neo4j + ghép ngữ cảnh cho LLM
├── data/                       # Dữ liệu nguồn đã giải nén: processed/, raw_crawled/ (gitignored)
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

File `corpus/rag_corpus.json` (lược đồ `rag_corpus_v3`, khoảng 12 MB) là nguồn duy nhất cho Milvus và Neo4j.
Nó chứa toàn văn 151 văn bản (68 văn bản địa phương của 27 tỉnh, thành) tách bằng `legal_parser.py` từ bản thô `raw_crawled/*.md` và
`raw_crawled/official_2026/` (văn bản lấy từ nguồn chính thức, xem mục dưới), cùng Luật Lâm nghiệp 16/2017/QH14
bản hợp nhất lấy từ `processed/` (kèm ghi chú sửa đổi). Văn bản hợp nhất chính thức (VBHN) thay cho văn bản gốc
cùng số; chú thích của VBHN được gắn vào Khoản tương ứng. `scripts/corpus_status.json` ghi mốc ngày xét hiệu lực
(`as_of`), văn bản chính thức không nạp (`official_skip`), văn bản bỏ khỏi kho vì hết hiệu lực (`drop`) và ghi
chú hiệu lực thêm vào nhãn (`label_notes`); văn bản có ngày hiệu lực sau `as_of` mang `legal_status`
`not_yet_in_force` và nhãn "chưa có hiệu lực, áp dụng từ …". Mỗi đoạn là một Khoản
(hoặc phần dẫn của Điều) với `chunk_id` ổn định `{document_id}::D{điều}::{khoản}`; Khoản dài hơn 3.000 ký tự
được chia phần (`...::K2.p1`, `...::K2.p2`). Mỗi văn bản chỉ ghi một lần; trích dẫn, `embedding_text` và
`context_text` tính lại khi đọc. Mỗi đoạn nằm trên một dòng nên `git diff` chỉ đúng đoạn đã đổi. `corpus_sha256`
phát hiện file bị sửa tay; báo cáo lần dựng (kết quả tách từng văn bản, các lỗi nguồn đã sửa, cảnh báo) nằm
trong khóa `report`. Lược đồ đầy đủ ở đầu `src/services/corpus_store.py`. Bước nào lỗi thì chu trình dừng.

```bash
# Trên máy chủ (dịch vụ rag-ingest, profile "ingest" trong docker-compose.yml): nạp kho có sẵn trong image
docker compose --profile ingest run --rm rag-ingest ingest              # lần đầu với collection/đồ thị trống
docker compose --profile ingest run --rm rag-ingest ingest --recreate   # nạp lại, xóa collection và nút cũ
docker compose restart ai-service                                       # dựng lại kho BM25 trong bộ nhớ

# Trên máy phát triển: dựng lại kho khi dữ liệu nguồn đổi, rồi commit corpus/rag_corpus.json
python -X utf8 scripts/rag_pipeline.py build --data-dir data   # hoặc không có --data-dir: đọc data_RAG_new.zip
python -X utf8 scripts/rag_pipeline.py validate
python -X utf8 scripts/rag_pipeline.py milvus [--recreate] [--overlap 32]
python -X utf8 scripts/rag_pipeline.py neo4j [--recreate]
python -X utf8 scripts/rag_pipeline.py extract                 # tùy chọn: giải nén zip vào data/ để xem nguồn
```

#### Ví dụ minh hoạ theo Điều

`scripts/article_examples.json` chứa tình huống giả định cho từng Điều (`document_id`, `article_key`,
`article_title`, `status`, `text`). `build` chỉ đưa vào kho các ví dụ `"status": "reviewed"`; thêm
`--include-draft-examples` để thử cả ví dụ `draft`. Build báo lỗi khi ví dụ trỏ tới Điều không có trong kho
hoặc `article_title` khác tiêu đề hiện tại của Điều (Điều đã bị sửa, cần đọc lại ví dụ). Ví dụ được ghi vào
thuộc tính `vi_du` của nút `Dieu` trong Neo4j và gắn dưới Điều tương ứng trong ngữ cảnh, với nhãn
`【VÍ DỤ MINH HOẠ (TÌNH HUỐNG GIẢ ĐỊNH)】`. Sau khi duyệt: chạy `build`, commit kho, rồi trên máy chủ chạy
`rag-ingest neo4j --recreate` và khởi động lại ai-service (Milvus không cần nạp lại vì ví dụ không được nhúng).

Collection Milvus phải đặt tên mới (ví dụ `MILVUS_COLLECTION=luat_lam_nghiep_v3`); collection theo lược đồ
cũ không được nạp. Mô tả collection chứa manifest (lược đồ, sha256 của kho, số đoạn, số cửa sổ, mô hình
embedding); ai-service từ chối collection lệch lược đồ, lệch mô hình hoặc nạp dở dang.

### Thu thập văn bản mới từ nguồn chính thức

`scripts/crawl_official_documents.py` chỉ tải từ Công báo Chính phủ (congbao.chinhphu.vn), Hệ thống văn bản
Chính phủ (vanban.chinhphu.vn, datafiles.chinhphu.vn) và Cơ sở dữ liệu quốc gia về pháp luật (vbpl.vn, trang chi tiết
công khai; văn bản chỉ có PDF trên vbpl.vn thì bỏ qua). Kết quả nằm trong `data/raw_crawled/official_2026/` để duyệt,
không tự ghi vào kho RAG; sau khi duyệt, chép các tệp `.md` và `documents_index.json` vào `data_RAG_new.zip`
(dưới `data/raw_crawled/official_2026/`) rồi chạy `build`. Cần `pdftotext` (poppler) và `soffice` (đổi .doc sang .docx).

```bash
python3 -I -X utf8 scripts/crawl_official_documents.py all            # crawl + tách; hoặc crawl / parse
python3 -I -X utf8 scripts/crawl_official_documents.py all --only tt_63_2026_tt_bnnmt
```

Trong thư mục kết quả: bản `.md` theo loại văn bản, tệp gốc trong `originals/`, `documents_index.json`,
`parsed/*.json` (Khoản theo `legal_parser`, kèm `consolidation_notes` lấy từ chú thích văn bản hợp nhất),
`parse_report.json` và `REVIEW.md` (hiệu lực, văn bản trong kho bị thay thế, đối chiếu Word với PDF Công báo,
lỗi in của nguồn đã sửa). Danh mục văn bản nằm trong `scripts/official_catalog.json`: mỗi mục có `vbcp_docid`
(trang vanban.chinhphu.vn) và/hoặc `congbao` (đường dẫn Công báo); mục chỉ có `congbao` lấy metadata từ trang Công báo.
Mục có `vbpl` (trang chi tiết vbpl.vn) lấy cả metadata và toàn văn từ trang đó, chỉ nhận văn bản "Còn hiệu lực" trừ khi
có `allow_status`; mục có `province` là văn bản địa phương, lưu dưới `dia_phuong/`, nhãn kèm cơ quan ban hành và bị
hybrid_ranker giảm trọng số khi câu hỏi không nêu tỉnh, thành đó. Văn bản chỉ "Ban hành kèm theo" một Quy định/Quy chế
được ghi `articles_from_attachment: true`: các Điều lấy từ phần kèm theo.
Mục có `skip` không được tải, lý do ghi trong REVIEW.md.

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
# Kiểm thử ngoại tuyến (file kho, dựng lại từ zip ra đúng sha256, tách văn bản, chia cửa sổ, đồ thị, xếp hạng,
# rag_service với bản giả)
python -X utf8 -m unittest discover -s tests/unit -v
```

## Lưu ý

- Dữ liệu nguồn trong `data/` nằm trong `.gitignore`; `build` đọc thẳng `data_RAG_new.zip` khi không có `--data-dir`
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

Endpoint `/health` chỉ trả HTTP 200 khi embedding model đã nạp, collection Milvus đúng lược đồ `rag_corpus_v3` đã nạp và kho BM25 trong bộ nhớ đã dựng (`dependencies.corpus_index`, lý do lỗi ở `dependencies.corpus_error`). Vì backend chờ ai-service healthy, phải chạy `rag-ingest` trước lần khởi động đầu tiên. Trạng thái mô hình ngôn ngữ nằm ở trường `dependencies.llm` (provider, model, lần gọi thành công gần nhất, lỗi gần nhất).
