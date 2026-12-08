# CHƯƠNG 3. PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG {#sec:c3}

Chương này trình bày tác nhân, yêu cầu và kiến trúc của hệ thống, rồi thiết kế theo từng nhóm ca sử dụng (từ [mục 3.4](#sec:c3-truy-hoi) đến [mục 3.11](#sec:c3-kho)). Mỗi nhóm gồm biểu đồ ca sử dụng kèm đặc tả, biểu đồ tuần tự và biểu đồ hoạt động.

## 3.1. Tác nhân và yêu cầu chức năng {#sec:c3-tac-nhan}

@tbl:c3-tac-nhan liệt kê các tác nhân và hệ thống bên ngoài.

| Tác nhân | Mô tả | Xác thực |
|---|---|---|
| Khách | Người truy cập chưa đăng nhập | Không |
| Người dùng | Tài khoản đã đăng nhập, có một gói dịch vụ | JWT |
| Quản trị viên | Một tài khoản quản trị duy nhất | JWT và vai trò quản trị |
| SePay (bên ngoài) | Cổng thanh toán, gửi kết quả thanh toán | Khóa bí mật dùng chung |
| Google, GitHub (bên ngoài) | Nhà cung cấp đăng nhập | OAuth 2.0 |
| Máy chủ thư (bên ngoài) | Gửi mã xác minh qua email | Tài khoản SMTP |
| Mô hình ngôn ngữ (vLLM) | Sinh câu trả lời theo yêu cầu của dịch vụ AI | Mạng nội bộ của máy chủ |
| Nhóm phát triển | Dựng và nạp kho dữ liệu pháp luật | Quyền truy cập máy chủ |

: Tác nhân và hệ thống bên ngoài {#tbl:c3-tac-nhan}

Người dùng kế thừa các ca sử dụng của khách; quản trị viên kế thừa các ca sử dụng của người dùng và không bị trừ token. @fig:c3-uc-nguoi-dung là bức tranh chung các ca sử dụng của khách và người dùng.

![Biểu đồ ca sử dụng của khách và người dùng](hinh/out/c3_ca_su_dung_nguoi_dung.svg){#fig:c3-uc-nguoi-dung width=14.9cm}

@tbl:c3-yeu-cau liệt kê yêu cầu chức năng; mã yêu cầu được dùng lại ở Chương 5.

| Mã | Yêu cầu | Tác nhân |
|---|---|---|
| R1.1 | Kho chứa Luật Lâm nghiệp bản hợp nhất, chia theo Điều, Khoản | — |
| R1.2 | Kho chứa toàn văn 28 văn bản khác, chia theo Điều, Khoản | — |
| R1.3 | Điều đã sửa đổi có ghi chú lịch sử sửa đổi | — |
| R2.1 | Trả về các đoạn văn bản liên quan nhất với câu hỏi | Người dùng |
| R2.2 | Câu hỏi nêu "Điều N" trả về đúng Điều N của đúng văn bản | Người dùng |
| R2.3 | So sánh được các cấu hình truy hồi | Nhóm phát triển |
| R3.1 | Câu trả lời trích dẫn Điều, Khoản có trong ngữ cảnh truy hồi | Người dùng |
| R3.2 | Câu hỏi ngoài phạm vi kho nhận câu trả lời "không tìm thấy" | Người dùng |
| R3.3 | Ghi lại câu hỏi đã viết lại, Điều được trích dẫn và đường xử lý | — |
| R4.1 | Câu hỏi phụ thuộc lượt trước được viết lại thành câu độc lập | Người dùng |
| R4.2 | Bản nháp được kiểm duyệt và sinh lại tối đa một lần | Người dùng |
| R5.1 | Đăng ký có mã xác minh, quên mật khẩu, đăng nhập bằng mật khẩu hoặc Google, GitHub, đăng xuất | Khách, người dùng |
| R5.2 | Tra cứu văn bản pháp luật và tin tức | Khách, người dùng |
| R5.3 | Tạo, xem, đổi tên, xóa phiên hội thoại | Người dùng |
| R5.4 | Quản trị tài khoản, tin tức, văn bản; duyệt đề xuất | Quản trị viên |
| R5.5 | Hồ sơ cá nhân, đổi email, đổi mật khẩu; lưu tin tức, văn bản và lịch sử xem | Người dùng |
| R5.6 | Người dùng gói Pro, Max đề xuất tin tức, văn bản; hiển thị sau khi duyệt | Người dùng, quản trị viên |
| R6.1 | Hạn mức token mỗi ngày theo gói, đặt lại lúc 00:00 UTC | Người dùng |
| R6.2 | Gói trả phí chỉ kích hoạt khi SePay xác nhận đúng số tiền; thông báo trùng không cấp token hai lần | Người dùng, SePay |

: Yêu cầu chức năng {#tbl:c3-yeu-cau}

@tbl:c3-uc-muc gom các ca sử dụng thành tám nhóm, trình bày ở các mục 3.4 đến 3.11.

| Mục | Nhóm ca sử dụng | Yêu cầu |
|---|---|---|
| 3.4 | Hỏi đáp với chatbot và quản lý phiên hội thoại | R2.1 đến R4.2, R5.3, R6.1 |
| 3.5 | Đăng ký, quên và đặt lại mật khẩu | R5.1 |
| 3.6 | Đăng nhập, đăng xuất và thu hồi phiên | R5.1 |
| 3.7 | Hồ sơ cá nhân, tin tức và văn bản đã lưu | R5.2, R5.5 |
| 3.8 | Đề xuất và duyệt nội dung | R5.6 |
| 3.9 | Gói dịch vụ, hạn mức token và thanh toán | R6.1, R6.2 |
| 3.10 | Quản trị tài khoản, tin tức, văn bản | R5.4 |
| 3.11 | Dựng và nạp kho dữ liệu pháp luật | R1.1 đến R1.3 |

: Nhóm ca sử dụng và yêu cầu {#tbl:c3-uc-muc}

## 3.2. Yêu cầu phi chức năng {#sec:c3-phi-chuc-nang}

@tbl:c3-phi-chuc-nang nêu các yêu cầu phi chức năng và cách thiết kế đáp ứng.

| Mã | Yêu cầu | Cách thiết kế đáp ứng |
|---|---|---|
| R3.4 | Không có đường trả lời dự phòng | Lỗi mô hình, truy hồi hoặc quá thời gian đều trả mã lỗi ([mục 3.4.2](#sec:c3-luot-hoi-dap)) |
| R6.3 | Không trừ token cho câu trả lời lỗi; không mất cập nhật số dư khi truy cập đồng thời | Lưu câu trả lời và trừ token trong một transaction, khóa dòng số dư |
| R7.1 | Không truy cập được dữ liệu của người khác | Mọi truy vấn phiên hội thoại và đơn hàng kiểm tra chủ sở hữu |
| R7.2 | Chống SQL injection | Câu SQL dùng tham số |
| R7.3 | Không có bí mật trong mã nguồn | Khóa và mật khẩu đọc từ biến môi trường |
| R7.4 | Đăng xuất làm JWT mất hiệu lực ngay | Danh sách thu hồi phiên trong MySQL ([mục 3.6](#sec:c3-xac-thuc)) |
| R7.5 | Hạn chế dò mật khẩu và mã xác minh | Giới hạn số lần sai ([mục 3.5.3](#sec:c3-otp), [mục 3.6.3](#sec:c3-thu-hoi)) |
| R8.1 | Toàn bộ hệ thống chạy trên một máy chủ bằng Docker | Chín dịch vụ khai báo trong một tệp Compose; vLLM chạy trong container riêng |
| R8.2 | Thời gian phản hồi của chatbot được đo | Đo trên máy chủ ([mục 5.4](#sec:c5-ket-qua)) |
| R8.3 | Bộ nhớ dùng được đo | Mỗi dịch vụ có giới hạn bộ nhớ riêng |

: Yêu cầu phi chức năng {#tbl:c3-phi-chuc-nang}

## 3.3. Kiến trúc tổng thể {#sec:c3-kien-truc}

Toàn bộ hệ thống chạy trên một máy chủ AWS EC2: ba dịch vụ ứng dụng và bốn kho dữ liệu chạy bằng Docker Compose; mô hình ngôn ngữ chạy trong một container vLLM riêng trên cùng máy chủ, cùng mạng Docker (@fig:c3-kien-truc). @tbl:c3-thanh-phan nêu vai trò của từng thành phần.

![Sơ đồ kiến trúc tổng thể của hệ thống](hinh/out/c3_kien_truc.svg){#fig:c3-kien-truc width=15.0cm}

| Thành phần | Vai trò |
|---|---|
| Ứng dụng web (Nginx) | Phục vụ giao diện React; chuyển tiếp yêu cầu API tới backend |
| Backend (NestJS) | Xác thực, phân quyền, nội dung, gói dịch vụ, thanh toán, lưu hội thoại |
| Dịch vụ AI (FastAPI) | Truy hồi lai, điều phối đa tác tử, gọi mô hình ngôn ngữ |
| vLLM | Phục vụ mô hình Qwen3.5-4B trên GPU |
| MySQL | Dữ liệu nghiệp vụ |
| Redis | Kiểm tra trạng thái kết nối của backend |
| Milvus (kèm etcd, MinIO) | Vector của các đoạn văn bản pháp luật |
| Neo4j | Đồ thị văn bản, Điều và ghi chú sửa đổi |

: Thành phần của hệ thống {#tbl:c3-thanh-phan}

- **Truy cập dữ liệu.** Trình duyệt chỉ gọi Nginx. Backend là thành phần duy nhất dùng MySQL; dịch vụ AI là thành phần duy nhất đọc Milvus, Neo4j và gọi vLLM. Vì vậy backend kiểm tra hạn mức trước khi gọi dịch vụ AI và trừ token sau khi nhận câu trả lời.
- **Cổng mạng.** Trong các dịch vụ của hệ thống, chỉ cổng công khai của Nginx mở ra Internet, qua Cloudflare tại https://forestrylaw.app/; cổng 22 dùng để quản trị máy chủ. Trang quản trị dùng một cổng riêng chỉ nghe trên 127.0.0.1; các dịch vụ còn lại chỉ gọi nhau trong mạng nội bộ của Docker.
- **Thời gian chờ.** Nginx chờ backend 310 giây cho câu hỏi chatbot; backend chờ dịch vụ AI 300 giây; dịch vụ AI chờ mỗi lần gọi mô hình 120 giây.

### 3.3.1. Cơ sở dữ liệu MySQL {#sec:c3-du-lieu-mysql}

MySQL giữ dữ liệu nghiệp vụ trong 14 bảng đang dùng:

- tài khoản và phiên: người dùng, phiên đã thu hồi;
- nội dung: tin tức, văn bản pháp luật;
- dữ liệu cá nhân: tin tức đã lưu, lịch sử xem tin tức, văn bản đã lưu, lịch sử xem văn bản;
- hội thoại: phiên hội thoại, tin nhắn;
- gói và thanh toán: gói dịch vụ, gói của người dùng, đơn hàng, nhật ký trừ token.

Lược đồ được tạo bằng tệp khởi tạo và các tệp migration khi container MySQL chạy lần đầu. Kho văn bản pháp luật dùng cho chatbot nằm trong Milvus và Neo4j ([mục 3.11](#sec:c3-kho)).

### 3.3.2. Giao diện lập trình {#sec:c3-api}

- Backend cung cấp 78 endpoint REST trả JSON: 23 công khai, 4 không bắt buộc đăng nhập, 33 cần đăng nhập và 18 chỉ dành cho quản trị viên. Danh sách ở [Phụ lục A](#sec:pl-api).
- Dữ liệu vào được kiểm tra theo lớp DTO; trường không khai báo bị từ chối với mã 400.
- Dịch vụ AI chỉ nghe trong mạng nội bộ; backend gọi hai endpoint của nó: kiểm tra trạng thái và hỏi đáp. Yêu cầu hỏi đáp gồm câu hỏi (tối đa 4.000 ký tự), mã phiên hội thoại, hạng gói và tối đa 12 tin nhắn lịch sử.

### 3.3.3. Biểu đồ lớp tổng quan {#sec:c3-lop}

@fig:c3-lop-tong-quan gộp các lớp của backend, dịch vụ AI và script nạp kho theo ba tầng:

- **Tầng Controller:** tệp gọi API của giao diện («boundary»), controller («control») và guard.
- **Tầng Service:** lớp xử lý nghiệp vụ, tiện ích và script nạp kho.
- **Tầng Entity:** bảng MySQL, collection Milvus và nhãn nút Neo4j.

Mũi tên nét đứt giữa các lớp xử lý là lời gọi HTTP; nét liền là phụ thuộc; đầu tam giác rỗng là kế thừa; nét đứt tới tầng Entity là truy vấn.

![Biểu đồ lớp tổng quan của hệ thống](hinh/out/c3_lop_tong_quan.svg){#fig:c3-lop-tong-quan width=15.5cm}

## 3.4. Hỏi đáp với chatbot và quản lý phiên hội thoại {#sec:c3-truy-hoi}

### 3.4.1. Biểu đồ ca sử dụng {#sec:c3-uc-hoi-dap}

@fig:c3-uc-hoi-dap là biểu đồ ca sử dụng của nhóm này; @tbl:c3-uc-chatbot và @tbl:c3-uc-phien đặc tả hai ca sử dụng chính.

![Biểu đồ ca sử dụng hỏi đáp và quản lý phiên hội thoại](hinh/out/c3_uc_hoi_dap.svg){#fig:c3-uc-hoi-dap width=15.5cm}

+--------------------+----------------------------------------------------------------+
| Mục                | Nội dung                                                       |
+====================+================================================================+
| Tác nhân           | Người dùng                                                     |
+--------------------+----------------------------------------------------------------+
| Tiền điều kiện     | - Đã đăng nhập                                                 |
|                    | - Số dư token từ 50 trở lên                                    |
+--------------------+----------------------------------------------------------------+
| Luồng chính        | 1. Người dùng gửi câu hỏi, kèm mã phiên hội thoại nếu hỏi      |
|                    |    tiếp.                                                       |
|                    | 2. Backend kiểm tra số dư, lưu câu hỏi, đọc 10 tin nhắn gần    |
|                    |    nhất.                                                       |
|                    | 3. Backend gửi câu hỏi, lịch sử và hạng gói cho dịch vụ AI.    |
|                    | 4. Dịch vụ AI truy hồi điều luật và sinh câu trả lời.          |
|                    | 5. Backend lưu câu trả lời và trừ token trong một transaction. |
|                    | 6. Người dùng nhận câu trả lời, trích dẫn và số dư còn lại.    |
+--------------------+----------------------------------------------------------------+
| Luồng thay thế     | - Không đoạn nào đạt ngưỡng bằng chứng: trả câu "không tìm     |
|                    |   thấy".                                                       |
|                    | - Lời chào: tác tử trò chuyện trả lời, không truy hồi.         |
+--------------------+----------------------------------------------------------------+
| Ngoại lệ           | - Số dư không đủ: mã 429.                                      |
|                    | - Phiên của người khác: mã 403.                                |
|                    | - Dịch vụ AI lỗi hoặc quá thời gian: mã 502, 503 hoặc 504,     |
|                    |   không trừ token.                                             |
+--------------------+----------------------------------------------------------------+
| Hậu điều kiện      | - Câu hỏi và câu trả lời nằm trong phiên                       |
|                    | - Số dư giảm theo số token mô hình đã dùng                     |
+--------------------+----------------------------------------------------------------+

: Đặc tả ca sử dụng hỏi đáp với chatbot {#tbl:c3-uc-chatbot}

+--------------------+----------------------------------------------------------------+
| Mục                | Nội dung                                                       |
+====================+================================================================+
| Tác nhân           | Người dùng                                                     |
+--------------------+----------------------------------------------------------------+
| Luồng chính        | - Xem danh sách phiên, tạo phiên mới                           |
|                    | - Mở một phiên cùng các tin nhắn                               |
|                    | - Đổi tên hoặc xóa phiên                                       |
+--------------------+----------------------------------------------------------------+
| Ngoại lệ           | - Phiên của người khác: mã 403                                 |
+--------------------+----------------------------------------------------------------+
| Hậu điều kiện      | - Xóa phiên xóa cả tin nhắn trong cùng một transaction         |
+--------------------+----------------------------------------------------------------+

: Đặc tả ca sử dụng quản lý phiên hội thoại {#tbl:c3-uc-phien}

### 3.4.2. Biểu đồ tuần tự {#sec:c3-luot-hoi-dap}

@fig:c3-tuan-tu-hoi-dap mô tả một lượt hỏi đáp từ giao diện qua backend tới dịch vụ AI.

![Biểu đồ tuần tự một lượt hỏi đáp với chatbot](hinh/out/c3_tuan_tu_hoi_dap.svg){#fig:c3-tuan-tu-hoi-dap width=12.4cm}

- Backend chỉ nhận phản hồi có câu trả lời, tên mô hình và số token lớn hơn 0; token bị trừ đúng theo số mô hình báo về.
- Hệ thống không có đường trả lời dự phòng: một bước lỗi thì lượt hỏi thất bại, người dùng nhận mã lỗi và không bị trừ token (@tbl:c3-loi-hoi-dap).

[]{#sec:c3-loi-hoi-dap}

| Tình huống | Dịch vụ AI trả | Backend trả |
|---|---|---|
| Mô hình ngôn ngữ lỗi hoặc quá thời gian | 502 | 502 |
| Không truy vấn được Milvus hoặc Neo4j | 503 | 502 |
| Lỗi khác trong dịch vụ AI | 500 | 502 |
| Phản hồi thiếu câu trả lời, tên mô hình hoặc số token | 200 | 502 |
| Không kết nối được dịch vụ AI | | 503 |
| Dịch vụ AI không trả lời trong 300 giây | | 504 |

: Các trường hợp lỗi của một lượt hỏi đáp {#tbl:c3-loi-hoi-dap}

### 3.4.3. Biểu đồ hoạt động {#sec:c3-do-thi-tac-tu}

Trong dịch vụ AI, câu hỏi đi qua đồ thị LangGraph bảy nút (@fig:c3-do-thi-tac-tu).

![Biểu đồ hoạt động của đồ thị tác tử trong dịch vụ AI](hinh/out/c3_do_thi_tac_tu.svg){#fig:c3-do-thi-tac-tu width=15.2cm}

- **Tác tử định tuyến:** chọn nhánh pháp lý hoặc nhánh trò chuyện.
- **Tác tử viết lại câu hỏi:** khi có lịch sử, viết câu hỏi thành câu tự đủ nghĩa.
- **Bước truy hồi lai:** lấy 40 cửa sổ từ Milvus và 40 đoạn theo BM25, hợp nhất bằng RRF, ưu tiên Điều được nêu đích danh, lọc theo ngưỡng bằng chứng, rồi lấy ghi chú sửa đổi từ Neo4j.
- **Bước phân tích ngữ cảnh:** bật chế độ suy nghĩ với câu hỏi về mức xử phạt, khối lượng gỗ, tranh chấp.
- **Tác tử tổng hợp:** sinh câu trả lời chỉ từ ngữ cảnh, trích dẫn Điều, Khoản và tên văn bản; ngữ cảnh rỗng thì trả câu "không tìm thấy" mà không gọi mô hình.
- **Tác tử kiểm duyệt:** đối chiếu bản nháp với ngữ cảnh; bản nháp không đạt quay lại tác tử tổng hợp một lần.
- **Tác tử trò chuyện:** trả lời lời chào và giới thiệu chức năng.

Cấu hình theo gói ở @tbl:c3-goi.

## 3.5. Đăng ký, quên và đặt lại mật khẩu {#sec:c3-dang-ky}

### 3.5.1. Biểu đồ ca sử dụng {#sec:c3-uc-dang-ky}

@fig:c3-uc-dang-ky là biểu đồ ca sử dụng của nhóm này; @tbl:c3-uc-dang-ky và @tbl:c3-uc-quen-mk đặc tả hai ca sử dụng.

![Biểu đồ ca sử dụng đăng ký và quên mật khẩu](hinh/out/c3_uc_dang_ky.svg){#fig:c3-uc-dang-ky width=15.5cm}

+--------------------+----------------------------------------------------------------+
| Mục                | Nội dung                                                       |
+====================+================================================================+
| Tác nhân           | Khách                                                          |
+--------------------+----------------------------------------------------------------+
| Luồng chính        | 1. Khách nhập tên đăng nhập, họ tên, số điện thoại, email, mật |
|                    |    khẩu.                                                       |
|                    | 2. Hệ thống kiểm tra dữ liệu và gửi mã 6 chữ số tới email.     |
|                    | 3. Khách nhập đúng mã, tài khoản được tạo.                     |
+--------------------+----------------------------------------------------------------+
| Ngoại lệ           | - Thiếu trường, mật khẩu yếu, số điện thoại sai: mã 400        |
|                    | - Tên đăng nhập hoặc email đã có: mã 400                       |
|                    | - Không gửi được thư: hủy mã, báo lỗi                          |
+--------------------+----------------------------------------------------------------+
| Ràng buộc          | - Mật khẩu từ 8 ký tự, có chữ hoa, chữ thường, chữ số và ký tự |
|                    |   đặc biệt                                                     |
+--------------------+----------------------------------------------------------------+

: Đặc tả ca sử dụng đăng ký tài khoản {#tbl:c3-uc-dang-ky}

+--------------------+----------------------------------------------------------------+
| Mục                | Nội dung                                                       |
+====================+================================================================+
| Tác nhân           | Khách                                                          |
+--------------------+----------------------------------------------------------------+
| Luồng chính        | 1. Khách nhập email và nhận mã xác minh.                       |
|                    | 2. Khách nhập đúng mã.                                         |
|                    | 3. Khách đặt mật khẩu mới trong vòng 15 phút.                  |
+--------------------+----------------------------------------------------------------+
| Ràng buộc          | - Câu trả lời giống nhau dù email có tài khoản hay không       |
|                    | - Mã chỉ dùng được một lần                                     |
+--------------------+----------------------------------------------------------------+

: Đặc tả ca sử dụng quên và đặt lại mật khẩu {#tbl:c3-uc-quen-mk}

### 3.5.2. Biểu đồ tuần tự {#sec:c3-tt-dang-ky}

Đăng ký (@fig:c3-tt-dang-ky) gồm hai giai đoạn: gửi mã xác minh qua email, rồi xác minh mã để tạo tài khoản. Quên mật khẩu (@fig:c3-tt-quen-mat-khau) thêm giai đoạn đặt mật khẩu mới sau khi mã đúng.

![Biểu đồ tuần tự đăng ký tài khoản](hinh/out/c3_tt_dang_ky.svg){#fig:c3-tt-dang-ky width=11.2cm}

![Biểu đồ tuần tự quên và đặt lại mật khẩu](hinh/out/c3_tt_quen_mat_khau.svg){#fig:c3-tt-quen-mat-khau width=10.2cm}

### 3.5.3. Biểu đồ hoạt động {#sec:c3-otp}

Đăng ký, quên mật khẩu và đổi email dùng chung một kho mã xác minh (@fig:c3-hd-ma-xac-minh):

- mã 6 chữ số, sinh ngẫu nhiên an toàn mật mã, hiệu lực 10 phút;
- nhập sai tối đa 10 lần, lần thứ 10 hủy mã và trả 429;
- hai lần phát mã cách nhau ít nhất 60 giây, mỗi email tối đa 5 mã trong 24 giờ.

![Biểu đồ hoạt động vòng đời của mã xác minh](hinh/out/c3_hd_ma_xac_minh.svg){#fig:c3-hd-ma-xac-minh width=8.4cm}

## 3.6. Đăng nhập, đăng xuất và thu hồi phiên {#sec:c3-xac-thuc}

### 3.6.1. Biểu đồ ca sử dụng {#sec:c3-uc-dang-nhap}

@fig:c3-uc-dang-nhap là biểu đồ ca sử dụng của nhóm này; @tbl:c3-uc-dang-nhap đặc tả ca sử dụng.

![Biểu đồ ca sử dụng đăng nhập và đăng xuất](hinh/out/c3_uc_dang_nhap.svg){#fig:c3-uc-dang-nhap width=15.5cm}

+--------------------+----------------------------------------------------------------+
| Mục                | Nội dung                                                       |
+====================+================================================================+
| Tác nhân           | Khách, người dùng                                              |
+--------------------+----------------------------------------------------------------+
| Luồng chính        | 1. Khách đăng nhập bằng mật khẩu hoặc Google, GitHub.          |
|                    | 2. Hệ thống phát JWT mang mã phiên đăng nhập, đặt trong cookie |
|                    |    HttpOnly.                                                   |
|                    | 3. Khi đăng xuất, mã phiên đăng nhập được ghi vào danh sách    |
|                    |    thu hồi rồi xóa cookie.                                     |
+--------------------+----------------------------------------------------------------+
| Ngoại lệ           | - Sai tài khoản hoặc mật khẩu: mã 400, một câu thông báo chung |
|                    | - Sai quá số lần cho phép: mã 429 kèm thời gian chờ            |
|                    | - JWT đã thu hồi hoặc hết hạn: mã 401                          |
+--------------------+----------------------------------------------------------------+

: Đặc tả ca sử dụng đăng nhập và đăng xuất {#tbl:c3-uc-dang-nhap}

Mỗi endpoint cần xác thực được gắn một guard (@tbl:c3-guard).

| Guard | Nhận | Số endpoint |
|---|---|---|
| Xác thực người dùng, đọc lại tài khoản | JWT | 20 |
| Xác thực người dùng theo token | JWT | 8 |
| Xác thực chatbot | JWT | 5 |
| Xác thực không bắt buộc | JWT hoặc khách | 4 |
| Xác thực quản trị | JWT, đúng tài khoản và vai trò quản trị | 18 |

: Các guard của backend {#tbl:c3-guard}

### 3.6.2. Biểu đồ tuần tự {#sec:c3-tt-dang-nhap}

Đăng nhập OAuth (@fig:c3-tt-oauth) dùng một chuỗi ngẫu nhiên chống giả mạo yêu cầu, lưu trong cookie ngắn hạn, chỉ dùng một lần, và chỉ nhận email đã được nhà cung cấp xác minh.

![Biểu đồ tuần tự đăng nhập bằng Google hoặc GitHub](hinh/out/c3_tt_oauth.svg){#fig:c3-tt-oauth width=13.3cm}

Khi đăng xuất (@fig:c3-tt-dang-xuat), mã phiên đăng nhập được ghi vào danh sách thu hồi; mọi guard tra danh sách này sau khi kiểm tra chữ ký, nên JWT đã thu hồi bị từ chối (@fig:c3-tt-dung-lai-jwt-cu).

![Biểu đồ tuần tự đăng xuất và thu hồi phiên](hinh/out/c3_tt_dang_xuat.svg){#fig:c3-tt-dang-xuat width=15.5cm}

![Biểu đồ tuần tự dùng lại JWT đã thu hồi](hinh/out/c3_tt_dung_lai_jwt_cu.svg){#fig:c3-tt-dung-lai-jwt-cu width=15.5cm}

### 3.6.3. Biểu đồ hoạt động {#sec:c3-thu-hoi}

Đăng nhập bằng mật khẩu (@fig:c3-hd-dang-nhap) có bộ đếm hai mức trong 15 phút: 5 lần sai cho một cặp tài khoản và địa chỉ IP, 20 lần sai cho một địa chỉ IP. Tài khoản không tồn tại và sai mật khẩu nhận cùng một thông báo.

![Biểu đồ hoạt động đăng nhập bằng mật khẩu](hinh/out/c3_hd_dang_nhap.svg){#fig:c3-hd-dang-nhap width=11.1cm}

## 3.7. Hồ sơ cá nhân, tin tức và văn bản đã lưu {#sec:c3-ho-so}

### 3.7.1. Biểu đồ ca sử dụng {#sec:c3-uc-ho-so}

@fig:c3-uc-ho-so là biểu đồ ca sử dụng của nhóm này; @tbl:c3-uc-ho-so đặc tả ca sử dụng.

![Biểu đồ ca sử dụng hồ sơ cá nhân, tin tức và văn bản đã lưu](hinh/out/c3_uc_ho_so.svg){#fig:c3-uc-ho-so width=15.5cm}

+--------------------+----------------------------------------------------------------+
| Mục                | Nội dung                                                       |
+====================+================================================================+
| Tác nhân           | Khách, người dùng                                              |
+--------------------+----------------------------------------------------------------+
| Luồng chính        | - Khách và người dùng xem, tìm tin tức; xem và tải văn bản     |
|                    | - Người dùng lưu, bỏ lưu tin tức, văn bản; xem, xóa lịch sử    |
|                    |   xem                                                          |
|                    | - Người dùng sửa hồ sơ, đổi ảnh đại diện, đổi mật khẩu, đổi    |
|                    |   email                                                        |
+--------------------+----------------------------------------------------------------+
| Ràng buộc          | - Chỉ nội dung đã duyệt được hiển thị                          |
|                    | - Ảnh đại diện: jpg, png, gif hoặc webp, tối đa 10 MB          |
|                    | - Đổi mật khẩu cần mật khẩu hiện tại                           |
+--------------------+----------------------------------------------------------------+

: Đặc tả ca sử dụng hồ sơ cá nhân và tra cứu {#tbl:c3-uc-ho-so}

### 3.7.2. Biểu đồ tuần tự {#sec:c3-tt-doi-email}

Khi đổi email (@fig:c3-tt-doi-email), mã xác minh được gửi tới email hiện tại, nên người chiếm được phiên đăng nhập không đổi được email nếu không đọc được hộp thư cũ.

![Biểu đồ tuần tự đổi email](hinh/out/c3_tt_doi_email.svg){#fig:c3-tt-doi-email width=13.0cm}

### 3.7.3. Biểu đồ hoạt động {#sec:c3-hd-doi-mat-khau}

Đổi mật khẩu (@fig:c3-hd-doi-mat-khau) yêu cầu mật khẩu hiện tại đúng và mật khẩu mới đủ mạnh; tài khoản chỉ đăng nhập bằng Google hoặc GitHub không có mật khẩu để đổi.

![Biểu đồ hoạt động đổi mật khẩu](hinh/out/c3_hd_doi_mat_khau.svg){#fig:c3-hd-doi-mat-khau width=15.5cm}

## 3.8. Đề xuất và duyệt nội dung {#sec:c3-de-xuat}

### 3.8.1. Biểu đồ ca sử dụng {#sec:c3-uc-de-xuat}

@fig:c3-uc-de-xuat là biểu đồ ca sử dụng của nhóm này; @tbl:c3-uc-de-xuat-dt đặc tả ca sử dụng.

![Biểu đồ ca sử dụng đề xuất và duyệt nội dung](hinh/out/c3_uc_de_xuat.svg){#fig:c3-uc-de-xuat width=15.5cm}

+--------------------+----------------------------------------------------------------+
| Mục                | Nội dung                                                       |
+====================+================================================================+
| Tác nhân           | Người dùng gói Pro, Max; quản trị viên                         |
+--------------------+----------------------------------------------------------------+
| Luồng chính        | 1. Người dùng gửi tin tức hoặc văn bản đề xuất.                |
|                    | 2. Đề xuất được lưu ở trạng thái chờ duyệt.                    |
|                    | 3. Quản trị viên duyệt hoặc từ chối kèm ghi chú.               |
+--------------------+----------------------------------------------------------------+
| Ngoại lệ           | - Gói không có quyền đề xuất: mã 403                           |
+--------------------+----------------------------------------------------------------+
| Hậu điều kiện      | - Chỉ nội dung đã duyệt hiện trong danh sách công khai         |
|                    | - Người đề xuất xem được danh sách đề xuất của mình            |
+--------------------+----------------------------------------------------------------+

: Đặc tả ca sử dụng đề xuất và duyệt nội dung {#tbl:c3-uc-de-xuat-dt}

### 3.8.2. Biểu đồ tuần tự {#sec:c3-tt-de-xuat}

@fig:c3-tt-de-xuat gồm hai giai đoạn: người dùng gửi đề xuất sau khi backend kiểm tra gói, rồi quản trị viên duyệt đề xuất.

![Biểu đồ tuần tự đề xuất và duyệt tin tức](hinh/out/c3_tt_de_xuat.svg){#fig:c3-tt-de-xuat width=12.4cm}

### 3.8.3. Biểu đồ hoạt động {#sec:c3-hd-de-xuat}

Một đề xuất ở trạng thái chờ duyệt cho tới khi quản trị viên duyệt hoặc từ chối; bài chưa duyệt chỉ hiện với quản trị viên và người đề xuất (@fig:c3-hd-de-xuat).

![Biểu đồ hoạt động vòng đời của một đề xuất](hinh/out/c3_hd_de_xuat.svg){#fig:c3-hd-de-xuat width=9.6cm}

## 3.9. Gói dịch vụ, hạn mức token và thanh toán {#sec:c3-goi}

### 3.9.1. Biểu đồ ca sử dụng {#sec:c3-han-muc}

@fig:c3-uc-goi là biểu đồ ca sử dụng của nhóm này; @tbl:c3-uc-mua-goi đặc tả ca sử dụng mua gói trả phí.

![Biểu đồ ca sử dụng gói dịch vụ và thanh toán](hinh/out/c3_uc_goi.svg){#fig:c3-uc-goi width=15.5cm}

| Gói | Giá mỗi tháng (đồng) | Token mỗi ngày | Viết lại câu hỏi, kiểm duyệt | Đoạn ngữ cảnh tối đa | Đề xuất nội dung |
|---|---|---|---|---|---|
| Free | 0 | 10.000 | Không | 5 | Không |
| Plus | 49.000 | 100.000 | Có | 8 | Không |
| Pro | 149.000 | 500.000 | Có | 8 | Có |
| Max | 299.000 | 2.000.000 | Có | 8 | Có |

: Các gói dịch vụ {#tbl:c3-goi}

So với các gói Pro và Max, gói Free có hạn mức token thấp nhất, không viết lại câu hỏi theo ngữ cảnh hội thoại, không kiểm duyệt bản nháp, nhận ít đoạn ngữ cảnh hơn và không được đề xuất nội dung.

+--------------------+----------------------------------------------------------------+
| Mục                | Nội dung                                                       |
+====================+================================================================+
| Tác nhân           | Người dùng, SePay                                              |
+--------------------+----------------------------------------------------------------+
| Luồng chính        | 1. Người dùng chọn gói cao hơn gói đang dùng.                  |
|                    | 2. Backend tạo đơn chờ thanh toán và biểu mẫu SePay đã ký.     |
|                    | 3. Người dùng chuyển khoản qua mã VietQR.                      |
|                    | 4. SePay gửi thông báo thanh toán, backend kích hoạt gói 30    |
|                    |    ngày.                                                       |
+--------------------+----------------------------------------------------------------+
| Ngoại lệ           | - Gói thấp hơn hoặc trùng gói đang dùng: mã 400                |
|                    | - Số tiền không khớp: mã 409, không kích hoạt                  |
|                    | - Thông báo trùng: không cộng token lần hai                    |
+--------------------+----------------------------------------------------------------+
| Quy tắc token      | - Số dư đặt lại theo hạn mức ngày lúc 00:00 UTC                |
|                    | - Số dư dưới 50 token thì chặn câu hỏi                         |
|                    | - Trừ token có khóa dòng số dư                                 |
|                    | - Quản trị viên không bị trừ token                             |
+--------------------+----------------------------------------------------------------+

: Đặc tả ca sử dụng mua gói trả phí {#tbl:c3-uc-mua-goi}

### 3.9.2. Biểu đồ tuần tự {#sec:c3-thanh-toan}

@fig:c3-tuan-tu-thanh-toan gồm ba giai đoạn: tạo đơn, nhận thông báo thanh toán từ SePay và xem kết quả.

![Biểu đồ tuần tự mua gói trả phí qua SePay](hinh/out/c3_tuan_tu_thanh_toan.svg){#fig:c3-tuan-tu-thanh-toan width=10.3cm}

### 3.9.3. Biểu đồ hoạt động {#sec:c3-hd-webhook}

@fig:c3-hd-webhook trình bày cách backend xử lý thông báo thanh toán của SePay:

- khóa bí mật sai hoặc thiếu: mã 401;
- thông báo đã thanh toán: kích hoạt đơn trong một transaction, đối chiếu số tiền, chỉ kích hoạt đơn đang chờ;
- thông báo hủy giao dịch: hủy đơn đang chờ hoặc đánh dấu đơn đã hoàn tất là bị hủy.

![Biểu đồ hoạt động xử lý thông báo thanh toán của SePay](hinh/out/c3_hd_webhook.svg){#fig:c3-hd-webhook width=15.0cm}

## 3.10. Quản trị tài khoản, tin tức, văn bản {#sec:c3-quan-tri}

### 3.10.1. Biểu đồ ca sử dụng {#sec:c3-uc-quan-tri}

@fig:c3-uc-quan-tri là biểu đồ ca sử dụng của quản trị viên; @tbl:c3-uc-quan-tri-dt đặc tả ca sử dụng.

![Biểu đồ ca sử dụng của quản trị viên](hinh/out/c3_ca_su_dung_quan_tri.svg){#fig:c3-uc-quan-tri width=15.5cm}

+--------------------+----------------------------------------------------------------+
| Mục                | Nội dung                                                       |
+====================+================================================================+
| Tác nhân           | Quản trị viên                                                  |
+--------------------+----------------------------------------------------------------+
| Tiền điều kiện     | - Đăng nhập bằng tài khoản quản trị, qua cổng quản trị         |
+--------------------+----------------------------------------------------------------+
| Luồng chính        | - Quản lý tài khoản: xem, tạo, sửa, xóa                        |
|                    | - Quản lý tin tức và văn bản: tạo, sửa, xóa, tải ảnh           |
|                    | - Duyệt đề xuất nội dung                                       |
|                    | - Xem 100 đơn hàng mới nhất                                    |
+--------------------+----------------------------------------------------------------+
| Ngoại lệ           | - Không phải quản trị viên: mã 403                             |
|                    | - Xóa tài khoản quản trị: bị từ chối                           |
+--------------------+----------------------------------------------------------------+

: Đặc tả ca sử dụng quản trị {#tbl:c3-uc-quan-tri-dt}

### 3.10.2. Biểu đồ tuần tự {#sec:c3-tt-quan-tri}

@fig:c3-tt-quan-tri lấy ví dụ xóa tài khoản: guard quản trị kiểm tra phiên đăng nhập trước khi yêu cầu tới controller.

![Biểu đồ tuần tự xóa tài khoản qua cổng quản trị](hinh/out/c3_tt_quan_tri.svg){#fig:c3-tt-quan-tri width=15.5cm}

### 3.10.3. Biểu đồ hoạt động {#sec:c3-guard-quan-tri}

Guard quản trị đọc lại tài khoản ở mỗi yêu cầu, nên tài khoản bị đổi vai trò mất quyền ngay (@fig:c3-hd-quan-tri).

![Biểu đồ hoạt động kiểm tra quyền quản trị](hinh/out/c3_hd_quan_tri.svg){#fig:c3-hd-quan-tri width=11.7cm}

## 3.11. Dựng và nạp kho dữ liệu pháp luật {#sec:c3-kho}

### 3.11.1. Biểu đồ ca sử dụng {#sec:c3-uc-kho}

@fig:c3-uc-kho là biểu đồ ca sử dụng của nhóm này; @tbl:c3-uc-kho-dt đặc tả ca sử dụng.

![Biểu đồ ca sử dụng dựng và nạp kho dữ liệu](hinh/out/c3_uc_kho.svg){#fig:c3-uc-kho width=15.5cm}

+--------------------+----------------------------------------------------------------+
| Mục                | Nội dung                                                       |
+====================+================================================================+
| Tác nhân           | Nhóm phát triển                                                |
+--------------------+----------------------------------------------------------------+
| Luồng chính        | 1. Tách toàn văn 28 văn bản và Luật Lâm nghiệp hợp nhất thành  |
|                    |    Điều, Khoản.                                                |
|                    | 2. Ghép ghi chú sửa đổi, kiểm tra kho và ghi một tệp JSON.     |
|                    | 3. Nạp kho vào Milvus và Neo4j.                                |
|                    | 4. Khởi động lại dịch vụ AI để dựng kho đoạn cho BM25.         |
+--------------------+----------------------------------------------------------------+
| Ngoại lệ           | - Kho không hợp lệ: dừng, không ghi tệp                        |
|                    | - Collection hoặc đồ thị đã có dữ liệu: dừng nạp               |
+--------------------+----------------------------------------------------------------+
| Kết quả            | - 29 văn bản, 1.065 Điều, 4.787 đoạn                           |
|                    | - 56 đoạn của Luật Lâm nghiệp có ghi chú sửa đổi               |
+--------------------+----------------------------------------------------------------+

: Đặc tả ca sử dụng dựng và nạp kho dữ liệu {#tbl:c3-uc-kho-dt}

Mỗi đoạn là một Khoản của một Điều; phần trước Khoản 1 là một đoạn riêng. Khoản dài hơn 3.000 ký tự được chia thành các phần khoảng 1.800 ký tự.

### 3.11.2. Biểu đồ tuần tự {#sec:c3-tt-nap-kho}

Lệnh nạp kho (@fig:c3-tt-nap-kho) ghi các cửa sổ đoạn vào Milvus, rồi ghi nút văn bản, chương, Điều, Khoản vào Neo4j.

![Biểu đồ tuần tự nạp kho vào Milvus và Neo4j](hinh/out/c3_tt_nap_kho.svg){#fig:c3-tt-nap-kho width=15.5cm}

### 3.11.3. Sơ đồ thực thể liên kết {#sec:c3-du-lieu-milvus}

- **Milvus:** mỗi dòng là một cửa sổ của một đoạn, gồm thông tin văn bản, vị trí Điều, Khoản, nội dung đoạn, nội dung cửa sổ và vector (@fig:c3-erd-milvus). Mô tả của collection ghi bản kê gồm lược đồ, mô hình embedding, số đoạn và mã băm của kho.
- **Neo4j:** các nút văn bản, chương, Điều, Khoản và quan hệ sửa đổi mang ghi chú sửa đổi (@fig:c3-erd-neo4j).

![Sơ đồ thực thể liên kết của collection Milvus](hinh/out/c3_erd_milvus.svg){#fig:c3-erd-milvus width=12.3cm}

![Sơ đồ thực thể liên kết của đồ thị Neo4j](hinh/out/c3_erd_neo4j.svg){#fig:c3-erd-neo4j width=10.3cm}

### 3.11.4. Biểu đồ hoạt động {#sec:c3-hd-nap-du-lieu}

@fig:c3-nap-du-lieu gồm ba giai đoạn: dựng tệp kho, nạp kho vào Milvus và Neo4j, rồi dịch vụ AI đọc lại collection để dựng kho đoạn cho BM25.

![Biểu đồ hoạt động dựng và nạp kho dữ liệu pháp luật](hinh/out/c3_nap_du_lieu.svg){#fig:c3-nap-du-lieu width=12.6cm}
