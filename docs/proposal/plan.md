# Kế hoạch đồ án / Thesis plan

Trạng thái / Status: nháp / draft

- Ngày lập: 2026-12-02
- Mã nguồn được khảo sát: nhánh `main`, commit `cd561c3` (2026-11-06). Mọi nhận xét về mã dưới đây là kết quả đọc mã tại commit này, **chưa chạy thử**.
- Cập nhật 2026-12-02: luồng chatbot đa tác tử đã được sửa trong mã (chưa commit). Kiểm thử ngoại tuyến với máy chủ LLM giả và Milvus, Neo4j giả đã đạt. Chưa kiểm chứng với Qwen thật trên server. Xem D-09, D-10, D-12 và D-18 đến D-22 trong `decisions.md`.
- Cập nhật 2026-12-05: đối chiếu với nhánh `main` tại commit `c65bc37` (worktree `main-fixes`, chưa push, chưa gắn tag). Từ `ef20a44` đến `c65bc37`, mã đã sửa B1–B16 trong `ra_soat_ma_ef20a44.md`, thêm thu hồi JWT khi đăng xuất và kho RAG một file `ai-engine/corpus/rag_corpus.json`. Đã sửa theo mã này: các dòng R1.x, R2.3, R5.x, R6.1, R7.x; artifact A1, A2, A4, A7 đến A10, A13; mục "Chỗ tài liệu và mã không khớp", khoảng trống và giả định. Chưa chạy trên server nên chưa có số liệu đánh giá nào. Quyết định mới D-23 đến D-27 nằm trong `decisions.md`, chờ sinh viên xác nhận.
- Vị trí file: theo yêu cầu, kế hoạch nằm ở `docs/proposal/`. Skill `bachelor-thesis-writing` mặc định tìm `docs/plan.md`, nên khi dùng skill đó cần chỉ cho nó đường dẫn này.

## Bối cảnh của kế hoạch

| Mục | Giá trị |
|---|---|
| Tên đề tài được giao | [MISSING: tên đề tài chính thức trên phiếu giao đề tài] |
| Trường, khoa, mẫu trình bày | [MISSING: trường/khoa và quy định trình bày] |
| Giảng viên hướng dẫn | [MISSING] |
| Loại đồ án | `build` (giả định, chờ sinh viên xác nhận). Sản phẩm chính là hệ thống web. Phần RAG cần thêm đánh giá thực nghiệm. Xem quyết định D-01 trong `decisions.md`. |
| Cá nhân hay nhóm | [MISSING]. Lịch sử git có 4 tên tác giả: `tvhoang12` và `hoangtv` (backend, AI, phần lớn frontend), `Nguyennh2004` (frontend, trang quản trị), `minhkhiem2004` (module thanh toán SePay). Nếu là đồ án nhóm, mỗi dòng trong chuỗi luận điểm cần cột người phụ trách, và bảng phân công phải khớp lịch sử git. |
| Thứ tự làm việc | Sản phẩm đã có trước, mục tiêu được viết sau. Đồ án cần nói rõ điều này. Các mục tiêu dưới đây được đề xuất từ mã nguồn để sinh viên xác nhận, sửa hoặc bỏ. |

## Mục tiêu (đề xuất từ mã nguồn, chờ sinh viên xác nhận)

