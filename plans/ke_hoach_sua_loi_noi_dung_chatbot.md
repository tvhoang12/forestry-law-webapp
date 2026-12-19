# Kế hoạch sửa lỗi nội dung câu trả lời của chatbot (sau review 20 mẫu)

Ngày lập: 15/12/2026. Nguồn: `tools/e2e/chatbot-20-mau/ket-qua-20-mau.md` (phiếu chấm của nhóm và phần rà soát).

## 1. Kết quả review

17 câu trong phạm vi: 5 đúng hết (29%), 8 đúng một phần (47%), 4 có ý sai (24%). Ngoài phạm vi: 2/3 từ chối đúng.

Đối chiếu với kho `ai-engine/corpus/rag_corpus.json` và danh sách Điều đã vào ngữ cảnh (`tham_chieu`):

| Nhóm lỗi | Mẫu | Bằng chứng |
|---|---|---|
| A. Ngữ cảnh cắt theo Khoản, câu trả lời giới hạn 200 từ | CB_01, 02, 04, 05, 06, 07, 08, 09, CB_16 lượt 2 | Gói trả phí lấy 8 Khoản (`RAG_TOP_K_PAID=8`, `select_top`). CB_01: Điều 73 có 9 Khoản; ngữ cảnh gồm Điều 73 và 74 nên chỉ còn tối đa 7 Khoản của Điều 73, và câu trả lời nêu đúng 7 Khoản (thiếu 2, 7) |
| B. Nghị định chưa hợp nhất với văn bản sửa đổi | CB_11, CB_13 | Kho chỉ hợp nhất Luật Lâm nghiệp (`consolidated_law_chunks: 421`). NĐ 102/2020 Điều 7 bản gốc còn Mẫu số 03, trong khi NĐ 120/2024 (Điều 1 khoản 7, Điều 2 khoản 12) đã thay Điều 7 và bãi bỏ Mẫu 02, 03. NĐ 58/2024 Điều 19 ghi mức 500.000 đồng/ha/năm, NĐ 42/2026 Điều 44 đã nâng lên 1.000.000 |
| C. Truy hồi trượt Điều cần dùng | CB_12, CB_13 | CB_12: không có Điều 12 NĐ 102/2020 (tiêu chí phân loại doanh nghiệp). CB_13: không có Điều 19 NĐ 58/2024 (khoán bảo vệ rừng) lẫn Điều 44 NĐ 42/2026, dù tên Điều trùng gần nguyên văn câu hỏi |
| D. Dùng Điều gần nghĩa làm căn cứ | CB_12 (Điều 8 về gỗ xuất khẩu), CB_16 lượt 1 (sửa đổi thẩm quyền không liên quan), CB_20 (Điều 63 về cơ sở đóng tàu, gán cho tàu cá) | Kiểm duyệt chỉ kiểm "Điều có trong ngữ cảnh", không kiểm Điều đó có quy định đúng đối tượng được hỏi |
| E. Văn bản ngoài lâm nghiệp nằm trong kho | CB_18, CB_20 | Luật Đất đai 31/2024 (1.281 khoản) và Luật 146/2025 (sửa 15 luật, gồm Luật Thủy sản) được truy hồi cho câu ngoài phạm vi |

Văn bản gốc bị sửa đổi bởi văn bản khác trong kho, chưa hợp nhất: NĐ 102/2020 (← NĐ 120/2024), NĐ 156/2018 (← NĐ 91/2024, 183/2025, 227/2025, 42/2026), NĐ 58/2024 (← NĐ 42/2026), NĐ 01/2019 (← NĐ 159/2024, 42/2026), TT 29/2018 (← TT 17/2022), và các thông tư bị TT 22/2023, TT 84/2025 sửa.

## 2. Các bước sửa (theo thứ tự ưu tiên)

