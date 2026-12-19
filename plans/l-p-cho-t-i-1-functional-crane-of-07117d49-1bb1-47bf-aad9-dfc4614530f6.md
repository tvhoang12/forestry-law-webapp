# Plan: chuyển Neo4j từ "kho ghi chú" sang GraphRAG

## Context

Hiện Neo4j chỉ có cây VanBan → Chuong → Dieu → Khoan và quan hệ sửa đổi. Lúc chạy, mỗi câu hỏi chỉ gọi một truy vấn Cypher: `_article_annotations` trong `ai-engine/src/services/rag_service.py` lấy `historical_note` và `vi_du` cho các Điều mà Milvus + BM25 đã chọn. Đồ thị chưa tham gia vào việc truy hồi.

Kho hiện có (151 văn bản, 12.198 đoạn) có sẵn quan hệ chưa được khai thác:
- 911 đoạn dẫn chiếu Điều khác, kiểu "quy định tại Điều X Luật này".
- 1.030 đoạn nhắc số hiệu văn bản khác.
- 658 đoạn thuộc các Điều "Giải thích từ ngữ".

Mục tiêu: dùng các quan hệ này để mở rộng ngữ cảnh của chatbot (GraphRAG), đồng thời mở API "văn bản/Điều liên quan" cho trang văn bản. Báo cáo sẽ được cập nhật cho khớp.

Đã chốt với anh:
- Phạm vi: chatbot cộng API xem quan hệ (danh sách, không trực quan hóa).
- Trích xuất: dùng quy tắc (regex), tất định. Phần LLM để giai đoạn sau, không làm trong plan này.
- Không làm đánh giá so sánh RAG với GraphRAG.

## Giai đoạn 1: Mở rộng lược đồ đồ thị (trích bằng quy tắc)

Thêm file mới `ai-engine/src/services/graph_extract.py`. Mọi hàm ở đây là Python thuần, chạy được mà không cần Neo4j. Tái dùng các hàm sẵn có trong `src/services/legal_text.py`: `find_full_doc_numbers`, `doc_number_key`, `dieu_node_id`, `article_key`, `unique`.

| Nút / quan hệ mới | Quy tắc trích |
|---|---|
| `(Khoan)-[:DAN_CHIEU]->(Dieu)` | "(điểm .. khoản ..) Điều N (của) Luật/Nghị định/Thông tư này": trỏ tới Điều N cùng văn bản. "Điều N của/tại Luật số X" hoặc "Điều N Luật Lâm nghiệp": tra văn bản qua số hiệu. Bỏ qua khi không tìm được Điều đích (đếm vào báo cáo dựng đồ thị). |
| `(VanBan)-[:VIEN_DAN {so_lan}]->(VanBan)` | Số hiệu văn bản xuất hiện trong nội dung đoạn, khớp với văn bản có trong kho, bỏ trường hợp tự trỏ về chính nó |
| `(VanBan)-[:HUONG_DAN]->(VanBan)` | Nghị định hoặc Thông tư có tiêu đề hay phần dẫn "quy định chi tiết / hướng dẫn ... Luật ..." |
| `(ThuatNgu {id, ten, ten_chuan_hoa})-[:DINH_NGHIA_TAI]->(Khoan)` | Khoản trong Điều "Giải thích từ ngữ" có dạng "N. <thuật ngữ> là ...". Chuẩn hóa: chữ thường, gộp khoảng trắng. |
| `(CoQuan)<-[:BAN_HANH_BOI]-(VanBan)` | Lấy từ `issuing_authority`. Nhãn `CoQuan` đã có trong `MANAGED_LABELS`. |
| `(Tinh)<-[:AP_DUNG_TAI]-(VanBan)` | Lấy từ trường `province` của văn bản địa phương |

Sửa `ai-engine/scripts/corpus_to_neo4j.py`:
- `build_graph` gọi `graph_extract` và trả thêm các khóa `references`, `doc_citations`, `guides`, `terms`, `authorities`, `provinces`.
- Thêm constraint cho `ThuatNgu`, `CoQuan`, `Tinh`, và thêm `ThuatNgu`, `Tinh` vào `MANAGED_LABELS`.
- Thêm các câu Cypher UNWIND/MERGE tương ứng trong `write_graph`, theo đúng kiểu ghi theo lô `WRITE_BATCH` đang dùng.
- In ra số nút và số quan hệ theo từng loại. Các số này dùng cho báo cáo.

## Giai đoạn 2: Truy hồi GraphRAG trong chatbot

Thứ hạng hiện tại (`rank_chunks` và `select_top` trong `hybrid_ranker.py`) giữ nguyên. Đồ thị chỉ thêm ngữ cảnh bổ sung, nằm sau top_k.