| Mã | Nội dung | Đánh giá thế nào | Cơ sở của ngưỡng |
|---|---|---|---|
| O1 | Xây dựng kho văn bản pháp luật lâm nghiệp có cấu trúc theo Điều/Khoản, kèm thông tin hiệu lực và lịch sử sửa đổi. | Thống kê độ phủ so với văn bản gốc. Kiểm tra thủ công một mẫu đoạn: đúng ranh giới Điều/Khoản, đúng nội dung, đúng ghi chú sửa đổi. | [MISSING: cỡ mẫu kiểm tra và tỉ lệ đúng chấp nhận được, dựa trên cơ sở nào] |
| O2 | Tìm đúng điều luật liên quan cho câu hỏi tiếng Việt bằng tìm kiếm lai: vector Milvus, cộng điểm theo số Điều và từ khóa, làm giàu bằng Neo4j. | Bộ câu hỏi có nhãn điều luật đúng. Đo Hit@k, Recall@k, MRR. So sánh các cấu hình truy hồi đã cố định trước khi chạy. | [MISSING: cơ sở ngưỡng]. Có thể chỉ so sánh giữa các cấu hình, không đặt ngưỡng tuyệt đối: sinh viên quyết định. |
| O3 | Sinh câu trả lời trích dẫn đúng Điều/Khoản trong ngữ cảnh truy hồi, không thêm thông tin ngoài ngữ cảnh, và báo "không tìm thấy" khi câu hỏi nằm ngoài kho. | Chấm thủ công một mẫu câu trả lời theo tiêu chí viết trước khi chấm. Có nhóm câu hỏi ngoài phạm vi. Ghi rõ ai chấm. | [MISSING] |
| O4 | Hội thoại nhiều lượt: viết lại câu hỏi phụ thuộc ngữ cảnh và kiểm duyệt bản nháp cho gói trả phí. | Bộ hội thoại nhiều lượt. So sánh truy hồi có và không viết lại câu hỏi. Đếm số bản nháp bị kiểm duyệt từ chối và được sửa. | [MISSING]. Mã hiện tại có lỗi, xem mục "Chỗ tài liệu và mã không khớp". Giữ, sửa hay đưa ra ngoài phạm vi là quyết định của sinh viên. |
| O5 | Ứng dụng web cho người dùng và quản trị viên: tài khoản, tra cứu văn bản, tin tức, lịch sử hội thoại, quản trị nội dung, khóa API cho nhà phát triển. Đặt lịch tư vấn đã tắt trong mã (R5.3, D-23). | Ca kiểm thử chức năng gắn với từng yêu cầu R5.x, ghi kết quả đạt/không đạt kèm môi trường. | Không cần ngưỡng số. |
| O6 | Gói dịch vụ có hạn mức token và thanh toán qua SePay. | Test tích hợp hiện có (ca 1.2, 1.3) và kịch bản thanh toán ở môi trường thử. | Không cần ngưỡng số. |
| O7 | Bảo mật và an toàn khi truy cập đồng thời: chống IDOR, chống SQL injection, khóa API lưu dạng băm, không mất cập nhật số dư token, đăng xuất thu hồi phiên. | Chạy `backend/test/security-concurrency.spec.js` và lưu log. Nêu đúng mức đồng thời thực tế của test. | Không cần ngưỡng số. |
| O8 | Triển khai toàn bộ hệ thống bằng Docker Compose trên máy chủ cấu hình giới hạn. | Log triển khai, bộ nhớ từng container, thời gian phản hồi chatbot trên một tập câu hỏi. | [MISSING: cấu hình máy đích và cơ sở cho ngưỡng thời gian phản hồi và bộ nhớ] |

## Chuỗi luận điểm / Claim chain

Trạng thái / State: `have`, `partial`, `missing`. Ghi `post hoc` cho ngưỡng đặt sau khi đo.
Mark a threshold set after measuring as `post hoc`.

Tên mục theo cấu trúc đồ án dạng `build`: Mở đầu, C1 Vấn đề và hệ thống hiện có, C2 Cơ sở lý thuyết và công nghệ, C3 Phân tích và thiết kế, C4 Cài đặt, C5 Kiểm thử và đánh giá, Kết luận. Quy định của trường được ưu tiên hơn cách đặt tên này.