### Bước 1. Ngữ cảnh trọn Điều (nhóm A)
- `ai-engine/src/services/hybrid_ranker.py`: sau `select_top`, mở rộng mỗi Điều được chọn ra đủ các Khoản của Điều đó (lấy từ kho), dừng khi vượt ngân sách ký tự (khoảng 12.000 ký tự cho gói trả phí, 6.000 cho gói miễn phí); Điều xếp sau bị cắt trước.
- `multi_agent_graph.py`, `SYNTHESIS_RULES` quy tắc 2 và tiêu chí 6 của kiểm duyệt: câu hỏi dạng liệt kê ("những … nào", "gồm", "tiêu chí", "quyền và nghĩa vụ") phải nêu đủ mọi Khoản, điểm của Điều được dẫn; giới hạn 200 từ không áp cho phần liệt kê.
- Theo dõi: số token đầu vào và thời gian trả lời (mục 3.3 đang có trung vị theo mô hình).

### Bước 2. Hợp nhất nghị định, thông tư với văn bản sửa đổi (nhóm B)
- `ai-engine/scripts/build_rag_corpus.py`: mở rộng cơ chế hợp nhất đang dùng cho Luật Lâm nghiệp sang các văn bản ở mục 1. Đọc các Điều "Sửa đổi, bổ sung Điều N / khoản N Điều M", "Bãi bỏ", "Thay thế cụm từ" của văn bản sửa đổi, thay vào nội dung văn bản gốc, gắn mục 【ĐỐI CHIẾU LỊCH SỬ SỬA ĐỔI PHÁP LÝ】 ghi văn bản và Điều sửa đổi.
- NĐ 42/2026 sửa nhiều nghị định trong cùng văn bản: phải xác định văn bản đích theo chương, mục (không dùng một trường `amends_document_id`).
- Giữ văn bản sửa đổi trong kho nhưng hạ điểm khi đã có bản hợp nhất, để không trả hai phiên bản mâu thuẫn.
- Dựng lại Milvus và Neo4j (`json_to_milvus.py`, `corpus_to_neo4j.py`); kiểm tra lại ba chỗ: Điều 7 NĐ 102/2020 ghi Mẫu số 01, Điều 19 NĐ 58/2024 ghi 1.000.000 đồng/ha/năm, Điều 5 NĐ 01/2019 theo bản sửa đổi.
- Việc này cần người kiểm lại kết quả hợp nhất của từng văn bản; ước lượng lâu nhất trong các bước.

### Bước 3. Truy hồi theo tên Điều (nhóm C)
- `hybrid_ranker.py`: thêm điểm khớp giữa câu hỏi và tên Điều (BM25 trên trường tên Điều, hoặc cộng điểm khi các cụm danh từ của câu hỏi nằm trọn trong tên Điều).
- Thêm CB_12, CB_13 và vài câu cùng kiểu vào bộ đo truy hồi (`ai-engine/scripts/eval`), chạy `evaluate_retrieval.py` để kiểm hit@k của bộ 42 câu cũ không giảm.

### Bước 4. Kiểm căn cứ đúng đối tượng (nhóm D)
- `SYNTHESIS_RULES`: chỉ dùng Điều quy định trực tiếp nội dung được hỏi; không có Điều như vậy thì nói không tìm thấy, không dùng Điều gần nghĩa. Chỉ nêu sửa đổi khi sửa đổi đó liên quan đến nội dung được hỏi.
- Tiêu chí kiểm duyệt mới: "Điều được dẫn có quy định đúng đối tượng, đúng việc được hỏi không".

### Bước 5. Phạm vi kho (nhóm E), cần nhóm quyết định
- Phương án a: chỉ giữ các Điều của Luật 146/2025 sửa Luật Lâm nghiệp; các phần sửa luật khác và Luật Đất đai chỉ giữ những Điều được văn bản lâm nghiệp dẫn chiếu.
- Phương án b: giữ nguyên kho, gắn nhãn lĩnh vực cho từng đoạn và để tác tử tổng hợp từ chối khi mọi đoạn đều ngoài lâm nghiệp.

## 3. Kiểm chứng sau mỗi bước
1. Chạy lại bộ 20 mẫu: `AI_URL=http://127.0.0.1:18001 node tools/e2e/chatbot-20-mau/chay.mjs` (lưu kết quả ra file mới, không ghi đè phiếu đã chấm).
2. Kiểm tự động: Điều dự kiến có trong `tham_chieu`; CB_11 có "Mẫu số 01" và không có "Mẫu số 03"; CB_13 có "1.000.000".
3. Chạy `evaluate_retrieval.py` và `evaluate_llm.py` cho Qwen3.5-4B, so với số ở mục 3.3 và 6.4.4 (trích dẫn, bám ngữ cảnh, từ chối, thời gian).
4. Nhóm chấm lại các câu chưa "đúng hết" theo cùng phiếu kiểm, có thêm người chấm thứ hai; cập nhật mục 6.4.5 và O3.

