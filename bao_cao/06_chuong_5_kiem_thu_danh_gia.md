# CHƯƠNG 5. KIỂM THỬ VÀ ĐÁNH GIÁ {#sec:c5}

Chương này trình bày kế hoạch kiểm thử gắn với các yêu cầu ở [Chương 3](#sec:c3), các bộ kiểm thử có trong kho mã, môi trường và kết quả kiểm thử, rồi đánh giá hệ thống so với mục tiêu. Mọi kết quả trong chương phải lấy từ các lần chạy trên phiên bản được gắn thẻ [MISSING: tên tag git của phiên bản đánh giá]. Ô kết quả nào chưa có lần chạy thì để [MISSING]. Kết quả không đạt được ghi lại như kết quả đạt.

## 5.1. Kế hoạch kiểm thử {#sec:c5-ke-hoach}

Hệ thống được kiểm thử ở năm mức:

1. **Kiểm thử đơn vị của dịch vụ AI.** Kiểm tra các hàm dựng kho, tách văn bản, xếp hạng và truy hồi. Bộ này chạy ngoại tuyến, với Milvus, Neo4j và mô hình ngôn ngữ giả.
2. **Kiểm thử tích hợp của máy chủ backend.** Gọi trực tiếp các service của máy chủ backend trên một cơ sở dữ liệu MySQL thật, tập trung vào truy cập đồng thời và bảo mật.
3. **Kiểm thử API đầu cuối.** Gọi máy chủ backend qua HTTP như ứng dụng web, với dịch vụ AI và máy chủ thư được giả lập.
4. **Đánh giá truy hồi.** Đo chất lượng xếp hạng của truy hồi lai trên một bộ câu hỏi có nhãn.
5. **Đánh giá câu trả lời và đo triển khai.** Chấm câu trả lời của mô hình thật, đo thời gian phản hồi và bộ nhớ trên máy chủ.

Ba mức đầu kiểm tra hệ thống có làm đúng điều thiết kế quy định hay không. Hai mức sau đo chất lượng và hiệu năng. @tbl:c5-bo-kiem-thu liệt kê các bộ kiểm thử đã có trong kho mã.

| Bộ kiểm thử | Vị trí | Quy mô | Cần gì để chạy |
|---|---|---|---|
| Kiểm thử đơn vị của dịch vụ AI | `ai-engine/tests/unit/` | 94 ca | Python và thư viện của dịch vụ AI; không cần Milvus, Neo4j hay mô hình |
| Kiểm thử tích hợp của máy chủ backend | `backend/test/security-concurrency.spec.js` | 9 ca | Một cơ sở dữ liệu MySQL có lược đồ của hệ thống |
| Kiểm thử API đầu cuối | `tools/api-test/api-test.sh` | 15 mục | Máy chủ backend đang chạy, hai trình giả lập dịch vụ AI và máy chủ thư, một tài khoản quản trị |
| Đánh giá truy hồi | `ai-engine/scripts/evaluate_retrieval.py`; bộ câu hỏi `ai-engine/scripts/eval/retrieval_eval.jsonl` | 42 câu hỏi | Container dịch vụ AI đã nạp collection (chế độ `service`), hoặc chỉ tệp kho (chế độ `lexical`) |
| Thử với mô hình thật | `ai-engine/tests/test_multi_agent_chat.py`, `ai-engine/tests/test_tunnel_llm.py` | Hai script chạy tay | Dịch vụ AI đang chạy và máy chủ mô hình ngôn ngữ |

: Các bộ kiểm thử có trong kho mã tại commit c65bc37 {#tbl:c5-bo-kiem-thu}

Mức thứ năm chưa có bộ kiểm thử. Kho mã chưa có bộ hội thoại nhiều lượt, tiêu chí chấm câu trả lời hay bảng chấm ([mục 5.6](#sec:c5-cau-tra-loi)).

**Nguồn gốc của các bộ kiểm thử.** Bộ kiểm thử tích hợp có từ ngày 2026-11-05 và được sửa ngày 2026-12-04. Bộ kiểm thử đơn vị, bộ kiểm thử API, script đánh giá và bộ câu hỏi được thêm ngày 2026-12-05, cùng đợt sửa mã nêu ở [mục 4.7](#sec:c4-kho-khan). Bộ câu hỏi được soạn với sự hỗ trợ của công cụ AI, và chưa có người kiểm tra nhãn. [MISSING: nhóm xác nhận người viết từng bộ kiểm thử và bộ câu hỏi; phần nào có công cụ AI hỗ trợ thì ghi vào docs/ai-log.md và nêu ở đây]

**Cách ghi kết quả.** Mỗi lần chạy tuân theo bốn quy tắc:

- chạy trên bản được gắn thẻ, và ghi mã commit vào nhật ký chạy;
- lưu nguyên đầu ra của lần chạy, ví dụ trong thư mục `evidence/logs/<thẻ>/`;
- ghi ca không đạt cùng nguyên nhân. Không chạy lại nhiều lần rồi chỉ giữ lần đạt;
- ghi mỗi số đo đưa vào đồ án thành một dòng trong `evidence/claims.csv`.