| Mục tiêu / Objective | Yêu cầu / Requirement | Artifact | Đánh giá, bằng chứng / Evaluation, evidence | Mục / Section | Trạng thái / State |
|---|---|---|---|---|---|
| — | Bằng chứng nhu cầu: ai cần tra cứu luật lâm nghiệp và đang gặp khó gì | — | [MISSING: nguồn sinh viên đã đọc hoặc khảo sát] | Mở đầu, C1 | missing |
| — | So sánh với hệ thống tương tự theo tiêu chí nêu rõ | — | [MISSING: danh sách hệ thống, tiêu chí, nguồn] | C1 | missing |
| O1 | R1.1 Luật Lâm nghiệp 16/2017/QH14 bản hợp nhất (sửa đổi bởi 16/2023, 31/2024, 146/2025) chia theo Điều/Khoản | A1, A2 | Kho v3 có 422 đoạn cho luật này, lấy từ bản processed. Khi dựng kho, các lỗi đã biết của bản processed được sửa và liệt kê trong `report.consolidated_law_fixes` của file kho: tiêu đề 8 Điều theo lệnh sửa đổi, 7 "Phần dẫn" thành Khoản 1, Điều 252 Luật Đất đai tách khỏi Điều 75 Luật Giá, 28 số hiệu bị cắt khóa Quốc hội. Báo cáo dựng đếm đủ 108/108 Điều so với bản thô năm 2017. Kiểm tra mẫu thủ công: [MISSING] | C3, C4, C5 | partial |
| O1 | R1.2 Nghị định, Thông tư hướng dẫn (28 văn bản) | A1, A2 | Kho v3 có toàn văn 28 văn bản (4.365 đoạn), tách từ bản thô `raw_crawled/*.md` bằng `legal_parser.py`. Văn bản nào không tách được thành dãy Điều liên tục thì bước dựng kho dừng với lỗi. Đối chiếu tự động với 203 bản ghi mẫu của processed: 168 khớp hoàn toàn, 21 nằm trong một đoạn của kho, 14 không có (các ca đã xem đều do bản ghi mẫu sai). Kiểm tra mẫu với văn bản chính thức: [MISSING] | C3, C4, C5 | partial: phạm vi chờ xác nhận (D-06) |
| O1 | R1.3 Ghi chú lịch sử sửa đổi đúng với văn bản sửa đổi | A1, A2, Neo4j | Đối chiếu mẫu với văn bản sửa đổi. Kết quả: [MISSING]. Phát hiện khi dựng kho v3: Điều 20, 44, 53, 56 đã bị sửa (theo Luật 146/2025 hoặc Luật Đất đai 2024) nhưng chưa có ghi chú sửa đổi (G15) | C5 | missing |
| O2 | R2.1 Trả về top-k điều luật liên quan | A3 (`/api/v1/rag/search`) | Hit@k, Recall@k, MRR trên A9, chạy bằng A10 | C5 | missing: A9, A10 đã có bản nháp, chưa chạy trên server |
| O2 | R2.2 Câu hỏi nêu đích danh "Điều X" trả về đúng Điều X | A3 | Tỉ lệ đúng trên nhóm câu hỏi có số Điều trong A9 | C5 | missing |
| O2 | R2.3 So sánh cấu hình truy hồi | A3, A10 | Truy hồi hiện tại là BM25 cộng vector Milvus, hợp nhất bằng RRF, ưu tiên Điều được nêu kèm văn bản (D-24). Bảng so sánh ít nhất: chỉ BM25 (chế độ `lexical` của A10); chỉ vector; lai (chế độ `service`). [MISSING: A10 chưa có chế độ chỉ vector] | C3, C5 | missing |
| O3 | R3.1 Câu trả lời trích dẫn Điều/Khoản có trong ngữ cảnh truy hồi | A3 (`/api/v1/rag/chat`), A4 | Chấm thủ công trên A11 | C5 | missing: mã đã sửa, chưa có số liệu |
| O3 | R3.2 Câu hỏi ngoài phạm vi kho được báo "không tìm thấy" | A3 | Nhóm câu hỏi ngoài phạm vi trong A9 | C5 | missing |
| O3 | R3.3 Ghi lại đường xử lý thực tế của từng câu trả lời | A4 (cột `retrievalMethod` của bảng `ChatMessages`) | Thống kê `retrievalMethod` trong lúc chạy đánh giá, để chứng minh câu trả lời đi qua RAG | C5 | have (cơ chế), missing (số liệu) |
| O4 | R4.1 Viết lại câu hỏi phụ thuộc ngữ cảnh | A3 (`multi_agent_graph.py`) | Bộ hội thoại nhiều lượt, so sánh truy hồi có và không viết lại | C5 | missing: mã đã sửa, chưa có số liệu |
| O4 | R4.2 Kiểm duyệt bản nháp, tối đa 2 vòng, cho gói trả phí | A3 | Đếm số lần từ chối và sửa | C5 | missing: mã đã sửa, chưa có số liệu |
| O5 | R5.1 Đăng ký, xác minh mã, quên và đặt lại mật khẩu, đăng nhập, đăng xuất, OAuth Google và GitHub | A4 (`auth`, `user`), A5, A13 | Ca kiểm thử chức năng | C3, C4, C5 | partial: có mã và kịch bản trong A13, chưa chạy với hệ thống thật |
| O5 | R5.2 Tra cứu văn bản pháp luật và tin tức | A4 (`documents`, `news`), A5 | Ca kiểm thử chức năng | C3, C4, C5 | partial |
| O5 | ~~R5.3 Đặt lịch tư vấn~~ | A4 (`appointments`, không được mount) | — | — | ngoài phạm vi: tính năng đã tắt ở backend và frontend, commit `10a531d` (D-23, chờ xác nhận) |
| O5 | R5.4 Phiên hội thoại: tạo, xem lịch sử, đổi tên, xóa | A4 (`chatbot`), A5 | Ca kiểm thử chức năng | C3, C4, C5 | partial |
| O5 | R5.5 Quản trị: tài khoản, văn bản, tin tức, khóa API, duyệt đề xuất nội dung | A4, A5 (`/admin/*`) | Ca kiểm thử chức năng | C3, C4, C5 | partial |
| O5 | R5.6 Khóa API cho nhà phát triển: tiền tố `flapikey-`, lưu băm SHA-256, thu hồi, ghi nhật ký; khóa chỉ dùng được cho chatbot, nơi khác trả 403 `API_KEY_NOT_ALLOWED` | A4 (`api-key`), `docs/API_KEY_MODULE.md` | Ca kiểm thử chức năng | C3, C4, C5 | partial |
| O6 | R6.1 Hạn mức token mỗi ngày (đặt lại lúc 00:00 UTC) theo gói `free` 10.000, `plus` 100.000, `pro` 500.000, `max` 2.000.000 token; trừ tới hết số dư rồi chặn. Gói `plus`, `pro`, `max` được chatbot coi là gói trả phí: 8 đoạn ngữ cảnh và kiểm duyệt bản nháp; `free` 5 đoạn. `premium`, `business` là cấu hình cũ đã comment trong mã | A4 (`subscription`; dữ liệu gói trong `database/migrations/2026_add_subscription_tokens_and_proposals.sql`), A8 | Ca 1.2 của A8 | C3, C5 | partial: có test, chưa lưu kết quả |
| O6 | R6.2 Thanh toán SePay: gói trả phí chỉ kích hoạt khi IPN xác nhận đơn (xác thực `X-Secret-Key`, đối chiếu số tiền), IPN trùng không cấp token hai lần | A4 (`payment`), A8 | Ca 1.3, 1.4 của A8, thêm kịch bản ở môi trường thử của SePay | C3, C4, C5 | partial |
| O7 | R7.1 Người dùng không xem hoặc xóa được dữ liệu của người khác (IDOR) | A4, A8 | Ca 2.1 đến 2.3 của A8 | C5 | partial |
| O7 | R7.2 Chống SQL injection bằng truy vấn tham số | A4, A8 | Ca 3.1, 3.2 của A8 | C5 | partial |
| O7 | R7.3 Không có bí mật trong mã nguồn; khóa backdoor và token giả đã gỡ (commit `4cd93e0`) | `.env.example`, A4 | Rà cấu hình, ghi kết quả. Còn việc đổi các secret SePay từng bị commit | C3, C5 | partial |
| O7 | R7.4 Đăng xuất làm JWT mất hiệu lực ở mọi guard; không kiểm tra được danh sách thu hồi thì từ chối (D-25) | A4 (`session-revocation.util.ts`, migration `2026_add_revoked_sessions.sql`), A13 | Ca đăng xuất trong A13; chạy và lưu log | C3, C5 | partial: có mã và kịch bản, chưa chạy |
| O8 | R8.1 Chạy được 9 dịch vụ bằng Docker Compose | A7 | Log triển khai trên máy đích | C4, C5 | missing |
| O8 | R8.2 Thời gian phản hồi chatbot [MISSING: ngưỡng và cơ sở] | A3, A4, A10 | Đo trên tập câu hỏi cố định, ghi cấu hình máy | C5 | missing |
| O8 | R8.3 Bộ nhớ trong giới hạn của máy đích [MISSING: cấu hình máy đích] | A7 | Số liệu bộ nhớ từng container | C5 | missing |