## 4. Ghi chú
- Sáng 15/12/2026 máy chủ không truy cập được; chiều cùng ngày đã chạy lại và đã triển khai.
- Bước 1 và 4 chỉ sửa mã và câu lệnh, có thể làm trước. Bước 2 cần dựng lại kho và cơ sở dữ liệu.

## 5. Trạng thái (15/12/2026)
- Bước 1: đã làm. `expand_articles` trong `hybrid_ranker.py` đưa đủ mọi Khoản của Điều được chọn khi cả Điều <= 6.000 ký tự và tổng ngữ cảnh <= 18.000 ký tự (vLLM 16.384 token). Prompt tổng hợp và kiểm duyệt bỏ giới hạn 200 từ: ưu tiên chính xác, đủ ý, đúng trọng tâm; kiểm duyệt đánh trượt khi thiếu ý hoặc lạc đề, không đánh trượt vì dài.
- Bước 2: đã làm. `ai-engine/scripts/consolidate_amendments.py`, gọi trong `build_rag_corpus.py` trước bước chia Khoản dài. Áp theo thứ tự ngày ban hành: TT 17/2022, TT 22/2023 -> TT 29/2018; NĐ 91/2024, 183/2025, 227/2025, 42/2026 -> NĐ 156/2018; NĐ 120/2024, 42/2026 -> NĐ 102/2020; NĐ 159/2024, 42/2026 -> NĐ 01/2019; NĐ 42/2026 -> NĐ 58/2024. Báo cáo chi tiết từng lệnh ở `report.consolidation` trong `corpus/rag_corpus.json`. Chưa áp: thay mẫu biểu, phụ lục, tên chương; bãi bỏ điểm; điều khoản chuyển tiếp. Văn bản sửa đổi vẫn giữ trong kho; các Điều sửa đổi đã hợp nhất bị loại khỏi truy hồi trừ khi câu hỏi nêu số văn bản đó (`CorpusIndex.superseded`). Thay cụm từ không gắn ghi chú sửa đổi (ghi chú làm mô hình hiểu nhầm Khoản bị thay).
- Bước 3: đã làm một phần. Điều có tên nằm trọn trong câu hỏi được thêm vào ứng viên và cộng 1/(rrf_k+1) (tên dùng chung cho > 2 văn bản thì bỏ qua). Ngưỡng cosine bằng chứng 0,45 -> 0,70 (quét trên bộ 42 câu: trúng 0,944, không từ chối nhầm, từ chối 6/6 câu ngoài phạm vi). hit@5 0,969, MRR 0,838.
- Bước 4: kiểm duyệt kiểm nhãn Điều/Khoản (tiêu chí 1), đánh trượt khi tóm tắt Điều gần nghĩa (tiêu chí 3), sửa đổi chỉ nêu khi chạm Khoản được dùng (tiêu chí 5).
- Bước 5: chạy lại 20 câu (`tools/e2e/chatbot-20-mau/ket-qua-sau-sua.md`). Đã khắc phục CB_01, 04, 08, 09, 11, 12, 13, lượt 2 CB_16, 3/3 câu ngoài phạm vi. Còn: CB_02 chỉ dẫn chiếu Điều 74; CB_06 thêm câu "Điều 93 được bổ sung theo NĐ 42/2026" không có căn cứ; lượt 1 CB_16 vẫn nêu ghi chú thẩm quyền huyện -> xã và chép tên Bộ theo bản 2017 trong ghi chú lịch sử Điều 28 (ghi chú này lấy từ dữ liệu gốc, gắn cho mọi Khoản của Điều 28). Chưa chấm lại bằng người.
- Việc tiếp: cân nhắc bỏ phần "nội dung gốc 2017" khỏi ghi chú lịch sử khi đưa vào ngữ cảnh; nhóm chấm lại file ket-qua-sau-sua.md.