Trong `rag_service.py`:
- Đổi `_article_annotations` thành `_graph_context(selected, question)`, chạy một truy vấn Cypher gộp, trả về:
  1. Ghi chú sửa đổi và ví dụ, như hiện nay.
  2. Đi 1 bước theo `DAN_CHIEU` từ các Khoản đã chọn: lấy id các Điều được dẫn chiếu mà chưa có trong ngữ cảnh. Lấy tối đa `GRAPH_MAX_REFERENCED_ARTICLES` (mặc định 2), ưu tiên Điều được nhiều đoạn đã chọn trỏ tới.
  3. Thuật ngữ: danh sách `ThuatNgu` được nạp một lần vào bộ nhớ khi kết nối (bằng `ensure_neo4j_connected`). Khớp `ten_chuan_hoa` với câu hỏi theo âm tiết; `syllables` lấy từ `hybrid_ranker`. Lấy tối đa `GRAPH_MAX_TERMS` (mặc định 3) Khoản định nghĩa, ưu tiên thuật ngữ trong văn bản của đoạn top-1.
- Nội dung chữ vẫn lấy từ `CorpusIndex` trong bộ nhớ (`by_article`, `position_of`). Neo4j chỉ trả id, nên không phải trả `noi_dung` qua mạng.
- `search_hybrid` trả thêm `graph` (danh sách Điều dẫn chiếu và thuật ngữ đã thêm) trong kết quả, để dễ gỡ lỗi.

Trong `hybrid_ranker.py`:
- `build_context` nhận thêm `referenced` (nhóm Điều dẫn chiếu) và `definitions`. Hai phần này đứng sau các Điều chính, dưới hai marker mới: `REFERENCE_MARKER = "【ĐIỀU ĐƯỢC DẪN CHIẾU】"` và `DEFINITION_MARKER = "【GIẢI THÍCH TỪ NGỮ】"`.
- Vẫn tôn trọng `CONTEXT_MAX_CHARS`: phần bổ sung bị cắt trước, Điều chính không bao giờ bị cắt.
- `references` có thêm trích dẫn của các Điều bổ sung.

Thêm vào `src/config.py`: `GRAPH_EXPANSION_ENABLED` (mặc định True), `GRAPH_MAX_REFERENCED_ARTICLES`, `GRAPH_MAX_TERMS`. Thêm các biến này vào `ai-engine/.env.example`.

Prompt: thêm một quy tắc vào `SYNTHESIS_RULES` (`multi_agent_graph.py`) và vào prompt trong `rag_service.ask`, nói rằng hai mục mới là ngữ cảnh hỗ trợ, được dùng làm căn cứ và phải trích dẫn đúng Điều của chúng. Node `_node_hybrid_retriever` không cần sửa vì nó gọi `search_hybrid`.

## Giai đoạn 3: API xem quan hệ

AI engine (`src/routers/api_v1.py`, logic để trong một `src/services/graph_query.py` mới):
- `GET /api/v1/graph/document?ref=<số hiệu|tên>`: tìm `document_id` bằng `DocumentRegistry.hints` và `find_full_doc_numbers`. Trả về: sửa đổi / bị sửa đổi, hướng dẫn / được hướng dẫn, viện dẫn / được viện dẫn (kèm `so_lan`), cơ quan, tỉnh, thuật ngữ được định nghĩa.
- `GET /api/v1/graph/article?document_id=&article_no=`: trả về Điều mà nó dẫn chiếu, Điều dẫn chiếu tới nó, và các văn bản sửa đổi kèm `can_cu` và `hieu_luc`.
- Neo4j lỗi thì trả 503, giống `RetrievalUnavailableError`.

Backend (`backend/src/modules/documents/`): thêm `GET /documents/:id/related`. Endpoint lấy `title` của văn bản trong MySQL, gọi tới `AI_SERVICE_URL/api/v1/graph/document?ref=title`, rồi trả nguyên kết quả về. Cách gọi HTTP và timeout tái dùng mẫu trong `chatbot.service.ts` (`getAiServiceUrl`). Swagger ghi đúng mã lỗi.

Frontend: thêm khung "Văn bản liên quan" trong `frontend/src/features/documents/pages/DocumentDetail.jsx`, gọi API qua `features/documents/api`. Khung gồm các nhóm danh sách, nhóm rỗng thì ẩn, và lỗi thì không chặn việc đọc văn bản. Style theo token có sẵn (`tokens.css`).

## Giai đoạn 4: Kiểm thử và triển khai

- Unit test:
  - `ai-engine/tests/unit/test_graph_extract.py` (mới): dẫn chiếu nội bộ, dẫn chiếu sang văn bản khác, thuật ngữ, tự viện dẫn bị loại, Điều đích không tồn tại.
  - Mở rộng `test_corpus_to_neo4j.py` (khóa và số lượng mới).
  - Mở rộng `test_rag_service.py`, dùng driver giả trong `tests/unit/_support.py`: chèn Điều dẫn chiếu và định nghĩa; tôn trọng giới hạn ký tự; tắt cờ thì ngữ cảnh giống bản cũ.
  - Test backend cho endpoint `related`.
- Chạy `pytest ai-engine/tests/unit` và test backend (`npm test` trong `backend`).
- Kiểm thử cục bộ trên môi trường scratchpad (MySQL/Redis riêng, AI qua SSH tunnel):
  - Chạy `python scripts/corpus_to_neo4j.py --recreate` vào Neo4j cục bộ.
  - Hỏi thử 3 câu có dẫn chiếu, ví dụ một câu về xử lý vi phạm mà Điều trả lời dẫn tới Điều khác, và 1 câu hỏi định nghĩa ("rừng phòng hộ là gì").
  - Kiểm tra `graph` trong `/api/v1/rag/search` và kiểm tra khung trên trang văn bản.