## Artifact

Nên gắn tag git cho phiên bản mã và dữ liệu dùng để đánh giá, rồi ghi tag đó vào bảng này. Kết quả đo phải trỏ về đúng tag.

| Mã / ID | Loại / Type | Vị trí, phiên bản / Location, version |
|---|---|---|
| A1 | Kho dữ liệu pháp luật | `ai-engine/corpus/rag_corpus.json`: lược đồ `rag_corpus_v3`, 29 văn bản, 4.787 đoạn, `corpus_sha256` bắt đầu bằng `390f1f5a3c98`, commit `c65bc37`. Dựng từ `ai-engine/data_RAG_new.zip` (`processed/`: 29 file JSON; `raw_crawled/`: 28 file Markdown, 1 file .txt, 29 file .doc gốc) và `ai-engine/scripts/luatlamnghiep_2026.json` (ghi chú sửa đổi, 421 bản ghi). Dựng lại từ zip ra đúng sha256 (test `RebuildTest`). Manifest của collection Milvus ghi sha256 này, nên biết bản nào đã nạp. Kho cũ (624 đoạn) không còn dùng. |
| A2 | Mã xử lý dữ liệu | `ai-engine/scripts/`: `build_rag_corpus.py` (dựng kho), `legal_parser.py` (tách Chương, Điều, Khoản từ bản thô), `rag_pipeline.py` (dựng, kiểm tra, nạp), `json_to_milvus.py`, `corpus_to_neo4j.py`; `ai-engine/src/services/corpus_store.py` (lược đồ, đọc và kiểm tra kho). Các script crawl, chuyển đổi, làm giàu 5W1H cũ vẫn còn |
| A3 | Dịch vụ AI | `ai-engine/src/` (FastAPI, cổng 8001): embedding, tìm kiếm lai BM25 + vector (`hybrid_ranker.py`), sinh câu trả lời, điều phối đa tác tử |
| A4 | Backend | `backend/src/` (NestJS, 10 module, 9 được mount; `appointments` tắt) |
| A5 | Frontend | `frontend/src/` (React, Vite) |
| A6 | Lược đồ cơ sở dữ liệu | `database/init.sql`, `database/migrations/` |
| A7 | Cấu hình triển khai | `docker-compose.yml` (9 dịch vụ và dịch vụ nạp dữ liệu `rag-ingest`), `deploy.sh`, Dockerfile của từng phần |
| A8 | Test bảo mật và đồng thời | `backend/test/security-concurrency.spec.js` (9 ca, sửa ở commit `75f8352`) |
| A9 | Bộ câu hỏi đánh giá có nhãn | Bản nháp `ai-engine/scripts/eval/retrieval_eval.jsonl`: 42 câu (32 hỏi theo nội dung, 4 nêu số Điều, 6 ngoài phạm vi), mỗi câu một Điều đúng. Có từ commit `f5d9602` (đợt sửa B12–B16 bằng công cụ AI), chưa có người kiểm tra nhãn. Nhãn soạn khi kho chỉ có Luật Lâm nghiệp và bản ghi mẫu, nên chưa tính các Điều của Nghị định, Thông tư cũng trả lời đúng câu hỏi |
| A10 | Script đánh giá và file kết quả | `ai-engine/scripts/evaluate_retrieval.py`: hit@k, MRR, quét ngưỡng; chế độ `service` (Milvus + BM25, chạy trong container) và `lexical` (chỉ BM25, ngoại tuyến). File kết quả: chưa có |
| A11 | Bảng chấm câu trả lời | Chưa có |
| A12 | Log chạy test, triển khai, đo hiệu năng | Chưa có |
| A13 | Kịch bản kiểm thử API | `tools/api-test/api-test.sh` (commit `04f6632`, cập nhật ở `0073659`). Mới kiểm tra cú pháp bằng `bash -n`, chưa chạy với hệ thống thật |

