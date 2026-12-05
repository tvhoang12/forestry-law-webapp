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

## 5.2. Truy vết yêu cầu và ca kiểm thử {#sec:c5-truy-vet}

@tbl:c5-truy-vet gắn mỗi yêu cầu ở [mục 3.1](#sec:c3-tac-nhan) và [mục 3.2](#sec:c3-phi-chuc-nang) với cách kiểm thử và các ca kiểm thử đã có. Cột cuối ghi tên lớp kiểm thử đơn vị, số ca tích hợp (ví dụ 1.2), hoặc tên mục của bộ kiểm thử API (ví dụ `chatbot`).

| Mã | Yêu cầu | Cách kiểm thử | Ca kiểm thử đã có |
|---|---|---|---|
| R1.1 | Kho Luật Lâm nghiệp theo Điều, Khoản | Đơn vị; đối chiếu mẫu thủ công | `CommittedCorpusTest`, `RebuildTest`, `ConsolidatedFixesTest`; đối chiếu mẫu: chưa có |
| R1.2 | Toàn văn 28 văn bản khác | Đơn vị; đối chiếu mẫu thủ công | `CommittedCorpusTest`, `ParseDocumentTest`; đối chiếu mẫu: chưa có |
| R1.3 | Ghi chú sửa đổi đúng | Đối chiếu thủ công với văn bản sửa đổi | Chưa có |
| R2.1 | Trả các đoạn liên quan nhất | Đánh giá truy hồi; đơn vị | 32 câu hỏi theo nội dung; `FusionTest` |
| R2.2 | Câu hỏi nêu "Điều N" trả đúng Điều N | Đánh giá truy hồi; đơn vị | 4 câu hỏi nêu số Điều; `CitationTest` |
| R2.3 | So sánh cấu hình truy hồi | Đánh giá truy hồi | Chế độ `lexical` và `service`; chưa có chế độ chỉ vector |
| R3.1 | Trích dẫn đúng, không thêm ngoài ngữ cảnh | Chấm thủ công | Chưa có |
| R3.2 | Câu hỏi ngoài phạm vi nhận "không tìm thấy" | Đánh giá truy hồi; đơn vị; đầu cuối | 6 câu hỏi ngoài phạm vi; `EvidenceThresholdTest`; `RagServiceTest`; chưa có ca đầu cuối |
| R3.3 | Ghi đường xử lý của câu trả lời | Thống kê bảng `ChatMessages` | Chưa có |
| R3.4 | Không có đường trả lời dự phòng | API; đơn vị | `chatbot` (502, 503, 504); `RagServiceTest` |
| R4.1 | Viết lại câu hỏi phụ thuộc lượt trước | Hội thoại nhiều lượt | Chưa có |
| R4.2 | Kiểm duyệt và sinh lại bản nháp | Đếm lần kiểm duyệt từ chối | Chưa có |
| R5.1 | Tài khoản, mã xác minh, OAuth | API | `auth`, `user`; OAuth chỉ kiểm tra bước chuyển hướng |
| R5.2 | Tra cứu văn bản, tin tức | API | `news`, `documents` |
| R5.4 | Phiên hội thoại | API | `chatbot` |
| R5.5 | Quản trị | API | `admin`, `news`, `documents`, `api-key` |
| R5.6 | Khóa API | API | `api-key` |
| R5.7 | Hồ sơ cá nhân | API | `user-info`, `user` |
| R5.8 | Đề xuất và duyệt nội dung | API | `news`, `documents` |
| R6.1 | Hạn mức token mỗi ngày | Tích hợp; API | 1.1, 1.2; `chatbot`, `subscription`; đặt lại lúc 00:00 UTC: chưa có |
| R6.2 | Kích hoạt gói khi SePay xác nhận | Tích hợp; API | 1.3, 1.4; `payment` |
| R6.3 | Không trừ sai, không mất cập nhật | Tích hợp; API | 1.2; `chatbot` |
| R7.1 | Chống truy cập dữ liệu người khác | Tích hợp; API | 2.1 đến 2.3; `chatbot`, `payment` |
| R7.2 | Chống SQL injection | Tích hợp; API | 3.1, 3.2; `security` |
| R7.3 | Không có bí mật trong mã nguồn | Rà soát cấu hình | Chưa có |
| R7.4 | Đăng xuất thu hồi JWT | API | `auth` |
| R7.5 | Hạn chế dò mật khẩu và mã xác minh | API | `ratelimit`, `user` |
| R8.1 | Chạy bằng Docker Compose | Nhật ký triển khai | Chưa có |
| R8.2 | Thời gian phản hồi | Đo trên máy chủ | Chưa có |
| R8.3 | Bộ nhớ trong giới hạn | Đo trên máy chủ | Chưa có |

: Truy vết yêu cầu tới ca kiểm thử {#tbl:c5-truy-vet}

Ngoài các yêu cầu trên, mục `nginx` của bộ kiểm thử API kiểm tra thiết kế tách cổng quản trị ở [mục 3.4](#sec:c3-kien-truc).

Chín yêu cầu chưa có ca kiểm thử nào: R1.3, R3.1, R3.3, R4.1, R4.2, R7.3, R8.1, R8.2 và R8.3. Ba yêu cầu R8.1 đến R8.3 cần đo trên máy chủ ([mục 5.7](#sec:c5-trien-khai)). Năm yêu cầu R1.3, R3.1, R3.3, R4.1 và R4.2 cần người kiểm tra hoặc chấm ([mục 5.6](#sec:c5-cau-tra-loi)). R7.3 cần một lần rà soát cấu hình và lịch sử git. [MISSING: nhóm quyết định bổ sung ca kiểm thử cho các yêu cầu này, hay ghi chúng là chưa được kiểm chứng]

## 5.3. Môi trường kiểm thử {#sec:c5-moi-truong}

@tbl:c5-moi-truong ghi môi trường của các lần chạy. Bảng được điền sau khi nhóm chạy kiểm thử.

| Hạng mục | Giá trị |
|---|---|
| Phiên bản mã | [MISSING: thẻ và mã commit] |
| Máy chạy kiểm thử đơn vị và kiểm thử tích hợp | [MISSING: hệ điều hành, phiên bản Python và Node.js] |
| Cơ sở dữ liệu của kiểm thử tích hợp | [MISSING: máy và phiên bản MySQL] |
| Máy chủ triển khai | [MISSING: nhà cung cấp, CPU, RAM, ổ đĩa, hệ điều hành] |
| Máy chủ mô hình ngôn ngữ | [MISSING: phần mềm phục vụ, mô hình, GPU] |
| Ngày chạy và người chạy | [MISSING] |

: Môi trường kiểm thử {#tbl:c5-moi-truong}

Các bộ kiểm thử ghi dữ liệu vào hệ thống được thử, nên cần chạy trên một môi trường thử nghiệm, không chạy trên hệ thống đang phục vụ người dùng:

- kiểm thử tích hợp tạo và xóa hai người dùng có mã 888801 và 888802, cùng các dòng của hai người này trong năm bảng;
- kiểm thử API tạo người dùng thử. Đơn hàng, dòng gói dịch vụ và nhật ký token của người dùng thử không có API để xóa, nên vẫn nằm lại trong cơ sở dữ liệu;
- chế độ giả lập thông báo thanh toán của kiểm thử API tự ký thông báo bằng khóa bí mật của máy chủ backend. Chế độ này cấp gói và token thật mà không có giao dịch thật;
- mục `ratelimit` khóa địa chỉ IP của máy chạy kiểm thử trong 15 phút.

## 5.4. Kiểm thử tự động {#sec:c5-tu-dong}

### 5.4.1. Kiểm thử đơn vị của dịch vụ AI {#sec:c5-don-vi}

Bộ kiểm thử đơn vị gồm 94 ca trong chín tệp, chạy bằng mô-đun `unittest` của Python. Các ca dùng Milvus, Neo4j và mô hình ngôn ngữ giả, nên không kiểm tra kết nối thật tới ba thành phần này. @tbl:c5-don-vi liệt kê nội dung từng tệp.

| Tệp | Số ca | Nội dung kiểm tra |
|---|---|---|
| `test_build_rag_corpus.py` | 24 | Tệp kho trong git: số đoạn, mã đoạn không trùng, thứ tự, các lỗi đã sửa của bản hợp nhất; dựng lại từ dữ liệu nguồn ra đúng mã băm |
| `test_legal_text.py` | 13 | Chuẩn hóa văn bản, mã định danh, đọc số Điều và từ khóa trong câu hỏi |
| `test_hybrid_ranker.py` | 15 | Hợp nhất RRF, ngưỡng bằng chứng, ưu tiên Điều được nêu đích danh, số đoạn theo gói |
| `test_json_to_milvus.py` | 10 | Chia đoạn thành cửa sổ vừa giới hạn của mô hình embedding, giá trị của từng dòng Milvus |
| `test_corpus_to_neo4j.py` | 8 | Dựng đồ thị từ tệp kho; không ghi đè đồ thị đã có nếu không có tùy chọn nạp lại |
| `test_rag_service.py` | 8 | Từ chối collection sai lược đồ hoặc sai mô hình; câu hỏi ngoài phạm vi không gọi mô hình; Neo4j lỗi thì báo lỗi |
| `test_legal_parser.py` | 7 | Tách Điều, Khoản từ văn bản thô; báo lỗi khi dãy Điều đứt quãng |
| `test_evaluate_retrieval.py` | 6 | Bộ câu hỏi hợp lệ và nhãn có trong kho. Hai ca chạy truy hồi theo từ khóa trên chính bộ câu hỏi đánh giá, và đòi câu ngoài phạm vi nhận ngữ cảnh rỗng, câu nêu số Điều xếp Điều đó lên đầu |
| `test_multi_agent_top_k.py` | 3 | Số đoạn theo gói; bỏ dòng chế độ yêu cầu khỏi câu truy vấn |
| **Tổng** | **94** | |

: Nội dung bộ kiểm thử đơn vị của dịch vụ AI {#tbl:c5-don-vi}

Lệnh chạy, trong thư mục `ai-engine/`:

```bash
python -X utf8 -m unittest discover -s tests/unit -v
```

Kết quả: [MISSING: số ca đạt, không đạt, lỗi; thời gian chạy; tên và nguyên nhân của từng ca không đạt; đường dẫn tệp nhật ký]

### 5.4.2. Kiểm thử tích hợp của máy chủ backend {#sec:c5-tich-hop}

Bộ kiểm thử tích hợp gọi trực tiếp các service đã biên dịch của máy chủ backend, trên cơ sở dữ liệu MySQL cấu hình trong `backend/.env`. Trước khi chạy, lệnh `npm test` xóa bản biên dịch cũ và biên dịch lại từ mã nguồn. Không kết nối được MySQL thì bộ kiểm thử dừng với lỗi, không bỏ qua ca nào. @tbl:c5-tich-hop liệt kê chín ca.

| Ca | Nội dung | Yêu cầu | Kết quả |
|---|---|---|---|
| 1.1 | 15 yêu cầu đồng thời đọc gói của cùng một người dùng mới chỉ tạo đúng một dòng `UserSubscriptions` | R6.1 | [MISSING] |
| 1.2 | Số dư 150 token, 5 câu trả lời đồng thời, mỗi câu 100 token: tổng bị trừ đúng 150, số dư cuối bằng 0, nhật ký ghi số dư trước giảm dần | R6.3 | [MISSING] |
| 1.3 | 5 thông báo `ORDER_PAID` trùng nhau gửi đồng thời chỉ kích hoạt đơn một lần | R6.2 | [MISSING] |
| 1.4 | Thông báo trả thiếu tiền không kích hoạt đơn, số dư không đổi | R6.2 | [MISSING] |
| 2.1 | Người dùng 2 không xem được đơn hàng của người dùng 1 | R7.1 | [MISSING] |
| 2.2 | Người dùng 2 không xóa được phiên hội thoại của người dùng 1 | R7.1 | [MISSING] |
| 2.3 | Người dùng 2 không đọc được lịch sử hội thoại của người dùng 1 khi dùng mã phiên của người đó | R7.1 | [MISSING] |
| 3.1 | Địa chỉ email chứa `@` trong tham số không làm hỏng việc đổi tham số đặt tên | R7.2 | [MISSING] |
| 3.2 | Chuỗi tấn công SQL injection được lưu nguyên văn như dữ liệu | R7.2 | [MISSING] |

: Các ca kiểm thử tích hợp của máy chủ backend {#tbl:c5-tich-hop}

Các ca 1.1 đến 1.3 kiểm tra tính đúng khi có từ 5 đến 15 yêu cầu đồng thời. Chúng không phải phép đo tải, nên không cho biết hệ thống chịu được bao nhiêu yêu cầu mỗi giây.

Lệnh chạy, trong thư mục `backend/`:

```bash
npm test
```

Kết quả: [MISSING: kết quả từng ca, thời gian chạy, nhật ký]

### 5.4.3. Kiểm thử API đầu cuối {#sec:c5-api}

Bộ kiểm thử API gửi yêu cầu HTTP tới máy chủ backend, trực tiếp hoặc qua Nginx, rồi in `PASS`, `FAIL` hoặc `SKIP` cho từng ca và tổng kết theo mục. Hai trình giả lập đi kèm thay cho dịch vụ AI và máy chủ thư:

- trình giả lập dịch vụ AI trả câu trả lời, số token và các lỗi theo lệnh chèn trong câu hỏi, ví dụ lỗi 502 hay chờ quá thời gian;
- trình giả lập máy chủ thư giữ thư trong bộ nhớ, để bộ kiểm thử đọc lại mã xác minh.

Vì dịch vụ AI là giả lập, các ca của mục `chatbot` kiểm tra cách máy chủ backend xử lý câu trả lời, lỗi và token, không kiểm tra chất lượng câu trả lời. Bộ kiểm thử có 15 mục: `health`, `auth`, `user`, `news`, `documents`, `user-info`, `subscription`, `payment`, `api-key`, `chatbot`, `admin`, `security`, `ai-engine`, `nginx` và `ratelimit`. Yêu cầu mà từng mục kiểm tra đã nêu ở @tbl:c5-truy-vet.

Một số ca chỉ chạy khi được bật riêng, nếu không thì bị bỏ qua (`SKIP`):

- ca gửi tin nhắn cho chatbot chỉ chạy khi máy chủ backend trỏ tới trình giả lập dịch vụ AI;
- luồng mã xác minh chỉ chạy khi có trình giả lập máy chủ thư;
- giả lập thông báo thanh toán, ca 504, vòng đời khóa API và mục `ratelimit` đều cần biến bật riêng;
- mục `nginx` cần cả địa chỉ cổng công khai lẫn cổng quản trị.

Hướng dẫn chạy đầy đủ nằm trong `tools/api-test/README.md`. Ví dụ chạy qua Nginx của bản triển khai thử:

```bash
BASE_URL=http://localhost:8080 ADMIN_BASE_URL=http://127.0.0.1:8081 \
PUBLIC_URL=http://localhost:8080 ADMIN_URL=http://127.0.0.1:8081 \
MAIL_SINK_URL=http://127.0.0.1:8025 MOCK_AI_URL=http://127.0.0.1:8011 \
ADMIN_EMAIL=... ADMIN_PASSWORD=... \
bash tools/api-test/api-test.sh
```

| Lần chạy | Các biến bật thêm | PASS | FAIL | SKIP |
|---|---|---|---|---|
| [MISSING] | [MISSING] | [MISSING] | [MISSING] | [MISSING] |

: Kết quả kiểm thử API đầu cuối {#tbl:c5-api}

[MISSING: danh sách ca FAIL kèm nguyên nhân, và lý do của từng nhóm ca SKIP trong lần chạy được dùng làm kết quả]

## 5.5. Đánh giá truy hồi {#sec:c5-truy-hoi}

**Bộ câu hỏi.** Tệp `ai-engine/scripts/eval/retrieval_eval.jsonl` có 42 câu hỏi, chia ba loại:

- 32 câu hỏi theo nội dung, không nêu số Điều;
- 4 câu hỏi nêu rõ số Điều;
- 6 câu hỏi ngoài phạm vi pháp luật lâm nghiệp.

Mỗi câu trong phạm vi được gán nhãn là một Điều đúng, kèm mã văn bản. Câu ngoài phạm vi không có nhãn, vì kết quả đúng của chúng là ngữ cảnh rỗng.

**Độ đo.** Script `evaluate_retrieval.py` tính các độ đo sau trên các câu trong phạm vi:

- hit@k: tỉ lệ câu hỏi có ít nhất một đoạn thuộc Điều đúng nằm trong k đoạn xếp đầu. Vì mỗi câu chỉ có một Điều đúng, hit@k ở đây trùng với recall@k;
- MRR (mean reciprocal rank): trung bình của 1/r, với r là vị trí của đoạn đúng đầu tiên trong danh sách xếp hạng. Câu không có đoạn đúng trong danh sách được tính 0.

[MISSING: tài liệu tham khảo cho định nghĩa hit@k và MRR mà nhóm đã đọc]

Hai độ đo trên chưa xét ngưỡng bằng chứng. Sau khi áp ngưỡng, script tính thêm hai tỉ lệ:

- tỉ lệ từ chối đúng: phần câu ngoài phạm vi nhận ngữ cảnh rỗng;
- tỉ lệ từ chối nhầm: phần câu trong phạm vi nhận ngữ cảnh rỗng.

Script cũng quét các cặp ngưỡng, để thấy hai tỉ lệ trên đổi theo ngưỡng ra sao: ngưỡng tương đồng cosine từ 0,30 đến 0,70 và ngưỡng độ phủ từ khóa từ 0,40 đến 1,00, cùng bước 0,05.

**Cấu hình so sánh (R2.3).** Script có hai chế độ:

- `lexical`: chỉ BM25 cùng bước ưu tiên Điều được nêu đích danh. Chế độ này chạy ngoại tuyến trên tệp kho;
- `service`: truy hồi lai đúng như dịch vụ AI, gồm Milvus, mô hình embedding, BM25 và RRF. Chế độ này chạy trong container của dịch vụ AI.

Script chưa có chế độ chỉ dùng vector, nên R2.3 mới so sánh được hai trong ba cấu hình đã nêu ở [mục 3.1](#sec:c3-tac-nhan). [MISSING: nhóm quyết định thêm chế độ chỉ dùng vector, hay chỉ so sánh hai cấu hình]

Lệnh chạy:

```bash
# Chế độ service, trên máy chủ, trong container dịch vụ AI
docker compose exec ai-service python -X utf8 scripts/evaluate_retrieval.py --json /tmp/eval_service.json
# Chế độ lexical, trong thư mục ai-engine/
python -X utf8 scripts/evaluate_retrieval.py --mode lexical --json eval_lexical.json
```

| Cấu hình | Loại câu hỏi | Số câu | hit@1 | hit@3 | hit@5 | MRR |
|---|---|---|---|---|---|---|
| `lexical` | Theo nội dung | 32 | [MISSING] | [MISSING] | [MISSING] | [MISSING] |
| `lexical` | Nêu số Điều | 4 | [MISSING] | [MISSING] | [MISSING] | [MISSING] |
| `service` | Theo nội dung | 32 | [MISSING] | [MISSING] | [MISSING] | [MISSING] |
| `service` | Nêu số Điều | 4 | [MISSING] | [MISSING] | [MISSING] | [MISSING] |

: Kết quả xếp hạng của truy hồi, chưa xét ngưỡng {#tbl:c5-xep-hang}

| Cấu hình | Từ chối đúng (6 câu ngoài phạm vi) | Từ chối nhầm (36 câu trong phạm vi) |
|---|---|---|
| `lexical` | [MISSING] | [MISSING] |
| `service` | [MISSING] | [MISSING] |

: Kết quả từ chối theo ngưỡng bằng chứng hiện hành {#tbl:c5-tu-choi}

Các ngưỡng hiện hành là 0,45 cho độ tương đồng cosine và 0,5 cho độ phủ từ khóa ([mục 2.2](#sec:c2-vector)). Chú thích trong `config.py` ghi rằng ngưỡng 0,5 được hiệu chỉnh bằng chế độ `lexical` của chính script này, trên chính bộ câu hỏi này. Vì vậy, kết quả trên bộ câu hỏi này không phải một phép đo độc lập của chất lượng truy hồi ([mục 5.8](#sec:c5-do-tin-cay)). [MISSING: một bộ câu hỏi kiểm tra do nhóm soạn và gán nhãn trước khi đo, tách khỏi bộ đã dùng để chọn ngưỡng; cỡ mẫu và cơ sở chọn cỡ mẫu; người kiểm tra nhãn]

## 5.6. Đánh giá câu trả lời {#sec:c5-cau-tra-loi}

Các yêu cầu R3.1, R3.3, R4.1 và R4.2, cùng phần đầu cuối của R3.2, chỉ kiểm chứng được bằng câu trả lời của mô hình thật. Kho mã chưa có dữ liệu nào cho các yêu cầu này. Việc đánh giá gồm bốn bước:

1. **Xác nhận đường sinh câu trả lời.** Chạy `ai-engine/tests/test_multi_agent_chat.py` trên máy chủ, với mô hình Qwen thật. Script gửi thẳng hai lượt hỏi tới dịch vụ AI; lượt thứ hai là câu hỏi nối tiếp ở gói trả phí, có kèm lịch sử. Mỗi lượt đạt khi có điều luật được truy hồi và câu trả lời nhắc tới một Điều. Đây là phép thử khói, chưa phải đánh giá chất lượng.
2. **Lấy câu trả lời.** Gửi một mẫu câu hỏi qua API của máy chủ backend bằng hai tài khoản, một gói `free` và một gói trả phí. Lưu câu hỏi, câu trả lời, danh sách trích dẫn, câu hỏi đã viết lại và giá trị `retrievalMethod` của từng lượt.
3. **Chấm câu trả lời** theo tiêu chí viết trước khi chấm.
4. **Thống kê** đường xử lý (R3.3) từ cột `retrievalMethod` của bảng `ChatMessages`, và số bản nháp bị tác tử kiểm duyệt từ chối (R4.2) từ các dòng `Critic Agent rejected draft` trong nhật ký của dịch vụ AI.

@tbl:c5-tieu-chi gợi ý các tiêu chí rút ra từ nội dung của R3.1, R3.2 và R4.1.

| Tiêu chí | Yêu cầu | Cách chấm | Kết quả |
|---|---|---|---|
| Mọi Điều, Khoản được trích dẫn có trong ngữ cảnh truy hồi | R3.1 | So danh sách trích dẫn với ngữ cảnh của lượt đó | [MISSING] |
| Câu trả lời không thêm thông tin ngoài ngữ cảnh | R3.1 | Người chấm đọc câu trả lời và ngữ cảnh | [MISSING] |
| Câu hỏi ngoài phạm vi nhận câu "không tìm thấy" | R3.2 | So câu trả lời với câu cố định của hệ thống | [MISSING] |
| Câu hỏi phụ thuộc lượt trước được viết lại thành câu tự đủ nghĩa | R4.1 | Người chấm đọc câu hỏi đã viết lại | [MISSING] |

: Tiêu chí chấm câu trả lời {#tbl:c5-tieu-chi}

[MISSING: tiêu chí chấm do nhóm chốt trước khi chấm; mẫu câu hỏi và bộ hội thoại nhiều lượt; cỡ mẫu và cơ sở chọn; người chấm và hiểu biết pháp luật của người chấm; cách xử lý khi hai người chấm khác nhau]

Ở mã `c65bc37`, câu hỏi ngoài phạm vi gửi bằng tài khoản gói `free` nhận mã 502 thay vì câu "không tìm thấy" (@tbl:c4-khac-biet, điểm 1). Nếu lỗi này chưa được sửa trước khi gắn thẻ, kết quả của tiêu chí thứ ba cho gói `free` phải ghi đúng là không đạt.

## 5.7. Triển khai và hiệu năng {#sec:c5-trien-khai}

Ba yêu cầu R8.1 đến R8.3 được kiểm chứng trên máy chủ triển khai, với bản được gắn thẻ.

**R8.1, chạy bằng Docker Compose.** Sau khi triển khai theo thứ tự ở [mục 4.5](#sec:c4-trien-khai), chín dịch vụ thường trực phải ở trạng thái chạy, và các dịch vụ có kiểm tra sức khỏe phải ở trạng thái khỏe.

```bash
docker compose ps
```

Kết quả: [MISSING: đầu ra của `docker compose ps`; thời gian từ lúc khởi động tới khi mọi dịch vụ khỏe]

**R8.3, bộ nhớ.** Đo bộ nhớ của từng container hai lần: khi hệ thống rảnh, và khi đang trả lời câu hỏi.

```bash
docker stats --no-stream --format "table {{.Name}}\t{{.CPUPerc}}\t{{.MemUsage}}"
```

| Dịch vụ | Giới hạn (MB) | Khi rảnh | Khi đang trả lời |
|---|---|---|---|
| Dịch vụ AI | 8.192 | [MISSING] | [MISSING] |
| Milvus | 896 | [MISSING] | [MISSING] |
| Neo4j | 640 | [MISSING] | [MISSING] |
| MySQL | 384 | [MISSING] | [MISSING] |
| Máy chủ backend | 384 | [MISSING] | [MISSING] |
| Redis, etcd, MinIO, Nginx | 416 | [MISSING] | [MISSING] |

: Bộ nhớ dùng của các container {#tbl:c5-bo-nho}

**R8.2, thời gian phản hồi.** Đo thời gian từ lúc gửi câu hỏi tới lúc nhận câu trả lời, trên một tập câu hỏi cố định, riêng cho gói `free` và gói trả phí. Mỗi lượt có thể đo bằng tùy chọn `-w "%{time_total}"` của `curl`, khi gửi `POST /api/chatbot/message` kèm cookie đăng nhập.

| Gói | Số câu hỏi | Trung vị (giây) | Lớn nhất (giây) | Số lượt lỗi 504 |
|---|---|---|---|---|
| `free` | [MISSING] | [MISSING] | [MISSING] | [MISSING] |
| Trả phí | [MISSING] | [MISSING] | [MISSING] | [MISSING] |

: Thời gian phản hồi của chatbot {#tbl:c5-thoi-gian}

[MISSING: ngưỡng thời gian phản hồi của R8.2 và cơ sở của ngưỡng, chốt trước khi đo; tập câu hỏi dùng để đo; cấu hình máy chủ mô hình lúc đo]

Thời gian phản hồi phụ thuộc phần lớn vào máy chủ mô hình ngôn ngữ, vốn nằm ngoài tệp Compose. Vì vậy, kết quả chỉ đúng với cấu hình máy chủ mô hình lúc đo.

## 5.8. Các yếu tố ảnh hưởng tới độ tin cậy của kết quả {#sec:c5-do-tin-cay}

Các yếu tố sau giới hạn những gì kết quả ở chương này chứng minh được. Chúng phải được nêu cùng kết quả khi đưa vào Kết luận.

- **Bộ câu hỏi nhỏ.** Bộ câu hỏi có 42 câu, trong đó chỉ 4 câu nêu số Điều và 6 câu ngoài phạm vi. Với 4 câu, mỗi câu trượt làm hit@k của nhóm đó đổi 25 điểm phần trăm.
- **Ngưỡng được chọn trên chính bộ câu hỏi.** Ngưỡng độ phủ từ khóa được hiệu chỉnh trên bộ câu hỏi này, và hai ca kiểm thử đơn vị đòi bộ câu hỏi này cho kết quả nhất định. Kết quả truy hồi trên bộ này vì thế có thể tốt hơn kết quả trên câu hỏi mới.
- **Nhãn chưa được kiểm tra.** Bộ câu hỏi được soạn với sự hỗ trợ của công cụ AI, và chưa có người kiểm tra nhãn. Nhãn được soạn khi kho chỉ có Luật Lâm nghiệp. Nay kho có thêm 28 văn bản, nên một Điều của nghị định hay thông tư cũng trả lời đúng câu hỏi vẫn bị tính là trượt. Kết quả vì thế có thể kém hơn thực tế.
- **Trình giả lập trong kiểm thử API.** Các ca chatbot dùng dịch vụ AI giả lập. Chúng kiểm tra máy chủ backend, không kiểm tra truy hồi hay câu trả lời thật.
- **Mức đồng thời thấp.** Các ca đồng thời dùng từ 5 đến 15 yêu cầu. Chúng kiểm tra tính đúng, không đo tải.
- **Kiểm thử viết cùng đợt với mã sửa.** Phần lớn bộ kiểm thử được viết cùng đợt sửa mã mà chúng kiểm tra. Do đó, một giả định sai trong mã có thể được lặp lại trong ca kiểm thử.
- **Phiên bản image không cố định.** Bốn image chỉ ghi phiên bản chính ([mục 4.1](#sec:c4-moi-truong)), nên một lần chạy lại vào thời điểm khác có thể dùng phiên bản khác.

[MISSING: các yếu tố khác nhóm nhận thấy khi chạy kiểm thử, và cách nhóm giảm ảnh hưởng của từng yếu tố, ví dụ soạn bộ câu hỏi kiểm tra riêng hoặc nhờ người có chuyên môn kiểm tra nhãn]

## 5.9. Đánh giá so với mục tiêu {#sec:c5-danh-gia}

@tbl:c5-muc-tieu gắn mỗi mục tiêu với các yêu cầu và mục chứa kết quả của nó. Hai cột cuối do nhóm điền sau khi có kết quả.

| Mục tiêu | Yêu cầu | Kết quả ở | Đạt, đạt một phần hay chưa đạt | Căn cứ |
|---|---|---|---|---|
| O1 | R1.1 đến R1.3 | [mục 5.4.1](#sec:c5-don-vi) | [MISSING] | [MISSING] |
| O2 | R2.1 đến R2.3 | [mục 5.5](#sec:c5-truy-hoi) | [MISSING] | [MISSING] |
| O3 | R3.1 đến R3.4 | [mục 5.5](#sec:c5-truy-hoi), [mục 5.6](#sec:c5-cau-tra-loi) | [MISSING] | [MISSING] |
| O4 | R4.1, R4.2 | [mục 5.6](#sec:c5-cau-tra-loi) | [MISSING] | [MISSING] |
| O5 | R5.1 đến R5.8 | [mục 5.4.3](#sec:c5-api) | [MISSING] | [MISSING] |
| O6 | R6.1 đến R6.3 | [mục 5.4.2](#sec:c5-tich-hop), [mục 5.4.3](#sec:c5-api) | [MISSING] | [MISSING] |
| O7 | R7.1 đến R7.5 | [mục 5.4.2](#sec:c5-tich-hop), [mục 5.4.3](#sec:c5-api) | [MISSING] | [MISSING] |
| O8 | R8.1 đến R8.3 | [mục 5.7](#sec:c5-trien-khai) | [MISSING] | [MISSING] |

: Đánh giá theo mục tiêu {#tbl:c5-muc-tieu}

[MISSING: danh sách mục tiêu O1 đến O8 đã được nhóm chốt ở Mở đầu; nếu nhóm đổi mục tiêu thì sửa cột "Yêu cầu" cho khớp]

[MISSING: đánh giá của nhóm cho từng mục tiêu, dựa trên số liệu ở các mục trên và các yếu tố ở [mục 5.8](#sec:c5-do-tin-cay): mục tiêu nào đạt, mục tiêu nào chưa, vì sao; các điểm khác với thiết kế ở @tbl:c4-khac-biet ảnh hưởng tới mục tiêu nào]

## 5.10. Tiểu kết chương 5 {#sec:c5-tieu-ket}

Chương này lập kế hoạch kiểm thử ở năm mức và gắn từng yêu cầu của Chương 3 với ca kiểm thử. Kho mã đã có bốn bộ kiểm thử tự động và bán tự động:

- 94 ca kiểm thử đơn vị của dịch vụ AI;
- 9 ca kiểm thử tích hợp của máy chủ backend;
- bộ kiểm thử API đầu cuối gồm 15 mục;
- script đánh giá truy hồi trên bộ 42 câu hỏi.

Chín yêu cầu chưa có ca kiểm thử nào, chủ yếu là các yêu cầu về chất lượng câu trả lời và về triển khai. Các bảng kết quả trong chương được để trống, cho tới khi nhóm chạy kiểm thử trên bản được gắn thẻ. Đánh giá so với mục tiêu ở [mục 5.9](#sec:c5-danh-gia) do nhóm viết dựa trên các kết quả đó, cùng các yếu tố giới hạn độ tin cậy ở [mục 5.8](#sec:c5-do-tin-cay).
