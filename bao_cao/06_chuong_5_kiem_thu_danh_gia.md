# CHƯƠNG 5. KIỂM THỬ VÀ ĐÁNH GIÁ {#sec:c5}

Chương này trình bày kế hoạch kiểm thử gắn với các yêu cầu ở [Chương 3](#sec:c3), các bộ kiểm thử có trong kho mã, môi trường và kết quả kiểm thử, rồi đánh giá hệ thống so với mục tiêu. Mọi kết quả trong chương lấy từ các lần chạy trên phiên bản được gắn thẻ `v1.1.0`. Ô kết quả nào chưa có lần chạy thì để [MISSING]. Kết quả không đạt được ghi lại như kết quả đạt.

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

Mức thứ năm chưa có bộ kiểm thử có sẵn: kho mã chưa có bộ hội thoại nhiều lượt, tiêu chí chấm câu trả lời hay bảng chấm ([mục 5.6](#sec:c5-cau-tra-loi)).

**Nguồn gốc của các bộ kiểm thử.** Bộ kiểm thử tích hợp có từ ngày 05/11/2026 và được sửa ngày 04/12/2026. Bộ kiểm thử đơn vị, bộ kiểm thử API, script đánh giá và bộ câu hỏi được thêm ngày 05/12/2026. Bộ câu hỏi chưa có người kiểm tra nhãn. Mỗi lần chạy được thực hiện trên bản được gắn thẻ, lưu nguyên đầu ra, và ghi cả ca không đạt cùng nguyên nhân.

## 5.2. Truy vết yêu cầu và ca kiểm thử {#sec:c5-truy-vet}

@tbl:c5-truy-vet gắn mỗi yêu cầu ở [mục 3.1](#sec:c3-tac-nhan) và [mục 3.2](#sec:c3-phi-chuc-nang) với cách kiểm thử và các ca kiểm thử đã có. Cột cuối ghi tên lớp kiểm thử đơn vị, số ca tích hợp (ví dụ 1.2), hoặc tên mục của bộ kiểm thử API (ví dụ `chatbot`).

| Mã | Yêu cầu | Ca kiểm thử đã có |
|---|---|---|
| R1.1, R1.2 | Kho gồm Luật Lâm nghiệp và 28 văn bản khác, theo Điều, Khoản | `CommittedCorpusTest`, `RebuildTest`, `ConsolidatedFixesTest`, `ParseDocumentTest`; đối chiếu mẫu thủ công: chưa có |
| R1.3 | Ghi chú sửa đổi đúng | Chưa có |
| R2.1, R2.2 | Trả đoạn liên quan nhất; câu hỏi nêu "Điều N" trả đúng Điều N | 32 câu theo nội dung, 4 câu nêu số Điều; `FusionTest`, `CitationTest` |
| R2.3 | So sánh cấu hình truy hồi | Chế độ `lexical` và `service`; chưa có chế độ chỉ vector |
| R3.1, R3.3 | Trích dẫn đúng, không thêm ngoài ngữ cảnh; ghi đường xử lý | Chưa có |
| R3.2 | Câu hỏi ngoài phạm vi nhận "không tìm thấy" | 6 câu ngoài phạm vi; `EvidenceThresholdTest`, `RagServiceTest`; chưa có ca đầu cuối |
| R3.4 | Không có đường trả lời dự phòng | `chatbot` (502, 503, 504); `RagServiceTest` |
| R4.1, R4.2 | Viết lại câu hỏi; kiểm duyệt và sinh lại bản nháp | Chưa có |
| R5.1, R5.2, R5.4, R5.5, R5.7, R5.8 | Tài khoản, tra cứu, phiên hội thoại, quản trị, hồ sơ, đề xuất nội dung | Mục `auth`, `user`, `news`, `documents`, `chatbot`, `admin`, `user-info` của bộ kiểm thử API; OAuth chỉ kiểm tra bước chuyển hướng |
| R6.1 đến R6.3 | Hạn mức token; kích hoạt gói khi SePay xác nhận; không trừ sai | Ca 1.1 đến 1.4; `chatbot`, `subscription`, `payment`; đặt lại lúc 00:00 UTC: chưa có |
| R7.1, R7.2 | Chống truy cập dữ liệu người khác; chống SQL injection | Ca 2.1 đến 2.3, 3.1, 3.2; `chatbot`, `payment`, `security` |
| R7.3 | Không có bí mật trong mã nguồn | Chưa có |
| R7.4, R7.5 | Đăng xuất thu hồi JWT; hạn chế dò mật khẩu và mã xác minh | `auth`, `ratelimit`, `user` |
| R8.1 đến R8.3 | Docker Compose; thời gian phản hồi; bộ nhớ | Chưa có |

: Truy vết yêu cầu tới ca kiểm thử {#tbl:c5-truy-vet}

Chín yêu cầu chưa có ca kiểm thử nào: R1.3, R3.1, R3.3, R4.1, R4.2, R7.3, R8.1, R8.2 và R8.3. Nhóm bổ sung ca kiểm thử cho các yêu cầu này bằng một script bash, đặt cùng kết quả chạy trong thư mục `bao_cao/kiemthu/`. [MISSING: ca kiểm thử và kết quả của chín yêu cầu trên, ghi sau khi chạy script trên máy chủ thật]

## 5.3. Môi trường kiểm thử {#sec:c5-moi-truong}

@tbl:c5-moi-truong ghi môi trường của các lần chạy.

| Hạng mục | Giá trị |
|---|---|
| Phiên bản mã | Thẻ `v1.1.1` |
| Máy chạy kiểm thử đơn vị và kiểm thử tích hợp | [MISSING: hệ điều hành, phiên bản Python và Node.js của lần chạy] |
| Cơ sở dữ liệu của kiểm thử tích hợp | MySQL 8.0 |
| Máy chủ triển khai | Một máy chủ AWS, Ubuntu 22.04, ổ đĩa 100 GB, sau Cloudflare |
| Mô hình ngôn ngữ | vLLM, `Qwen/Qwen3.5-4B`, GPU NVIDIA L4, RAM 8 GB (cùng máy chủ triển khai) |
| Ngày chạy và người chạy | [MISSING: ghi khi chạy] |

: Môi trường kiểm thử {#tbl:c5-moi-truong}

Các bộ kiểm thử ghi dữ liệu vào hệ thống được thử nên phải chạy trên môi trường thử nghiệm, không chạy trên hệ thống đang phục vụ người dùng. Kiểm thử tích hợp tạo và xóa hai người dùng có mã 888801 và 888802; kiểm thử API để lại đơn hàng và nhật ký token của người dùng thử, và chế độ giả lập thông báo thanh toán cấp gói và token thật mà không có giao dịch thật; mục `ratelimit` khóa địa chỉ IP của máy chạy trong 15 phút.

## 5.4. Kiểm thử tự động {#sec:c5-tu-dong}

### 5.4.1. Kiểm thử đơn vị của dịch vụ AI {#sec:c5-don-vi}

Bộ kiểm thử đơn vị gồm 94 ca trong chín tệp, chạy bằng mô-đun `unittest` của Python, với Milvus, Neo4j và mô hình ngôn ngữ giả. Các tệp kiểm tra dựng kho (`test_build_rag_corpus.py`, `test_legal_parser.py`, 31 ca), chuẩn hóa văn bản (`test_legal_text.py`, 13 ca), xếp hạng và ngưỡng bằng chứng (`test_hybrid_ranker.py`, 15 ca), nạp Milvus và Neo4j (`test_json_to_milvus.py`, `test_corpus_to_neo4j.py`, 18 ca), dịch vụ truy hồi (`test_rag_service.py`, 8 ca), script đánh giá (`test_evaluate_retrieval.py`, 6 ca) và số đoạn theo gói (`test_multi_agent_top_k.py`, 3 ca).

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

Bộ kiểm thử API gửi yêu cầu HTTP tới máy chủ backend, trực tiếp hoặc qua Nginx, rồi in `PASS`, `FAIL` hoặc `SKIP` cho từng ca. Hai trình giả lập đi kèm thay cho dịch vụ AI và máy chủ thư, nên các ca của mục `chatbot` kiểm tra cách máy chủ backend xử lý câu trả lời, lỗi và token, không kiểm tra chất lượng câu trả lời. Bộ kiểm thử có 15 mục: `health`, `auth`, `user`, `news`, `documents`, `user-info`, `subscription`, `payment`, `api-key`, `chatbot`, `admin`, `security`, `ai-engine`, `nginx` và `ratelimit`; mục `api-key` kiểm tra tính năng khóa API chưa phát hành nên không được chạy ở phiên bản `v1.1.1`. Một số ca chỉ chạy khi được bật riêng (trình giả lập dịch vụ AI, trình giả lập máy chủ thư, giả lập thông báo thanh toán, `ratelimit`, hai địa chỉ cổng cho mục `nginx`), nếu không thì bị bỏ qua (`SKIP`). Hướng dẫn chạy nằm trong `tools/api-test/README.md`; lệnh chạy qua Nginx của bản triển khai thử:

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



Hai độ đo trên chưa xét ngưỡng bằng chứng. Sau khi áp ngưỡng, script tính thêm hai tỉ lệ:

- tỉ lệ từ chối đúng: phần câu ngoài phạm vi nhận ngữ cảnh rỗng;
- tỉ lệ từ chối nhầm: phần câu trong phạm vi nhận ngữ cảnh rỗng.

Script cũng quét các cặp ngưỡng, để thấy hai tỉ lệ trên đổi theo ngưỡng ra sao: ngưỡng tương đồng cosine từ 0,30 đến 0,70 và ngưỡng độ phủ từ khóa từ 0,40 đến 1,00, cùng bước 0,05.

**Cấu hình so sánh (R2.3).** Script có hai chế độ:

- `lexical`: chỉ BM25 cùng bước ưu tiên Điều được nêu đích danh. Chế độ này chạy ngoại tuyến trên tệp kho;
- `service`: truy hồi lai đúng như dịch vụ AI, gồm Milvus, mô hình embedding, BM25 và RRF. Chế độ này chạy trong container của dịch vụ AI.

Script chưa có chế độ chỉ dùng vector, nên R2.3 mới so sánh được hai trong ba cấu hình đã nêu ở [mục 3.1](#sec:c3-tac-nhan). Nhóm quyết định thêm chế độ chỉ dùng vector. [MISSING: thêm chế độ `vector` vào script đánh giá, rồi thêm kết quả chế độ này vào các bảng dưới]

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

Các ngưỡng hiện hành là 0,45 cho độ tương đồng cosine và 0,5 cho độ phủ từ khóa ([mục 2.2](#sec:c2-vector)). Chú thích trong `config.py` ghi rằng ngưỡng 0,5 được hiệu chỉnh bằng chế độ `lexical` của chính script này, trên chính bộ câu hỏi này, nên kết quả trên bộ câu hỏi này không phải một phép đo độc lập của chất lượng truy hồi ([mục 5.8](#sec:c5-do-tin-cay)).

## 5.6. Đánh giá câu trả lời {#sec:c5-cau-tra-loi}

Các yêu cầu R3.1, R3.3, R4.1 và R4.2, cùng phần đầu cuối của R3.2, chỉ kiểm chứng được bằng câu trả lời của mô hình thật. Việc đánh giá gồm bốn bước: chạy `ai-engine/tests/test_multi_agent_chat.py` trên máy chủ với mô hình Qwen thật như phép thử khói; gửi một mẫu câu hỏi qua API của máy chủ backend bằng một tài khoản gói `free` và một tài khoản gói trả phí, lưu câu trả lời, trích dẫn, câu hỏi đã viết lại và `retrievalMethod`; chấm câu trả lời theo tiêu chí viết trước khi chấm; thống kê đường xử lý (R3.3) từ cột `retrievalMethod` của bảng `ChatMessages` và số bản nháp bị kiểm duyệt từ chối (R4.2) từ nhật ký của dịch vụ AI.

@tbl:c5-tieu-chi nêu các tiêu chí rút ra từ nội dung của R3.1, R3.2 và R4.1.

| Tiêu chí | Yêu cầu | Cách chấm | Kết quả |
|---|---|---|---|
| Mọi Điều, Khoản được trích dẫn có trong ngữ cảnh truy hồi | R3.1 | So danh sách trích dẫn với ngữ cảnh của lượt đó | [MISSING] |
| Câu trả lời không thêm thông tin ngoài ngữ cảnh | R3.1 | Người chấm đọc câu trả lời và ngữ cảnh | [MISSING] |
| Câu hỏi ngoài phạm vi nhận câu "không tìm thấy" | R3.2 | So câu trả lời với câu cố định của hệ thống | [MISSING] |
| Câu hỏi phụ thuộc lượt trước được viết lại thành câu tự đủ nghĩa | R4.1 | Người chấm đọc câu hỏi đã viết lại | [MISSING] |

: Tiêu chí chấm câu trả lời {#tbl:c5-tieu-chi}

[MISSING: mẫu câu hỏi và bộ hội thoại nhiều lượt, cỡ mẫu, người chấm và cách xử lý khi hai người chấm khác nhau; kết quả theo từng tiêu chí]

Ở mã `c65bc37`, câu hỏi ngoài phạm vi gửi bằng tài khoản gói `free` nhận mã 502 thay vì câu "không tìm thấy" (@tbl:c4-khac-biet, điểm 1). Nhóm sửa lỗi này trước khi gắn thẻ; [MISSING: ghi lại kết quả tiêu chí thứ ba cho gói `free` sau khi sửa].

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

**R8.2, thời gian phản hồi.** Đo thời gian từ lúc gửi câu hỏi tới lúc nhận câu trả lời, trên một tập câu hỏi cố định, riêng cho gói `free` và gói trả phí, bằng tùy chọn `-w "%{time_total}"` của `curl` khi gửi `POST /api/chatbot/message` kèm cookie đăng nhập. Nhóm không đặt ngưỡng thời gian vì không có cơ sở để chọn ngưỡng, và chỉ báo số đo.

| Gói | Số câu hỏi | Trung vị (giây) | Lớn nhất (giây) | Số lượt lỗi 504 |
|---|---|---|---|---|
| `free` | [MISSING] | [MISSING] | [MISSING] | [MISSING] |
| Trả phí | [MISSING] | [MISSING] | [MISSING] | [MISSING] |

: Thời gian phản hồi của chatbot {#tbl:c5-thoi-gian}

[MISSING: tập câu hỏi dùng để đo thời gian phản hồi]

Thời gian phản hồi phụ thuộc phần lớn vào mô hình ngôn ngữ (Qwen3.5-4B trên GPU NVIDIA L4), nên kết quả chỉ đúng với cấu hình này.

## 5.8. Các yếu tố ảnh hưởng tới độ tin cậy của kết quả {#sec:c5-do-tin-cay}

Các yếu tố sau giới hạn những gì kết quả ở chương này chứng minh được.

- **Bộ câu hỏi nhỏ.** Bộ có 42 câu, trong đó chỉ 4 câu nêu số Điều và 6 câu ngoài phạm vi; với 4 câu, mỗi câu trượt làm hit@k của nhóm đó đổi 25 điểm phần trăm.
- **Ngưỡng được chọn trên chính bộ câu hỏi.** Ngưỡng độ phủ từ khóa được hiệu chỉnh trên bộ câu hỏi này, nên kết quả có thể tốt hơn trên câu hỏi mới.
- **Nhãn chưa được kiểm tra.** Bộ câu hỏi chưa có người kiểm tra nhãn, và nhãn được soạn khi kho chỉ có Luật Lâm nghiệp. Nay kho có thêm 28 văn bản, nên một Điều của nghị định hay thông tư cũng trả lời đúng câu hỏi vẫn bị tính là trượt, và kết quả có thể kém hơn thực tế.
- **Trình giả lập trong kiểm thử API.** Các ca chatbot dùng dịch vụ AI giả lập, nên không kiểm tra truy hồi hay câu trả lời thật.
- **Mức đồng thời thấp.** Các ca đồng thời dùng từ 5 đến 15 yêu cầu, kiểm tra tính đúng chứ không đo tải.
- **Kiểm thử viết cùng đợt với mã sửa.** Một giả định sai trong mã có thể được lặp lại trong ca kiểm thử.
- **Phiên bản image không cố định.** Bốn image chỉ ghi phiên bản chính ([mục 4.1](#sec:c4-moi-truong)).


## 5.9. Đánh giá so với mục tiêu {#sec:c5-danh-gia}

@tbl:c5-muc-tieu gắn mỗi mục tiêu ở [Mở đầu](#sec:mo-dau) với các yêu cầu và mục chứa kết quả. Hai cột cuối được điền sau khi có kết quả.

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

[MISSING: đánh giá cho từng mục tiêu, dựa trên số liệu ở các mục trên và các yếu tố ở [mục 5.8](#sec:c5-do-tin-cay): mục tiêu nào đạt, mục tiêu nào chưa, vì sao]

## 5.10. Tiểu kết chương 5 {#sec:c5-tieu-ket}

Chương này lập kế hoạch kiểm thử ở năm mức và gắn từng yêu cầu của Chương 3 với ca kiểm thử. Kho mã có 94 ca kiểm thử đơn vị của dịch vụ AI, 9 ca kiểm thử tích hợp của máy chủ backend, bộ kiểm thử API đầu cuối gồm 15 mục và script đánh giá truy hồi trên bộ 42 câu hỏi. Chín yêu cầu chưa có ca kiểm thử sẽ được bổ sung bằng script trong `bao_cao/kiemthu/`. Các bảng kết quả được để trống cho tới khi chạy kiểm thử trên bản được gắn thẻ; đánh giá so với mục tiêu ở [mục 5.9](#sec:c5-danh-gia) dựa trên các kết quả đó và các yếu tố giới hạn độ tin cậy ở [mục 5.8](#sec:c5-do-tin-cay).