## Chỗ tài liệu và mã không khớp

Đọc mã tại `cd561c3`, chưa chạy thử. Cần chạy lại để xác nhận trước khi đưa vào đồ án. Mục 1 đến 3 đã được sửa trong mã ngày 2026-12-02; nguyên nhân là lần gộp nhánh `b10658f` ngày 2026-10-30 đưa ba file của dịch vụ AI về bản cũ còn dùng Gemini.

1. **Đường hội thoại đa tác tử không chạy được.** Trong `multi_agent_graph.py`, hàm `chat()` dùng `settings.GEMINI_MODEL` trước khối `try`, nhưng thuộc tính này đã bị comment trong `config.py`. Endpoint `/api/v1/rag/chat` vì vậy sẽ trả lỗi 500. Ngoài ra `_node_context_analyzer` và `_call_gemini_raw` được gọi nhưng không được định nghĩa.
2. **Câu trả lời thực tế có thể không đi qua RAG.** Khi `/rag/chat` lỗi, backend chuyển sang gọi thẳng mô hình qua tunnel với lời nhắc hệ thống chung, không kèm điều luật truy hồi. Nhãn ghi lại là `REMOTE_VLLM_TUNNEL`.
3. **Dịch vụ AI không gọi được mô hình ngôn ngữ trong cấu hình Docker.** `docker-compose.yml` đặt `LLM_PROVIDER=tunnel`, nhưng `ai-engine/src` không có mã dùng tunnel. Thư viện `llama-cpp-python` bị comment trong `requirements.txt` và Dockerfile. Khi đó `/rag/ask` trả về câu thông báo "Đang khởi tạo mô hình cục bộ" như một câu trả lời hợp lệ.
4. **Mô hình ngôn ngữ trong tài liệu khác với mã.** README và `PROJECT_RULES.md` ghi Google Gemini. Mã hiện dùng Qwen 4B và Gemini đã bị comment từ commit `687a9f9`.
5. **Kiến trúc trong README đã cũ.** Sơ đồ không có dịch vụ AI, Milvus, Neo4j. README ghi ai-engine chỉ là script không có cổng, trong khi mã là microservice cổng 8001. `docker-compose.yml` có 9 dịch vụ.
6. **Tài liệu cũ trong `docs/`.** `docs/explain_step.md` và `docs/user.md` mô tả SQL Server và cấu trúc thư mục cũ. Không dùng làm nguồn cho chương thiết kế nếu chưa đối chiếu.
7. **Tên test không khớp nội dung.** Nhóm test ghi "1,000 req/s Simulation" nhưng ca 1.1 chỉ chạy 15 yêu cầu đồng thời.
8. **Máy đích triển khai không thống nhất.** `deploy.sh` ghi VPS 4 GB RAM. `ai-engine/models/README.md` ghi máy Azure `Standard_B4as_v2`. `docker-compose.yml` cho riêng dịch vụ AI giới hạn 8192 MB.
9. **Có ba phiên bản dữ liệu.** `json_to_milvus.py` chọn file đầu tiên tìm thấy theo thứ tự ưu tiên, nên chưa biết bản nào đang nằm trong Milvus.
10. **Con số không có cơ sở trong mã.** Chú thích của `detect_thinking_need` ghi "10% - 15%" câu hỏi phức tạp. Không có dữ liệu nào trong repo cho con số này, nên không đưa vào đồ án nếu không đo.