- Chạy `scripts/evaluate_retrieval.py` để chắc thứ hạng không đổi, vì đồ thị không đụng vào ranking.
- Triển khai EC2: `git pull`, `docker compose build ai-service backend frontend`, `up -d`, rồi chạy profile `rag-ingest` với `corpus_to_neo4j.py --recreate`. Ghi lại số nút và quan hệ in ra.

## Giai đoạn 5: Sửa báo cáo `bao_cao/` (làm sau Giai đoạn 4, chỉ dùng số đo thật)

Mọi con số (nút, quan hệ, số dẫn chiếu, số thuật ngữ) lấy từ output nạp ở Giai đoạn 4, không ước lượng.

Lưu ý: các số Neo4j hiện ghi trong báo cáo (29 văn bản, 6.246 nút) đã lỗi thời so với kho 151 văn bản, nên cũng được cập nhật luôn.

- **Chương 1** (`01_chuong_1_gioi_thieu.md`): mục tiêu O2 (dòng ~51), phạm vi kỹ thuật (~65) và sản phẩm (~77–78): nói rõ truy hồi lai kết hợp mở rộng theo đồ thị (GraphRAG): dẫn chiếu Điều và thuật ngữ.
- **Chương 2** (`02_chuong_2_cong_nghe.md`):
  - §2.3.1: thêm một đoạn ngắn về GraphRAG, trích Edge et al. 2024 "From Local to Global: A Graph RAG Approach" và khảo sát Peng et al. 2024 "Graph Retrieval-Augmented Generation: A Survey". Nêu lý do chọn mở rộng theo quan hệ có sẵn thay vì tóm tắt cộng đồng.
  - Bảng CSDL (~174): cập nhật số nút và quan hệ.
  - §2.4.3: viết lại bảng `tbl:c2-neo4j` với các nhãn và quan hệ mới; viết lại đoạn "Mỗi câu hỏi chạy một truy vấn Cypher..." thành ba việc của truy vấn đồ thị.
  - Tổng kết (~222): sửa câu về Neo4j.
- **Chương 3** (`03_chuong_3_mo_hinh_ai.md`): bước 6 "Nạp Neo4j" (~20) ghi thêm trích dẫn chiếu và thuật ngữ, kèm số mới; nút "Phân tích ngữ cảnh" (~34) ghi thêm việc thêm Điều được dẫn chiếu và giải thích từ ngữ, kèm giới hạn 2/3.
- **Chương 4** (`04_chuong_4_phan_tich_thiet_ke.md`):
  - Bảng thành phần (~98).
  - Bước truy hồi lai (~425).
  - Mô tả Neo4j (~723).
  - Bảng lỗi (~409): thêm API đồ thị.
  - Thêm 2 endpoint AI và 1 endpoint backend vào phần đặc tả API, và use case "Xem văn bản liên quan" nếu chương có danh sách use case.
  - Cập nhật hình `bao_cao/hinh/src/c3_erd_neo4j.puml` (thêm ThuatNgu, CoQuan, Tinh và các quan hệ mới) và `c3_tt_nap_kho.puml` (thêm bước trích quan hệ). Dựng lại bằng `bao_cao/hinh/build.sh`.
- **Chương 5** (`05_chuong_5_cai_dat.md`): sửa ~26, ~50 (số liệu Neo4j thật, phiên bản), ~54, ~57.
- **Chương 7** (`07_ket_luan_kien_nghi.md`): kết quả (~6) thêm GraphRAG. Kiến nghị "Khai thác thêm quan hệ..." (~28) đổi thành: trích thực thể và chủ thể bằng LLM, cùng đánh giá định lượng đóng góp của đồ thị.
- **Tài liệu tham khảo**: thêm 2 mục vào `08_tai_lieu_tham_khao.md` và `tai_lieu.bib` theo đúng định dạng hiện có.
- Dựng lại `do_an.docx` theo quy trình build hiện có của `bao_cao/build`. Kiểm tra tham chiếu chéo (`@tbl`, `@fig`, `sec:`) không gãy.

## File chính

- `ai-engine/src/services/graph_extract.py` (mới), `ai-engine/src/services/graph_query.py` (mới)
- `ai-engine/scripts/corpus_to_neo4j.py`, `ai-engine/src/services/rag_service.py`, `ai-engine/src/services/hybrid_ranker.py`, `ai-engine/src/services/multi_agent_graph.py`, `ai-engine/src/config.py`, `ai-engine/src/routers/api_v1.py`
- `backend/src/modules/documents/documents.{controller,service}.ts`
- `frontend/src/features/documents/pages/DocumentDetail.jsx`, `frontend/src/features/documents/api/*`
- `bao_cao/0[1-5,7,8]_*.md`, `bao_cao/tai_lieu.bib`, `bao_cao/hinh/src/c3_erd_neo4j.puml`, `c3_tt_nap_kho.puml`