Cập nhật 2026-12-05, theo mã tại `c65bc37`:

- Mục 4, 5, 6 đã sửa ở commit `6b990b4` (README, `docs/user.md`, `docs/explain_step.md` và các file liên quan).
- Mục 7 đã sửa ở commit `75f8352`: test chuyển sang `security-concurrency.spec.js`, không còn tên "1,000 req/s".
- Mục 9 không còn: kho chỉ có một file `corpus/rag_corpus.json`, và manifest của collection Milvus ghi `corpus_sha256` của bản đã nạp.
- Mục 8 vẫn mở: `ai-engine/models/README.md` ghi cấu hình máy chủ thật cần nhóm xác nhận.
- Mục 10 chưa đối chiếu lại.

## Còn thiếu / Gaps

| Mã | Cần gì / What is needed | Lấy từ đâu / Where from | Thuộc mục / For section |
|---|---|---|---|
| G1 | Xác nhận đường sinh câu trả lời chạy với Qwen thật: chạy `ai-engine/tests/test_multi_agent_chat.py` trên server và lưu log. Mã đã sửa ngày 2026-12-02. | Server của sinh viên | C4, C5 |
| G2 | Xác nhận phạm vi kho dữ liệu (D-06). Kho v3 đã có toàn văn 28 văn bản hướng dẫn | Sinh viên, giảng viên | C3, C5 |
| G3 | Bộ câu hỏi đánh giá có nhãn điều luật đúng (A9): câu hỏi thường, câu hỏi nêu số Điều, câu hỏi ngoài phạm vi, hội thoại nhiều lượt nếu giữ O4. Đã có bản nháp 42 câu; cần người kiểm tra nhãn, và gán thêm nhãn cho các Điều của văn bản hướng dẫn cũng trả lời đúng | Sinh viên. [MISSING: cỡ mẫu và cơ sở chọn cỡ mẫu; ai kiểm tra nhãn] | C5 |
| G4 | Chạy A10 ở chế độ `service` trên server với tag đã đóng băng, lưu file kết quả | Server của sinh viên | C5 |
| G5 | Tiêu chí chấm câu trả lời viết trước khi chấm, người chấm, bảng chấm (A11) | Sinh viên. [MISSING: người chấm có hiểu biết pháp luật] | C5 |
| G6 | Kiểm tra mẫu chất lượng dữ liệu và ghi chú sửa đổi | Đối chiếu với văn bản gốc. [MISSING: nguồn chính thức dùng để đối chiếu] | C5 |
| G7 | Bảng ca kiểm thử chức năng gắn với R5.x, R6.x, R7.4 và kết quả. A13 đã có kịch bản cho phần lớn các ca | Sinh viên chạy trên bản đã đóng băng | C5 |
| G8 | Log chạy `security-concurrency.spec.js` kèm môi trường | Chạy `npm test` trong `backend/` | C5 |
| G9 | Log triển khai, bộ nhớ từng container, thời gian phản hồi | Máy đích. [MISSING: cấu hình máy đích] | C4, C5 |
| G10 | Bằng chứng nhu cầu và khảo sát hệ thống tương tự | Nguồn sinh viên đã đọc | Mở đầu, C1 |
| G11 | Tài liệu về RAG, tìm kiếm vector, đồ thị tri thức, mô hình đã dùng | Nguồn sinh viên đã đọc | C2 |
| G12 | Lý do cho từng quyết định còn `[MISSING]` trong `decisions.md` | Sinh viên | C2, C3 |
| G13 | Bảng phân công nếu là đồ án nhóm | Nhóm, khớp với lịch sử git | Đầu đồ án |
| G14 | Đưa bản `c65bc37` lên server trước khi đo: chạy migration `2026_add_revoked_sessions.sql`, đặt `MILVUS_COLLECTION=luat_lam_nghiep_v3`, nạp kho v3 (`rag-ingest ingest`), khởi động lại ai-service. Người dùng phải đăng nhập lại một lần vì JWT cũ không có `jti` | Sinh viên duyệt và chạy trên server | C4, C5 |
| G15 | Bổ sung ghi chú sửa đổi cho các Điều đã bị sửa nhưng chưa có ghi chú (ít nhất Điều 20, 44, 53, 56), hoặc ghi rõ giới hạn này | File ghi chú `ai-engine/scripts/luatlamnghiep_2026.json`, đối chiếu Luật 146/2025 và Luật Đất đai 2024 | C3, C5 |

## Giả định cần kiểm tra / Assumptions to check

- [ ] Collection trên server là bản nạp từ kho v3. Kiểm tra: manifest trong mô tả collection có `corpus_sha256` trùng với file kho của tag đánh giá và `chunks` = 4.787.
- [ ] `legal_parser.py` tách đúng ranh giới Điều và Khoản của 28 văn bản. Kiểm tra: đối chiếu một mẫu với văn bản chính thức (G6). Hiện chỉ có kiểm tra tự động: dãy Điều liên tục và đối chiếu với bản ghi mẫu.
- [ ] Văn bản crawl khớp với văn bản chính thức. Kiểm tra: đối chiếu một mẫu Điều với nguồn chính thức.
- [ ] Mô hình embedding đa ngôn ngữ MiniLM 384 chiều đủ tốt cho tiếng Việt pháp lý. Kiểm tra: chính là thí nghiệm R2.3. Thêm mô hình embedding khác làm mốc so sánh hay không là quyết định của sinh viên.
- [ ] Qwen 4B đủ để tổng hợp câu trả lời tiếng Việt có trích dẫn. Kiểm tra: R3.1.
- [ ] Ngưỡng bằng chứng (cosine 0,45; độ phủ từ khóa 0,5) và hằng số RRF k = 60 là hợp lý. Các trọng số +3,0 và +0,4 cũ (D-08) không còn trong mã. Kiểm tra: bảng quét ngưỡng của A10 ở chế độ `service`. Ngưỡng chọn sau khi đo thì ghi `post hoc` (D-24).
- [ ] Ước lượng token bằng độ dài chuỗi chia 3,5 khi mô hình không trả số token. Kiểm tra: so với tokenizer thật trên một mẫu, nếu số token được đưa vào đồ án.
- [ ] Test đồng thời với 15 yêu cầu đủ đại diện cho tải thực tế. Kiểm tra: nêu đúng con số này, hoặc thêm test tải nếu muốn khẳng định nhiều hơn.

## Không làm / Not doing (đề xuất, chờ xác nhận)

- Không khẳng định câu trả lời là tư vấn pháp lý chính thức. Hệ thống là công cụ hỗ trợ tra cứu.
- Không bao phủ văn bản pháp luật ngoài lĩnh vực lâm nghiệp.
- Không huấn luyện hay tinh chỉnh mô hình ngôn ngữ. Repo không có mã cho việc này.
- Không khẳng định khả năng chịu 1.000 yêu cầu mỗi giây. Repo không có bằng chứng cho con số này.
- Không đưa Gemini vào kết quả đánh giá nếu mã không còn dùng.
- Không đưa đặt lịch tư vấn vào phạm vi: mã còn nhưng đã tắt (D-23, chờ xác nhận).
- Không lưu kho văn bản RAG vào MySQL (D-26, chờ xác nhận).

## Độ dài / Length

Giới hạn / Limit: tối thiểu / minimum —, tối đa / maximum — trang / pages (nguồn / source: [MISSING: quy định của trường, khoa hoặc giảng viên])

Bộ skill viết đồ án có một hồ sơ cộng đồng cho PTIT với giá trị tham khảo, không phải quy định chính thức. Chỉ dùng nếu khoa của sinh viên xác nhận. Bảng dưới để trống đến khi có giới hạn. Nên dành nhiều trang hơn cho C3 và C5 vì đây là hai chương mang bằng chứng.

| Chương / Chapter | Số trang dự kiến / Planned pages |
|---|---|
| Mở đầu | |
| C1 Vấn đề và hệ thống hiện có | |
| C2 Cơ sở lý thuyết và công nghệ | |
| C3 Phân tích và thiết kế | |
| C4 Cài đặt | |
| C5 Kiểm thử và đánh giá | |
| Kết luận | |

## Thứ tự và mốc / Order and milestones

Bằng chứng rủi ro nhất làm trước, vì kết quả có thể buộc kế hoạch thay đổi.

1. **Chốt đường sinh câu trả lời (G1).** Mọi bằng chứng của O3 và O4 phụ thuộc vào việc này. Mã đã sửa; còn bước chạy thử trên server.
2. **Chốt phạm vi dữ liệu (G2) và đóng băng mã và dữ liệu** bằng một tag git.
3. **Xây bộ câu hỏi (G3) và viết tiêu chí chấm (G5)** trước khi chạy bất kỳ phép đo nào.
4. **Chạy đánh giá truy hồi (G4).** C3 có thể viết song song từ bước 2.
5. **Chạy đánh giá câu trả lời,** kèm thống kê `retrievalMethod`.
6. **Chạy test chức năng, test bảo mật và đo triển khai** (G7, G8, G9).
7. **Viết C5,** sau đó Kết luận và Mở đầu.

| Mốc / Milestone | Ngày / Date | Gặp giảng viên / Advisor meeting |
|---|---|---|
| Chốt G1 và phạm vi dữ liệu | | |
| Đóng băng tag đánh giá | | |
| Có bộ câu hỏi và tiêu chí chấm | | |
| Có kết quả truy hồi và câu trả lời | | |
| Có kết quả test và triển khai | | |
| Bản nháp đủ chương | | |
| Nộp | [MISSING: hạn nộp] | |

## Câu hỏi còn mở / Open questions

1. Tên đề tài chính thức, trường và khoa, giảng viên hướng dẫn là gì?
2. Đây là đồ án cá nhân hay nhóm? Nếu nhóm, phần nào thuộc về bạn?
3. Đồ án dạng `build` hay `research` (D-01)?
4. ~~Cấu hình mô hình ngôn ngữ chính thức (D-09)?~~ Đã trả lời 2026-12-02: Qwen 4B trên server. Còn thiếu: phiên bản mô hình, phần mềm phục vụ và cấu hình máy chủ, để ghi vào chương thực nghiệm.
5. ~~Giữ phần đa tác tử không (D-10)?~~ Đã trả lời 2026-12-02: giữ và sửa.
11. Xác nhận các quyết định D-18 đến D-21 do công cụ đề xuất khi sửa mã.
6. Kho dữ liệu gồm chỉ Luật Lâm nghiệp hay cả văn bản hướng dẫn (D-06)? Mã ngày 2026-12-05 đã đưa toàn văn 28 văn bản hướng dẫn vào kho; cần sinh viên xác nhận phạm vi của đồ án và lý do.
7. Các ngưỡng trong O1, O2, O3, O8 dựa trên cơ sở nào? Nếu không có, chỉ so sánh giữa các cấu hình?
8. Ai chấm chất lượng câu trả lời?
9. Giới hạn trang, hạn nộp và lịch gặp giảng viên là gì?
10. Các trang `/quiz`, `/library`, `/guide` có trong phạm vi đồ án không?
12. Xác nhận các quyết định D-23 đến D-27 do công cụ đề xuất khi sửa mã từ ngày 2026-12-03 đến 2026-12-05.

## Quyết định của giảng viên / Advisor's decision

Sinh viên tự ghi. Công cụ AI không ghi thay.
The student records this. An AI tool must not write it.
