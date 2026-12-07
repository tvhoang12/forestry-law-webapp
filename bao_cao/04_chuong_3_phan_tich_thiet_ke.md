# CHƯƠNG 3. PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG {#sec:c3}

Chương này trình bày tác nhân và yêu cầu của hệ thống, kiến trúc tổng thể, rồi thiết kế theo từng nhóm ca sử dụng. Mỗi nhóm ca sử dụng là một mục (từ [mục 3.4](#sec:c3-truy-hoi) đến [mục 3.12](#sec:c3-kho)), và mục con của nó lần lượt là biểu đồ ca sử dụng kèm đặc tả, biểu đồ tuần tự, sơ đồ thực thể liên kết và biểu đồ hoạt động. Nội dung mô tả phiên bản mã nguồn được đóng băng bằng thẻ `v1.1.0`. Các yêu cầu được nhóm lập trước khi xây dựng hệ thống, và được đối chiếu lại với mã của phiên bản này ở cuối chương.

## 3.1. Tác nhân và yêu cầu chức năng {#sec:c3-tac-nhan}

**Tác nhân.** Hệ thống có bốn tác nhân là người hoặc hệ thống gọi tới nó, và bốn hệ thống bên ngoài mà nó gọi tới hoặc nhận thông báo từ đó. @tbl:c3-tac-nhan liệt kê các tác nhân và cách mỗi tác nhân được xác thực.

| Tác nhân | Mô tả | Xác thực |
|---|---|---|
| Khách | Người truy cập chưa đăng nhập | Không |
| Người dùng | Tài khoản đã đăng nhập, có một gói dịch vụ | JWT trong cookie `fl_jwt` hoặc tiêu đề `Authorization` |
| Quản trị viên | Một tài khoản duy nhất, có mã bằng biến môi trường `ADMIN_USER_ID` và vai trò quản trị | JWT, kèm kiểm tra mã và vai trò trong bảng `Users` |
| Nhà phát triển | Hệ thống bên ngoài gọi chatbot bằng khóa API. Mỗi khóa thuộc một nhà phát triển, và mỗi nhà phát triển gắn với một tài khoản người dùng | Khóa API có tiền tố `flapikey-` |
| SePay (bên ngoài) | Cổng thanh toán, gửi kết quả thanh toán về hệ thống | Khóa bí mật dùng chung trong tiêu đề `X-Secret-Key` |
| Google, GitHub (bên ngoài) | Nhà cung cấp đăng nhập OAuth 2.0 | Theo OAuth 2.0 |
| Máy chủ mô hình ngôn ngữ (bên ngoài) | Máy chủ riêng của nhóm chạy Qwen, được dịch vụ AI gọi | Khóa API của máy chủ, nếu được cấu hình |
| Máy chủ thư (bên ngoài) | Gửi mã xác minh qua email | Tài khoản SMTP |

: Tác nhân và hệ thống bên ngoài {#tbl:c3-tac-nhan}

Người dùng kế thừa mọi ca sử dụng của khách. Quản trị viên kế thừa các ca sử dụng của người dùng và không bị trừ token khi hỏi đáp. Yêu cầu gửi bằng khóa API mang quyền của tài khoản sở hữu khóa, dùng hạn mức token của tài khoản đó, và không bao giờ mang quyền quản trị. Hệ thống không có giao diện để đăng ký nhà phát triển: bản ghi nhà phát triển được thêm trực tiếp vào cơ sở dữ liệu, sau đó quản trị viên cấp khóa API cho nhà phát triển đó.

**Ca sử dụng.** @fig:c3-uc-nguoi-dung là bức tranh chung các ca sử dụng của khách, người dùng và nhà phát triển. Từng ca được phân tích riêng ở các mục từ 3.4 đến 3.12; ca của quản trị viên ở [mục 3.11](#sec:c3-quan-tri). Nhà phát triển chỉ dùng được các endpoint của chatbot (hỏi đáp và phiên hội thoại), và ca mua gói trả phí là ca duy nhất có SePay tham gia.

![Biểu đồ ca sử dụng của khách, người dùng và nhà phát triển](hinh/out/c3_ca_su_dung_nguoi_dung.svg){#fig:c3-uc-nguoi-dung width=16cm}

**Yêu cầu chức năng.** @tbl:c3-yeu-cau liệt kê yêu cầu chức năng theo nhóm. Mã yêu cầu giữ nguyên trong các chương sau để gắn với ca kiểm thử ở Chương 5.

| Mã | Yêu cầu | Tác nhân |
|---|---|---|
| R1.1 | Kho dữ liệu chứa Luật Lâm nghiệp số 16/2017/QH14 bản hợp nhất, chia theo Điều và Khoản | — |
| R1.2 | Kho dữ liệu chứa toàn văn 28 văn bản khác (3 luật, 14 nghị định, 11 thông tư), chia theo Điều và Khoản | — |
| R1.3 | Điều đã được sửa đổi có ghi chú lịch sử sửa đổi đúng với văn bản sửa đổi | — |
| R2.1 | Trả về các đoạn văn bản liên quan nhất với câu hỏi | Người dùng, nhà phát triển |
| R2.2 | Câu hỏi nêu đích danh "Điều N" trả về đoạn thuộc đúng Điều N của đúng văn bản | Người dùng, nhà phát triển |
| R2.3 | Có thể so sánh các cấu hình truy hồi: chỉ từ khóa, chỉ vector, lai | Nhóm phát triển |
| R3.1 | Câu trả lời trích dẫn Điều, Khoản có trong ngữ cảnh truy hồi, không thêm thông tin ngoài ngữ cảnh | Người dùng, nhà phát triển |
| R3.2 | Câu hỏi ngoài phạm vi kho nhận câu trả lời "không tìm thấy" | Người dùng, nhà phát triển |
| R3.3 | Ghi lại câu hỏi đã viết lại, các Điều được trích dẫn và đường xử lý của từng câu trả lời | — |
| R4.1 | Câu hỏi phụ thuộc lượt trước được viết lại thành câu hỏi độc lập (gói trả phí) | Người dùng |
| R4.2 | Bản nháp câu trả lời được kiểm duyệt và sinh lại tối đa một lần (gói trả phí) | Người dùng |
| R5.1 | Đăng ký có xác minh mã qua email, quên và đặt lại mật khẩu, đăng nhập bằng mật khẩu hoặc Google, GitHub, đăng xuất | Khách, người dùng |
| R5.2 | Tra cứu văn bản pháp luật và tin tức | Khách, người dùng |
| R5.4 | Tạo, xem, đổi tên, xóa phiên hội thoại | Người dùng |
| R5.5 | Quản trị tài khoản, tin tức, văn bản, khóa API; duyệt đề xuất nội dung | Quản trị viên |
| R5.6 | Khóa API: tiền tố `flapikey-`, chỉ lưu bản băm, thu hồi được, ghi nhật ký sử dụng, chỉ dùng cho chatbot | Quản trị viên, nhà phát triển |
| R5.7 | Hồ sơ cá nhân: đổi email có xác minh, đổi mật khẩu, ảnh đại diện; lưu tin tức, văn bản và lịch sử xem | Người dùng |
| R5.8 | Người dùng gói `pro`, `max` đề xuất tin tức, văn bản; nội dung chỉ hiển thị sau khi được duyệt | Người dùng, quản trị viên |
| R6.1 | Hạn mức token mỗi ngày theo gói, đặt lại lúc 00:00 UTC; hết hạn mức thì chặn câu hỏi | Người dùng, nhà phát triển |
| R6.2 | Gói trả phí chỉ kích hoạt khi SePay xác nhận thanh toán đúng số tiền; thông báo trùng không cấp token hai lần | Người dùng, SePay |

: Yêu cầu chức năng {#tbl:c3-yeu-cau}

Đặt lịch tư vấn (R5.3) nằm ngoài phạm vi: nhóm quyết định tắt tính năng này (D-23). Mã của tính năng còn trong kho nhưng không được nạp vào máy chủ backend, và giao diện không có đường dẫn tới nó.

@tbl:c3-uc-muc cho biết mỗi nhóm yêu cầu được thiết kế ở mục nào.

| Mục | Nhóm ca sử dụng | Yêu cầu |
|---|---|---|
| 3.4 | Hỏi đáp với chatbot và quản lý phiên hội thoại | R2.1 đến R4.2, R5.4, R6.1, R6.3 |
| 3.5 | Đăng ký, quên và đặt lại mật khẩu | R5.1, R7.5 |
| 3.6 | Đăng nhập, đăng xuất và thu hồi phiên | R5.1, R7.4, R7.5 |
| 3.7 | Hồ sơ cá nhân, tin tức và văn bản đã lưu | R5.2, R5.7 |
| 3.8 | Đề xuất và duyệt nội dung | R5.8 |
| 3.9 | Gói dịch vụ, hạn mức token và thanh toán | R6.1 đến R6.3 |
| 3.10 | Khóa API cho nhà phát triển | R5.6 |
| 3.11 | Quản trị tài khoản, tin tức, văn bản | R5.5 |
| 3.12 | Dựng và nạp kho dữ liệu pháp luật | R1.1 đến R1.3 |

: Nhóm ca sử dụng và yêu cầu {#tbl:c3-uc-muc}

## 3.2. Yêu cầu phi chức năng {#sec:c3-phi-chuc-nang}

Yêu cầu phi chức năng của hệ thống thuộc ba nhóm: tính đúng đắn của câu trả lời và của việc trừ token, bảo mật, và triển khai. @tbl:c3-phi-chuc-nang liệt kê các yêu cầu này cùng cách thiết kế đáp ứng chúng; cách kiểm thử từng yêu cầu được trình bày ở Chương 5.

| Mã | Yêu cầu | Cách thiết kế đáp ứng |
|---|---|---|
| R3.4 | Không có đường trả lời dự phòng: mọi câu trả lời về pháp luật đi qua bước truy hồi; khi mô hình ngôn ngữ, Milvus hoặc Neo4j lỗi thì yêu cầu thất bại | Lỗi mô hình trả HTTP 502, lỗi truy hồi trả 503, quá thời gian chờ trả 504 ([mục 3.4.2](#sec:c3-luot-hoi-dap)) |
| R6.3 | Không trừ token cho câu trả lời lỗi hoặc chưa được lưu; không mất cập nhật số dư khi nhiều yêu cầu đồng thời | Lưu câu trả lời và trừ token trong cùng một transaction, khóa dòng số dư khi trừ ([mục 3.9](#sec:c3-goi)) |
| R7.1 | Người dùng không xem, sửa hay xóa được dữ liệu của người khác | Mọi truy vấn phiên hội thoại và đơn hàng kiểm tra chủ sở hữu; chỉ quản trị viên được bỏ qua |
| R7.2 | Chống SQL injection | Mọi câu SQL dùng tham số; lớp truy cập cơ sở dữ liệu từ chối tham số kiểu object hoặc mảng |
| R7.3 | Không có bí mật trong mã nguồn | Khóa, mật khẩu và địa chỉ dịch vụ đọc từ biến môi trường; thiếu biến bắt buộc thì báo lỗi nêu tên biến |
| R7.4 | Đăng xuất làm JWT mất hiệu lực ngay ở mọi guard | Danh sách thu hồi theo `jti` trong MySQL; không đọc được danh sách thì từ chối ([mục 3.6](#sec:c3-xac-thuc)) |
| R7.5 | Hạn chế dò mật khẩu và mã xác minh | Giới hạn số lần đăng nhập sai và số lần nhập sai mã xác minh ([mục 3.5.4](#sec:c3-otp), [mục 3.6.4](#sec:c3-thu-hoi)) |
| R8.1 | Toàn bộ hệ thống chạy được bằng Docker Compose | Chín dịch vụ trong một tệp Compose ([mục 3.3](#sec:c3-kien-truc)) |
| R8.2 | Thời gian phản hồi của chatbot được đo và báo cáo | Không đặt ngưỡng; số đo ở [mục 5.7](#sec:c5-trien-khai) |
| R8.3 | Bộ nhớ dùng được đo trên máy chủ triển khai | Mỗi dịch vụ có giới hạn bộ nhớ riêng |

: Yêu cầu phi chức năng {#tbl:c3-phi-chuc-nang}

Hai yêu cầu R8.2 và R8.3 không đặt ngưỡng số, vì nhóm không có cơ sở để chọn ngưỡng: đồ án chỉ báo số đo. Tệp Compose đặt tổng giới hạn bộ nhớ của chín dịch vụ là 10.912 MB, trong đó riêng dịch vụ AI được 8.192 MB ([mục 2.9](#sec:c2-docker)).

## 3.3. Kiến trúc tổng thể {#sec:c3-kien-truc}

Hệ thống gồm ba dịch vụ ứng dụng và bốn kho dữ liệu, được mô tả trong một tệp Docker Compose ([mục 2.9](#sec:c2-docker)). Ngoài ra có các hệ thống bên ngoài: máy chủ chạy mô hình Qwen, SePay, Google và GitHub, máy chủ thư. @fig:c3-kien-truc trình bày các thành phần và đường gọi giữa chúng.

![Sơ đồ kiến trúc tổng thể của hệ thống](hinh/out/c3_kien_truc.svg){#fig:c3-kien-truc width=16cm}

@tbl:c3-thanh-phan nêu vai trò của từng thành phần và cổng mà nó nghe trên máy chủ.

| Thành phần | Vai trò | Cổng trên máy chủ |
|---|---|---|
| Ứng dụng web (Nginx) | Phục vụ ứng dụng React; chuyển tiếp `/api`, `/uploads` và `/hooks` tới máy chủ backend | 8080 công khai; 8081 chỉ trên 127.0.0.1 |
| Máy chủ backend (NestJS) | Xác thực, phân quyền, quản lý nội dung, gói dịch vụ, thanh toán, lưu hội thoại; gọi dịch vụ AI khi hỏi đáp | 3001, chỉ trên 127.0.0.1 |
| Dịch vụ AI (FastAPI) | Truy hồi lai, điều phối đa tác tử và gọi mô hình ngôn ngữ | 8001, chỉ trên 127.0.0.1 |
| MySQL | Cơ sở dữ liệu chính của máy chủ backend | 3306, chỉ trên 127.0.0.1 |
| Redis | Máy chủ backend kết nối và kiểm tra trạng thái ([mục 2.6](#sec:c2-web)) | 6379, chỉ trên 127.0.0.1 |
| Milvus, cùng etcd và MinIO | Lưu vector của các cửa sổ văn bản pháp luật | 19530 và 9091, chỉ trên 127.0.0.1; etcd và MinIO không mở cổng |
| Neo4j | Lưu đồ thị văn bản, Điều và ghi chú sửa đổi | 7474 và 7687, chỉ trên 127.0.0.1 |

: Thành phần của hệ thống và cổng trên máy chủ {#tbl:c3-thanh-phan}

**Phân chia truy cập dữ liệu.** Trình duyệt chỉ nói chuyện với Nginx. Máy chủ backend là thành phần duy nhất truy cập MySQL và Redis, và không tự truy hồi điều luật: khi người dùng hỏi, nó gửi câu hỏi cùng lịch sử hội thoại tới `POST /api/v1/rag/chat` của dịch vụ AI. Dịch vụ AI là thành phần duy nhất đọc Milvus và Neo4j và gọi máy chủ Qwen; nó không truy cập MySQL, nên không biết người hỏi là ai hay còn bao nhiêu token. Vì vậy máy chủ backend kiểm tra hạn mức trước khi gọi và trừ token sau khi nhận câu trả lời ([mục 3.9](#sec:c3-goi)). Máy chủ backend cũng mở kết nối tới Milvus và Neo4j, nhưng chỉ để trả lời yêu cầu kiểm tra trạng thái `GET /api/chatbot/health`.

**Trang công khai và trang quản trị.** Container ứng dụng web chạy hai máy chủ Nginx dùng chung phần cấu hình chuyển tiếp. Máy chủ công khai ánh xạ ra cổng 8080 của máy chủ và trả 404 cho trang quản trị `/admin`, trang tài liệu API `/api-docs` và các API chỉ dành cho quản trị viên. Máy chủ quản trị nghe cổng 8081, chỉ ánh xạ ra 127.0.0.1:8081; quản trị viên vào trang này qua đường hầm SSH. Danh sách API quản trị bị chặn được khai báo tay trong `frontend/nginx.conf`, và lớp chặn này không thay cho guard của máy chủ backend ([mục 3.11.4](#sec:c3-guard-quan-tri)).

Trừ cổng 8080, mọi cổng khác trong @tbl:c3-thanh-phan chỉ nghe trên 127.0.0.1 nên không truy cập được từ Internet; các dịch vụ gọi nhau theo tên trong mạng nội bộ của Docker Compose. Hệ thống được truy cập tại https://forestrylaw.app/, đặt sau Cloudflare.

**Thời gian chờ.** Một câu hỏi có thể đi qua nhiều lần gọi mô hình ngôn ngữ ([mục 3.4.4](#sec:c3-do-thi-tac-tu)), nên thời gian chờ được đặt theo từng chặng: Nginx chờ máy chủ backend 30 giây cho các đường dẫn `/api` và 310 giây riêng cho `POST /api/chatbot/message`; máy chủ backend chờ dịch vụ AI tối đa 300 giây (`AI_SERVICE_TIMEOUT`) rồi trả 504; dịch vụ AI chờ máy chủ Qwen tối đa 120 giây cho mỗi lần gọi (`TUNNEL_TIMEOUT`).
Nginx giữ kết nối hỏi đáp lâu hơn máy chủ backend 10 giây, để lỗi 504 do máy chủ backend trả về tới được trình duyệt thay vì bị Nginx cắt trước. Dịch vụ `rag-ingest` dùng cùng image với dịch vụ AI nhưng thuộc profile `ingest`, nên không chạy cùng `docker compose up`; nhóm chạy nó bằng tay khi cần nạp lại kho dữ liệu ([mục 3.12](#sec:c3-kho)).

**Các quyết định kiến trúc.** D-03: dùng MySQL 8.0 làm cơ sở dữ liệu quan hệ chính, vì thuận tiện khi dựng và triển khai trên Linux. D-04: tách phần RAG thành dịch vụ Python FastAPI riêng, sau một giai đoạn viết bằng Node.js trong máy chủ backend, để tương thích với các tác tử chạy trong dịch vụ AI. Ở môi trường phát triển, dịch vụ AI và mô hình ngôn ngữ chạy trên máy ảo có GPU tách khỏi máy ảo chạy máy chủ backend và ứng dụng web để giảm chi phí; ở môi trường triển khai, toàn bộ hệ thống chạy trên một máy chủ. D-05: truy hồi trên Milvus và lấy ghi chú sửa đổi từ Neo4j, vì dữ liệu pháp luật có cấu trúc đồ thị ([mục 2.3](#sec:c2-neo4j)).

### 3.3.1. Cơ sở dữ liệu MySQL {#sec:c3-du-lieu-mysql}

Dữ liệu của hệ thống nằm trong ba kho. MySQL giữ dữ liệu nghiệp vụ: tài khoản, nội dung, hội thoại, gói dịch vụ, đơn thanh toán và khóa API. Milvus giữ kho văn bản pháp luật đã chia đoạn, kèm vector của từng cửa sổ. Neo4j giữ đồ thị văn bản, Điều và ghi chú sửa đổi, đã trình bày ở [mục 2.3](#sec:c2-neo4j). Redis không giữ dữ liệu nghiệp vụ nào ([mục 2.6](#sec:c2-web)). Sơ đồ thực thể liên kết của từng nhóm bảng nằm ở mục con thứ ba của mỗi nhóm ca sử dụng; Milvus và Neo4j ở [mục 3.12.3](#sec:c3-du-lieu-milvus).

**Cách tạo lược đồ.** Khi volume dữ liệu của MySQL còn trống, container MySQL chạy `database/init.sql` rồi sáu tệp trong `database/migrations/`; ngoài ra, khi máy chủ backend khởi động, một số module tự tạo bảng hoặc cột còn thiếu. Hai đường khai báo tổng cộng 27 bảng, trong đó các module đang nạp dùng 17 bảng: tài khoản và phiên (`Users`, `RevokedSessions`); nội dung (`News`, `LegalDocuments`); dữ liệu cá nhân (`UserSavedNews`, `UserNewsHistory`, `UserSavedDocuments`, `UserDocumentHistory`); hội thoại (`ChatSessions`, `ChatMessages`); gói và thanh toán (`SubscriptionPlans`, `UserSubscriptions`, `SubscriptionOrders`, `TokenUsageLogs`); khóa API (`Developers`, `ApiKeys`, `ApiKeyLogs`). Trong các sơ đồ thực thể liên kết sau đây, đường liền chỉ liên kết có ràng buộc khóa ngoại; đường nét đứt chỉ liên kết qua giá trị của cột, không có ràng buộc trong cơ sở dữ liệu.

**Ràng buộc khóa ngoại.** Ràng buộc khóa ngoại chỉ có ở bảy bảng: bốn bảng dữ liệu cá nhân, `SubscriptionOrders`, `TokenUsageLogs` và `Developers`; tất cả đều xóa theo khi dòng được tham chiếu bị xóa ([mục 3.11.3](#sec:c3-erd-quan-tri)).

**Các bảng không được dùng.** Mười bảng còn lại không được module nào đang nạp đọc hay ghi: `Appointments` của tính năng đặt lịch (ngoài phạm vi), `UserDailyUsage`, và tám bảng mô tả cấu trúc văn bản pháp luật trong MySQL. Văn bản mà chatbot dùng được lấy từ Milvus và Neo4j.

### 3.3.2. Giao diện lập trình {#sec:c3-api}

Máy chủ backend cung cấp 84 endpoint theo kiểu REST, trả dữ liệu JSON: 23 endpoint công khai, 4 không bắt buộc đăng nhập, 38 cần đăng nhập và 19 chỉ dành cho quản trị viên, thuộc mười module (kiểm tra trạng thái, xác thực, tài khoản, thông tin cá nhân, tin tức, văn bản, chatbot, khóa API, gói dịch vụ, thanh toán). Trừ hai endpoint kiểm tra trạng thái và endpoint nhận thông báo của SePay dưới `/hooks`, mọi endpoint có tiền tố `/api`. Danh sách đầy đủ ở [Phụ lục A](#sec:pl-api), và các endpoint của từng ca sử dụng được nêu ở mục 3.4 đến 3.12. Dữ liệu vào của các endpoint có lớp DTO được kiểm tra, trường không khai báo bị từ chối với mã 400. Máy chủ backend chỉ chấp nhận yêu cầu khác nguồn từ các địa chỉ trong `CORS_ORIGINS`. Trang Swagger `/api-docs` chỉ bật ngoài production hoặc khi đặt `SWAGGER_ENABLED=true`, và chỉ vào được qua cổng quản trị.

Dịch vụ AI có năm endpoint, không có xác thực riêng, chỉ nghe trên 127.0.0.1 và trong mạng nội bộ của Docker Compose. Máy chủ backend chỉ gọi `GET /health` và `POST /api/v1/rag/chat`; ba endpoint còn lại (`/api/v1/embeddings`, `/api/v1/rag/search`, `/api/v1/rag/ask`) trả vector nhúng, kết quả truy hồi lai, và câu trả lời bằng một lần sinh không qua đồ thị tác tử. Thân yêu cầu của `POST /api/v1/rag/chat` gồm `message` (1 đến 4.000 ký tự), `session_id`, `user_tier` (`free` hoặc `paid`) và `history` (tối đa 12 tin nhắn). Phản hồi thành công gồm câu trả lời, ngữ cảnh, danh sách trích dẫn, câu hỏi đã viết lại, tên mô hình và số token. Mã lỗi theo @tbl:c3-loi-hoi-dap.

## 3.4. Hỏi đáp với chatbot và quản lý phiên hội thoại {#sec:c3-truy-hoi}

Mục này trình bày đường đi của một câu hỏi: từ máy chủ backend sang dịch vụ AI, qua đồ thị tác tử, tới khi câu trả lời được lưu và trừ token, cùng các thao tác quản lý phiên hội thoại. Cách tính điểm truy hồi và các tham số đã được trình bày ở [mục 2.2](#sec:c2-vector), chế độ suy nghĩ của mô hình ở [mục 2.4](#sec:c2-llm).

### 3.4.1. Biểu đồ ca sử dụng {#sec:c3-uc-hoi-dap}

@fig:c3-uc-hoi-dap trình bày hai ca của người dùng và nhà phát triển. Các endpoint phiên hội thoại dùng chung guard với hỏi đáp (`ChatbotAuthGuard`), nên khóa API cũng quản lý được phiên của tài khoản chủ khóa.

![Biểu đồ ca sử dụng hỏi đáp và quản lý phiên hội thoại](hinh/out/c3_uc_hoi_dap.svg){#fig:c3-uc-hoi-dap width=16cm}

@tbl:c3-uc-chatbot đặc tả ca hỏi đáp.

| Mục | Nội dung |
|---|---|
| Tác nhân | Người dùng; nhà phát triển (qua khóa API) |
| Yêu cầu | R2.1 đến R4.2, R6.1, R6.3 |
| Tiền điều kiện | Đã đăng nhập hoặc gửi khóa API hợp lệ; số dư token của tài khoản không nhỏ hơn mức tối thiểu cho một câu hỏi (50 token) |
| Luồng chính | (1) Tác nhân gửi câu hỏi, kèm mã phiên hội thoại nếu hỏi tiếp. (2) Máy chủ backend kiểm tra số dư token. (3) Máy chủ backend lưu câu hỏi, tạo phiên nếu chưa có, và đọc 10 tin nhắn gần nhất của phiên làm lịch sử. (4) Máy chủ backend gửi câu hỏi, lịch sử và loại gói (`free` hoặc trả phí) cho dịch vụ AI. (5) Dịch vụ AI truy hồi các đoạn văn bản liên quan và sinh câu trả lời ([mục 3.4.4](#sec:c3-do-thi-tac-tu)). (6) Máy chủ backend lưu câu trả lời và trừ token trong cùng một transaction. (7) Tác nhân nhận câu trả lời, danh sách Điều được trích dẫn và số dư còn lại |
| Luồng thay thế | Không đoạn nào đạt ngưỡng bằng chứng: câu trả lời là thông báo không tìm thấy điều khoản liên quan. Câu hỏi là lời chào: tác tử trò chuyện trả lời, không truy hồi. Số dư sau khi trừ nhỏ hơn 50 token: câu trả lời kèm thông báo hết token trong ngày |
| Ngoại lệ | Số dư không đủ: HTTP 429, không gọi dịch vụ AI. Phiên thuộc người khác: 403. Không lưu được câu hỏi: 503, không gọi dịch vụ AI. Dịch vụ AI lỗi hoặc quá thời gian: 502, 503 hoặc 504, không trừ token. Không lưu được câu trả lời hoặc không trừ được token: cả hai cùng bị hủy, trả 500 |
| Hậu điều kiện | Câu hỏi và câu trả lời nằm trong phiên; số dư giảm theo số token mô hình đã dùng, không xuống dưới 0 |

: Đặc tả ca sử dụng "Hỏi đáp với chatbot" {#tbl:c3-uc-chatbot}

**Quản lý phiên hội thoại (R5.4).** Có năm thao tác: xem danh sách phiên (`GET /api/chatbot/sessions`, khách chưa đăng nhập nhận danh sách rỗng), tạo phiên với tên mặc định "Cuộc trò chuyện mới", mở một phiên cùng toàn bộ tin nhắn, đổi tên và xóa. Mã phiên là chuỗi UUID do máy chủ backend sinh. Mọi thao tác trên một phiên kiểm tra chủ phiên, người khác nhận 403 và chỉ quản trị viên được bỏ qua kiểm tra này. Xóa phiên xóa các tin nhắn rồi xóa phiên trong cùng một transaction.

### 3.4.2. Biểu đồ tuần tự {#sec:c3-luot-hoi-dap}

@fig:c3-tuan-tu-hoi-dap trình bày một lượt hỏi đáp thành công, với trình duyệt là bên gửi; yêu cầu bằng khóa API đi theo cùng luồng.

![Biểu đồ tuần tự một lượt hỏi đáp với chatbot](hinh/out/c3_tuan_tu_hoi_dap.svg){#fig:c3-tuan-tu-hoi-dap width=16cm}

Máy chủ backend làm bốn việc theo thứ tự:

1. Kiểm tra số dư token của người hỏi ([mục 3.9](#sec:c3-goi)). Thiếu thì trả 429 và dừng.
2. Lưu câu hỏi vào phiên, rồi đọc 10 tin nhắn gần nhất trước câu hỏi làm lịch sử hội thoại.
3. Gọi `POST /api/v1/rag/chat` của dịch vụ AI, gửi câu hỏi, mã phiên, lịch sử và hạng gói. Hạng gói là `paid` khi người hỏi là quản trị viên hoặc mã gói chứa một trong các chuỗi `plus`, `pro`, `max`, `enterprise`, `unlimited`, `paid`; ngược lại là `free`. Với bốn gói đang có, mọi gói trừ `free` đều thuộc hạng `paid`.
4. Kiểm tra phản hồi của dịch vụ AI, rồi lưu câu trả lời và trừ token trong cùng một transaction.

Phản hồi của dịch vụ AI gồm câu trả lời, ngữ cảnh đã dùng, danh sách trích dẫn, câu hỏi đã viết lại, tên mô hình và số token. Máy chủ backend chỉ chấp nhận phản hồi có câu trả lời khác rỗng, có tên mô hình và có tổng số token lớn hơn 0, vì token được trừ theo đúng số máy chủ mô hình báo về, không ước lượng.

[**Xử lý lỗi.**]{#sec:c3-loi-hoi-dap} Hệ thống không có đường trả lời dự phòng: khi một bước lỗi, lượt hỏi đáp thất bại và người dùng nhận mã lỗi, không nhận câu trả lời sinh ra mà không có ngữ cảnh. @tbl:c3-loi-hoi-dap liệt kê các trường hợp.

| Tình huống | Dịch vụ AI trả | Máy chủ backend trả |
|---|---|---|
| Máy chủ Qwen lỗi, quá thời gian hoặc không trả nội dung | 502 | 502 |
| Không truy vấn được Milvus hoặc Neo4j, hoặc collection không dùng được | 503 | 502 |
| Lỗi khác trong dịch vụ AI | 500 | 502 |
| Phản hồi thiếu câu trả lời, tên mô hình hoặc số token | 200 | 502 |
| Không kết nối được dịch vụ AI | | 503 |
| Dịch vụ AI không trả lời trong 300 giây | | 504 |

: Các trường hợp lỗi của một lượt hỏi đáp {#tbl:c3-loi-hoi-dap}

Trong mọi trường hợp ở @tbl:c3-loi-hoi-dap, người dùng không bị trừ token. Câu hỏi đã được lưu ở bước 2 vẫn nằm trong phiên, không có câu trả lời đi kèm.

[MISSING: sửa mã để gói `free` trả câu "không tìm thấy" thay vì 502 khi không đoạn nào đạt ngưỡng bằng chứng (hiện, đồ thị không gọi mô hình nên tổng số token bằng 0 và máy chủ backend trả 502), rồi cập nhật mục này]

### 3.4.3. Sơ đồ thực thể liên kết {#sec:c3-du-lieu-chat}

@fig:c3-erd-hoi-dap trình bày các bảng mà một lượt hỏi đáp đọc và ghi.

![Sơ đồ thực thể liên kết của ca hỏi đáp](hinh/out/c3_erd_hoi_dap.svg){#fig:c3-erd-hoi-dap width=10.9cm}

Mã của `ChatSessions` là chuỗi UUID do máy chủ backend sinh; mỗi dòng `ChatMessages` lưu thêm các đoạn được trích dẫn, cách truy hồi và câu hỏi đã viết lại do dịch vụ AI trả về. Mỗi người dùng có nhiều nhất một dòng `UserSubscriptions`, giữ số dư token. `TokenUsageLogs` ghi số token của từng câu trả lời và số dư trước, sau khi trừ. Văn bản pháp luật mà câu trả lời dựa vào không nằm trong MySQL mà trong Milvus và Neo4j ([mục 3.12.3](#sec:c3-du-lieu-milvus)).

### 3.4.4. Biểu đồ hoạt động {#sec:c3-do-thi-tac-tu}

Trong dịch vụ AI, câu hỏi đi qua đồ thị LangGraph bảy nút ở @fig:c3-do-thi-tac-tu.

![Biểu đồ hoạt động của đồ thị tác tử trong dịch vụ AI](hinh/out/c3_do_thi_tac_tu.svg){#fig:c3-do-thi-tac-tu width=16cm}

Các nút làm việc như sau:

- **Tác tử định tuyến** quyết định câu hỏi đi nhánh pháp lý hay nhánh trò chuyện. Câu chứa một trong sáu cụm chào hỏi cố định đi nhánh trò chuyện mà không gọi mô hình. Với các câu khác, gói `free` luôn đi nhánh pháp lý, còn gói trả phí gọi mô hình để phân loại.
- **Tác tử viết lại câu hỏi** chỉ gọi mô hình ở gói trả phí và khi có lịch sử. Nó đọc 6 tin nhắn gần nhất và viết câu hỏi mới thành một câu tự đủ nghĩa. Dòng `[Chế độ yêu cầu: ...]` mà giao diện gắn vào câu hỏi bị bỏ trước khi tìm kiếm.
- **Bước truy hồi lai** không gọi mô hình. Nó lấy 40 cửa sổ gần nhất từ Milvus và 40 đoạn có điểm BM25 cao nhất, hợp nhất bằng RRF, xếp Điều được nêu đích danh lên trước, lọc theo ngưỡng bằng chứng và giữ 5 đoạn (gói `free`) hoặc 8 đoạn (gói trả phí). Sau đó nó lấy ghi chú sửa đổi từ Neo4j của các Điều đã giữ và ghép thành ngữ cảnh.
- **Bước phân tích ngữ cảnh** không gọi mô hình; nó bật chế độ suy nghĩ khi câu hỏi khớp một trong các mẫu ở [mục 2.4](#sec:c2-llm).
- **Tác tử tổng hợp** gọi mô hình với ngữ cảnh, câu hỏi, câu hỏi đã viết lại và 4 tin nhắn gần nhất. Lời nhắc yêu cầu trích dẫn số Điều, Khoản và tên văn bản, đối chiếu quy định gốc với quy định sau sửa đổi, và chỉ dùng dữ liệu trong ngữ cảnh. Nếu ngữ cảnh rỗng, tác tử trả câu cố định "Hệ thống không tìm thấy điều khoản luật liên quan trong cơ sở dữ liệu để trả lời câu hỏi này." mà không gọi mô hình.
- **Tác tử kiểm duyệt** chỉ gọi mô hình ở gói trả phí. Nó đối chiếu bản nháp với ngữ cảnh và trả về kết luận đạt hay không kèm góp ý; bản nháp không đạt thì quay lại tác tử tổng hợp, và vòng thứ hai là vòng cuối.
- **Tác tử trò chuyện** gọi mô hình để trả lời lời chào và giới thiệu chức năng, không truy hồi.

Mỗi tin nhắn lịch sử đưa cho tác tử được cắt còn tối đa 1.200 ký tự. Đồ thị không dùng bộ lưu trạng thái.

@tbl:c3-free-tra-phi so sánh hai hạng gói với một câu hỏi đi nhánh pháp lý.

| Bước | Gói `free` | Gói trả phí |
|---|---|---|
| Định tuyến | Không gọi mô hình | 1 lần gọi |
| Viết lại câu hỏi | Không | 1 lần gọi khi có lịch sử |
| Số đoạn trong ngữ cảnh | Tối đa 5 | Tối đa 8 |
| Tổng hợp | 1 lần gọi, hoặc 0 khi ngữ cảnh rỗng | 1 hoặc 2 lần gọi, hoặc 0 khi ngữ cảnh rỗng |
| Kiểm duyệt | Không | 1 lần gọi khi ngữ cảnh khác rỗng |
| Số lần gọi mô hình nhiều nhất | 1 | 5 |

: Các bước của nhánh câu hỏi pháp lý theo hạng gói {#tbl:c3-free-tra-phi}

Lời gọi tổng hợp được sinh tối đa 2.048 token, các lời gọi còn lại tối đa 512 token. Với gói trả phí, năm lần gọi mô hình, mỗi lần chờ tối đa 120 giây, có thể vượt thời gian chờ 300 giây của máy chủ backend ([mục 3.3](#sec:c3-kien-truc)); khi đó máy chủ backend trả 504.

Hai quyết định khác của đồ thị tác tử đã được nhóm xác nhận: tác tử tổng hợp chỉ nhận 4 tin nhắn gần nhất, dùng để hiểu câu hỏi chứ không làm căn cứ pháp lý (D-20), và dòng `[Chế độ yêu cầu: ...]` do giao diện gắn vào bị bỏ trước khi tìm kiếm (D-21), vì dòng này giống nhau ở mọi câu hỏi và làm lệch vector câu hỏi. Lý do giữ kiến trúc đa tác tử và chọn LangGraph nêu ở [mục 2.5](#sec:c2-langgraph).

## 3.5. Đăng ký, quên và đặt lại mật khẩu {#sec:c3-dang-ky}

Tài khoản công khai chỉ được tạo qua mã xác minh gửi tới email. Ngoài đường này chỉ có đăng nhập OAuth, nơi nhà cung cấp đã xác minh email ([mục 3.6](#sec:c3-xac-thuc)), và việc quản trị viên tạo tài khoản ([mục 3.11](#sec:c3-quan-tri)).

### 3.5.1. Biểu đồ ca sử dụng {#sec:c3-uc-dang-ky}

@fig:c3-uc-dang-ky trình bày các ca của khách. Cả đăng ký và quên mật khẩu đều bao gồm bước xác minh mã qua email.

![Biểu đồ ca sử dụng đăng ký và quên mật khẩu](hinh/out/c3_uc_dang_ky.svg){#fig:c3-uc-dang-ky width=16cm}

**Đăng ký (R5.1).** Khách gửi tên đăng nhập, họ, tên, số điện thoại, email, mật khẩu và nhập lại mật khẩu. Máy chủ backend từ chối khi thiếu trường, hai mật khẩu không khớp, mật khẩu ngắn hơn 8 ký tự hoặc thiếu chữ hoa, chữ thường, chữ số hay ký tự đặc biệt, số điện thoại không phải 10 chữ số bắt đầu bằng 0 hoặc 12 ký tự bắt đầu bằng +84, hoặc tên đăng nhập hay email đã có. Nếu hợp lệ, máy chủ gửi mã 6 chữ số tới email; khi khách nhập đúng mã, tài khoản được tạo với vai trò `customer` và ảnh đại diện sinh tự động từ họ tên.

**Quên và đặt lại mật khẩu (R5.1).** Khách nhập email, nhập mã nhận được, rồi nhập mật khẩu mới theo cùng quy tắc độ mạnh. Câu trả lời của bước đầu giống nhau dù email có tài khoản hay không, để không ai dò được email nào đã đăng ký. Sau khi nhập đúng mã, khách có 15 phút để đặt mật khẩu mới, và mã chỉ dùng được một lần. Khách có thể yêu cầu gửi lại mã trong khi lượt đang chờ.

### 3.5.2. Biểu đồ tuần tự {#sec:c3-tt-dang-ky}

@fig:c3-tt-dang-ky trình bày hai bước của đăng ký. Dữ liệu đăng ký chờ xác minh, gồm mật khẩu đã băm, được giữ trong bộ nhớ của máy chủ backend cho tới khi nhập đúng mã. Dữ liệu sai hoặc trùng nhận 400; không gửi được thư thì mã vừa phát bị hủy và người dùng nhận lỗi gửi thư.

![Biểu đồ tuần tự đăng ký tài khoản](hinh/out/c3_tt_dang_ky.svg){#fig:c3-tt-dang-ky width=15.5cm}

@fig:c3-tt-quen-mat-khau trình bày ba bước của quên mật khẩu. Với email không có tài khoản, máy chủ vẫn phát một mã giả và không gửi thư, nên thời gian chờ 60 giây giữa hai lần phát mã và giới hạn 5 mã mỗi ngày cũng giống như với email có tài khoản.

![Biểu đồ tuần tự quên và đặt lại mật khẩu](hinh/out/c3_tt_quen_mat_khau.svg){#fig:c3-tt-quen-mat-khau width=14.1cm}

### 3.5.3. Sơ đồ thực thể liên kết {#sec:c3-erd-dang-ky}

Hai ca này chỉ ghi vào bảng `Users` ở @fig:c3-erd-dang-ky.

![Sơ đồ thực thể liên kết của ca đăng ký](hinh/out/c3_erd_dang_ky.svg){#fig:c3-erd-dang-ky width=4.4cm}

`Users.password` để trống với tài khoản chỉ đăng nhập bằng Google hoặc GitHub. `authProvider` và `providerId` ghi nhà cung cấp đăng nhập. Mã xác minh không nằm trong cơ sở dữ liệu mà trong bộ nhớ tiến trình của máy chủ backend, đúng khi chỉ chạy một bản máy chủ backend và mất khi khởi động lại.

### 3.5.4. Biểu đồ hoạt động {#sec:c3-otp}

Ba luồng đăng ký, quên mật khẩu và đổi email dùng chung một kho mã xác minh; @fig:c3-hd-ma-xac-minh trình bày vòng đời của một mã.

![Biểu đồ hoạt động vòng đời của mã xác minh](hinh/out/c3_hd_ma_xac_minh.svg){#fig:c3-hd-ma-xac-minh width=10.7cm}

Mã gồm 6 chữ số, sinh bằng bộ sinh số ngẫu nhiên an toàn mật mã, có hiệu lực 10 phút. Mỗi lượt xác minh được nhập sai tối đa 10 lần; lần sai thứ 10 hủy mã và trả 429. Hai lần phát mã cho cùng một đối tượng cách nhau ít nhất 60 giây, và mỗi địa chỉ email nhận tối đa 5 mã trong 24 giờ cho mỗi luồng. Gửi lại mã giữ nguyên bộ đếm nhập sai. Mã được so sánh bằng `crypto.timingSafeEqual`.

## 3.6. Đăng nhập, đăng xuất và thu hồi phiên {#sec:c3-xac-thuc}

Các cơ chế mật mã của phần này, gồm JWT, OAuth 2.0, PBKDF2 và cách lưu khóa API, đã được trình bày ở [mục 2.7](#sec:c2-bao-mat). Mục này trình bày cách máy chủ backend dùng chúng để quyết định ai được gọi endpoint nào.

### 3.6.1. Biểu đồ ca sử dụng {#sec:c3-uc-dang-nhap}

@fig:c3-uc-dang-nhap trình bày bốn ca. Đăng nhập thành công, bằng mật khẩu hay OAuth, đều cho một JWT mang mã phiên `jti` đặt trong cookie `fl_jwt`.

![Biểu đồ ca sử dụng đăng nhập và đăng xuất](hinh/out/c3_uc_dang_nhap.svg){#fig:c3-uc-dang-nhap width=15.2cm}

**Guard và phân quyền.** Mỗi endpoint cần xác thực được gắn một guard của NestJS. Guard đọc JWT từ tiêu đề `Authorization: Bearer` hoặc từ cookie `fl_jwt`, và khóa API từ tiêu đề `X-API-Key` hoặc `Authorization: Bearer flapikey-...`. Mọi guard nhận JWT đều kiểm tra phiên chưa bị thu hồi. @tbl:c3-guard liệt kê sáu guard đang được dùng; các endpoint không gắn guard là endpoint công khai, danh sách đầy đủ ở [Phụ lục A](#sec:pl-api).

| Guard | Nhận | Số endpoint |
|---|---|---|
| `JwtAuthGuard` | JWT; đọc lại người dùng từ bảng `Users` | 25 |
| `UserAuthGuard` | JWT; khóa API bị từ chối với mã 403 | 9 |
| `ChatbotAuthGuard` | JWT hoặc khóa API còn hạn | 5 |
| `OptionalUserAuthGuard`, `OptionalChatbotAuthGuard` | Không bắt buộc; coi như khách nếu không hợp lệ | 3, 1 |
| `AdminAuthGuard` | JWT; mã người dùng bằng `ADMIN_USER_ID` và vai trò `admin` | 19 |

: Các guard của máy chủ backend {#tbl:c3-guard}

Từ @tbl:c3-guard có ba điểm thiết kế. Thứ nhất, khóa API chỉ dùng được cho chatbot; gửi khóa tới endpoint khác bị từ chối với mã 403 và yêu cầu bằng khóa không bao giờ mang quyền quản trị. Thứ hai, quản trị viên là một tài khoản duy nhất, cố định bằng biến `ADMIN_USER_ID`. Thứ ba, `UserAuthGuard` và `ChatbotAuthGuard` dùng nội dung JWT mà không tra bảng `Users`, nên JWT của một tài khoản đã bị xóa vẫn qua hai guard này tới khi token hết hạn.

### 3.6.2. Biểu đồ tuần tự {#sec:c3-tt-dang-nhap}

@fig:c3-tt-oauth trình bày đăng nhập bằng Google hoặc GitHub. Khi bắt đầu, máy chủ backend sinh giá trị `state` gồm 32 byte ngẫu nhiên, lưu vào cookie HttpOnly SameSite=Lax có hiệu lực 10 phút, rồi chuyển trình duyệt sang nhà cung cấp. Khi nhà cung cấp chuyển về, máy chủ so `state` với cookie trước mọi bước khác và xóa cookie ngay, nên mỗi `state` chỉ dùng một lần; không khớp thì dừng trước khi đổi mã ủy quyền. Cookie này dùng SameSite=Lax vì yêu cầu quay về đến từ trang của nhà cung cấp. Chỉ email đã được nhà cung cấp xác minh mới được nhận, vì tài khoản được liên kết theo email. Token không đi qua địa chỉ URL: máy chủ đặt cookie rồi chuyển về trang `/auth/callback`, trang này gọi `POST /api/auth/session` để lấy thông tin người dùng.

![Biểu đồ tuần tự đăng nhập bằng Google hoặc GitHub](hinh/out/c3_tt_oauth.svg){#fig:c3-tt-oauth width=16cm}

@fig:c3-tt-dang-xuat trình bày đăng xuất, theo quyết định D-25 về thu hồi phiên:

- Khi đăng xuất, máy chủ backend ghi `jti` của token, trong cookie và tiêu đề `Authorization` nếu có, vào bảng `RevokedSessions` cùng thời điểm hết hạn, rồi mới xóa cookie. Không ghi được thì trả 500 và giữ nguyên cookie. Đăng xuất không có token hoặc với token đã hết hạn vẫn trả 201.
- Mọi guard nhận JWT đều tra `RevokedSessions` sau khi kiểm tra chữ ký và hạn dùng. Không tra được thì yêu cầu bị từ chối thay vì cho qua.
- Token không mang `jti` hợp lệ, gồm các token cấp trước khi có cơ chế thu hồi, bị từ chối.

::: ngang
![Biểu đồ tuần tự đăng xuất và thu hồi phiên](hinh/out/c3_tt_dang_xuat.svg){#fig:c3-tt-dang-xuat width=18.4cm}

@fig:c3-tt-dung-lai-jwt-cu trình bày trường hợp dùng lại JWT đã thu hồi: guard tìm thấy `jti` trong `RevokedSessions` và trả 401 `AUTH_SESSION_INVALID`.

![Biểu đồ tuần tự dùng lại JWT đã thu hồi](hinh/out/c3_tt_dung_lai_jwt_cu.svg){#fig:c3-tt-dung-lai-jwt-cu width=22.8cm}
:::

[MISSING: nhóm rà lại cách thu hồi phiên và quyết định có đổi từ bảng MySQL sang cách khác hay không (D-25); sửa mục này theo kết quả]

### 3.6.3. Sơ đồ thực thể liên kết {#sec:c3-erd-dang-nhap}

@fig:c3-erd-phien trình bày hai bảng của ca này. `RevokedSessions` có khóa chính là mã phiên `jti`, kèm mã người dùng và thời điểm hết hạn của token; các dòng đã hết hạn bị xóa mỗi lần có đăng xuất mới, tối đa 1.000 dòng một lần. Liên kết tới `Users` chỉ theo giá trị cột, không có ràng buộc khóa ngoại.

![Sơ đồ thực thể liên kết của ca đăng nhập và đăng xuất](hinh/out/c3_erd_phien.svg){#fig:c3-erd-phien width=8.9cm}

### 3.6.4. Biểu đồ hoạt động {#sec:c3-thu-hoi}

@fig:c3-hd-dang-nhap trình bày đăng nhập bằng mật khẩu. Bộ đếm có hai mức: 5 lần sai cho một cặp tài khoản và địa chỉ IP, và 20 lần sai cho một địa chỉ IP, trong 15 phút; vượt một mức thì yêu cầu bị từ chối với mã 429 kèm thời gian chờ, kể cả khi mật khẩu đúng. Không có tài khoản, tài khoản chỉ dùng OAuth và sai mật khẩu đều nhận cùng một mã 400 và một câu thông báo, đều chạy PBKDF2 và đều tính là một lần sai, nên người ngoài không dò được tài khoản nào tồn tại. Địa chỉ IP lấy từ phần tử cuối của `X-Forwarded-For` do Nginx nối vào, nên người dùng không giả được. Bộ đếm nằm trong bộ nhớ tiến trình, đúng khi chỉ chạy một bản máy chủ backend và mất khi khởi động lại.

![Biểu đồ hoạt động đăng nhập bằng mật khẩu](hinh/out/c3_hd_dang_nhap.svg){#fig:c3-hd-dang-nhap width=13cm}

Khi đăng nhập thành công, máy chủ backend phát hành JWT mang mã phiên `jti` và đặt vào cookie `fl_jwt`. Cookie có thuộc tính HttpOnly nên mã JavaScript trên trang không đọc được, SameSite=Strict nên trình duyệt không gửi cookie kèm yêu cầu khởi phát từ trang khác, và Secure khi `NODE_ENV` là `production`. Hệ thống được phục vụ qua HTTPS tại tên miền forestrylaw.app, sau Cloudflare.

## 3.7. Hồ sơ cá nhân, tin tức và văn bản đã lưu {#sec:c3-ho-so}

### 3.7.1. Biểu đồ ca sử dụng {#sec:c3-uc-ho-so}

@fig:c3-uc-ho-so trình bày các ca của khách và người dùng.

![Biểu đồ ca sử dụng hồ sơ cá nhân, tin tức và văn bản đã lưu](hinh/out/c3_uc_ho_so.svg){#fig:c3-uc-ho-so width=14.7cm}

**Tra cứu (R5.2).** Khách và người dùng xem danh sách tin tức có phân trang và tìm theo tiêu đề, nội dung, xem danh sách văn bản và tải văn bản; chỉ nội dung đã duyệt hiện ra ([mục 3.8](#sec:c3-de-xuat)). **Đã lưu và lịch sử (R5.7).** Người dùng lưu hoặc bỏ lưu một tin tức, một văn bản, và xem hoặc xóa lịch sử xem; lịch sử tin tức trả 30 lượt gần nhất. **Hồ sơ (R5.7).** Người dùng xem và sửa hồ sơ, đổi mật khẩu theo [mục 3.7.4](#sec:c3-hd-doi-mat-khau) và đổi email theo [mục 3.7.2](#sec:c3-tt-doi-email). Ảnh đại diện nhận tệp jpg, png, gif hoặc webp tới 10 MB, từ chối SVG và tệp có nội dung không phải ảnh; gỡ ảnh thì hệ thống sinh lại ảnh đại diện từ họ tên.

### 3.7.2. Biểu đồ tuần tự {#sec:c3-tt-doi-email}

@fig:c3-tt-doi-email trình bày đổi email. Mã xác minh được gửi tới email hiện tại, không phải email mới, nên người chiếm được phiên đăng nhập không đổi được email nếu không đọc được hộp thư cũ. Mã gắn với mã người dùng đang đăng nhập, và email mới trong bước hai phải khớp với yêu cầu ở bước một. Câu lệnh cập nhật chỉ đổi khi email hiện tại vẫn là email đã nhận mã.

![Biểu đồ tuần tự đổi email](hinh/out/c3_tt_doi_email.svg){#fig:c3-tt-doi-email width=16cm}

### 3.7.3. Sơ đồ thực thể liên kết {#sec:c3-erd-ho-so}

@fig:c3-erd-ho-so trình bày các bảng của ca này.

![Sơ đồ thực thể liên kết của ca hồ sơ, tin tức và văn bản đã lưu](hinh/out/c3_erd_ho_so.svg){#fig:c3-erd-ho-so width=15.4cm}

Cả bốn bảng dữ liệu cá nhân có ràng buộc duy nhất trên cặp (`userId`, `newsId`) hoặc (`userId`, `documentId`), nên lưu hai lần một mục không tạo hai dòng, và xem lại một mục chỉ cập nhật `viewedAt`. Cả bốn đều xóa theo khi người dùng, tin tức hoặc văn bản được tham chiếu bị xóa. Cột `status` của `News` và `LegalDocuments` nhận `pending`, `approved` hoặc `rejected` ([mục 3.8.3](#sec:c3-erd-de-xuat)).

### 3.7.4. Biểu đồ hoạt động {#sec:c3-hd-doi-mat-khau}

@fig:c3-hd-doi-mat-khau trình bày đổi mật khẩu của người dùng đã đăng nhập, khác với đặt lại mật khẩu ở [mục 3.5](#sec:c3-dang-ky) ở chỗ đòi mật khẩu hiện tại thay cho mã xác minh. Tài khoản chỉ đăng nhập bằng Google hoặc GitHub chưa có mật khẩu nên không dùng được chức năng này.

![Biểu đồ hoạt động đổi mật khẩu](hinh/out/c3_hd_doi_mat_khau.svg){#fig:c3-hd-doi-mat-khau width=14.7cm}

## 3.8. Đề xuất và duyệt nội dung {#sec:c3-de-xuat}

### 3.8.1. Biểu đồ ca sử dụng {#sec:c3-uc-de-xuat}

@fig:c3-uc-de-xuat trình bày các ca của người dùng gói trả phí cao và của quản trị viên.

![Biểu đồ ca sử dụng đề xuất và duyệt nội dung](hinh/out/c3_uc_de_xuat.svg){#fig:c3-uc-de-xuat width=16cm}

**Đề xuất (R5.8).** Người dùng có quyền đề xuất khi gói của họ có cờ `canProposeContent`, hoặc là gói `pro` hay `max`, hoặc họ là quản trị viên ([mục 3.9.1](#sec:c3-han-muc)); không có quyền thì nhận 403. Bài đề xuất, tin tức hoặc văn bản, được lưu với trạng thái `pending` và tên người đề xuất. Người đề xuất xem được danh sách đề xuất của mình qua `GET /api/news/my-proposals` và `GET /api/documents/my-proposals`.

**Duyệt (R5.5).** Quản trị viên xem danh sách đề xuất, mặc định là các đề xuất đang chờ, rồi duyệt hoặc từ chối kèm ghi chú. Hai endpoint `.../admin/proposals` và `.../admin/proposals/{id}/review` chỉ dành cho quản trị viên.

### 3.8.2. Biểu đồ tuần tự {#sec:c3-tt-de-xuat}

@fig:c3-tt-de-xuat trình bày luồng của tin tức; văn bản đi theo cùng luồng qua `/api/documents`.

![Biểu đồ tuần tự đề xuất và duyệt tin tức](hinh/out/c3_tt_de_xuat.svg){#fig:c3-tt-de-xuat width=16cm}

### 3.8.3. Sơ đồ thực thể liên kết {#sec:c3-erd-de-xuat}

@fig:c3-erd-de-xuat trình bày các cột phục vụ việc duyệt trong `News` và `LegalDocuments`. Các cột `submittedBy` và `reviewedBy` chứa mã người dùng nhưng không có ràng buộc khóa ngoại. Quyền đề xuất nằm ở cờ `canProposeContent` của gói dịch vụ ([mục 3.9.3](#sec:c3-erd-goi)), không ở hai bảng này.

![Sơ đồ thực thể liên kết của ca đề xuất và duyệt nội dung](hinh/out/c3_erd_de_xuat.svg){#fig:c3-erd-de-xuat width=10.9cm}

### 3.8.4. Biểu đồ hoạt động {#sec:c3-hd-de-xuat}

@fig:c3-hd-de-xuat trình bày vòng đời một đề xuất. Danh sách công khai chỉ chứa nội dung `approved` hoặc nội dung cũ chưa có trạng thái. Khi mở một bài theo mã, bài chưa duyệt hoặc bị từ chối chỉ hiện với quản trị viên và người đề xuất; người khác nhận 404 như bài không tồn tại.

![Biểu đồ hoạt động vòng đời của một đề xuất](hinh/out/c3_hd_de_xuat.svg){#fig:c3-hd-de-xuat width=11.6cm}

## 3.9. Gói dịch vụ, hạn mức token và thanh toán {#sec:c3-goi}

### 3.9.1. Biểu đồ ca sử dụng {#sec:c3-han-muc}

@fig:c3-uc-goi trình bày các ca liên quan tới gói dịch vụ. Ca mua gói trả phí (R6.1, R6.2) có hai tác nhân là người dùng và SePay.

![Biểu đồ ca sử dụng gói dịch vụ và thanh toán](hinh/out/c3_uc_goi.svg){#fig:c3-uc-goi width=14.7cm}

Mỗi gói dịch vụ là một dòng của bảng `SubscriptionPlans`. Migration khởi tạo bốn gói trong @tbl:c3-goi; các giá trị này là giá trị ban đầu và nằm trong cơ sở dữ liệu, không nằm trong mã.

| Mã gói | Giá mỗi tháng (đồng) | Hạn mức token mỗi ngày | Được đề xuất nội dung |
|---|---|---|---|
| `free` | 0 | 10.000 | Không |
| `plus` | 49.000 | 100.000 | Không |
| `pro` | 149.000 | 500.000 | Có |
| `max` | 299.000 | 2.000.000 | Có |

: Các gói dịch vụ khởi tạo {#tbl:c3-goi}

Cả bốn gói có mức tối thiểu để hỏi (`minTokenAsk`) là 50 token. Hạn mức được tính theo ngày UTC:

- **Đặt lại hằng ngày.** Khi đọc gói của người dùng, nếu ngày UTC đã đổi, máy chủ backend đặt số dư về đúng hạn mức ngày của gói; token còn thừa không cộng dồn.
- **Chặn trước khi hỏi.** Số dư nhỏ hơn mức tối thiểu thì câu hỏi bị từ chối với mã 429 trước khi gọi dịch vụ AI.
- **Trừ sau khi trả lời.** Số token bị trừ bằng tổng số token mà máy chủ mô hình báo cho cả lượt hỏi (@tbl:c3-free-tra-phi). Câu trả lời tốn nhiều hơn số dư thì số dư về 0 và câu trả lời vẫn được trả.
- **Trừ đồng thời.** Dòng `UserSubscriptions` được khóa bằng `SELECT ... FOR UPDATE` khi trừ, và trừ token cùng lưu câu trả lời nằm trong một transaction ([mục 3.4.2](#sec:c3-luot-hoi-dap)).
- **Quản trị viên** không bị kiểm tra số dư và không bị trừ token, nhưng lượt hỏi vẫn được ghi vào `TokenUsageLogs`.

**Chu kỳ gói.** Gói trả phí có chu kỳ 30 ngày. Khi chu kỳ hết, gói trở về `free`, trừ trường hợp gói cũ được bảo lưu còn hạn như mô tả dưới đây. Gói có hai đường kích hoạt:

- **Kích hoạt trực tiếp**, qua `POST /api/subscription/upgrade`, dành cho gói giá 0 đồng và cho quản trị viên. Đường này chỉ cho nâng lên gói cao hơn theo thứ tự `free`, `plus`, `pro`, `max`, bảo lưu gói cũ còn hạn trong `upgradedFromPlan` và `oldPlanExpiresAt`, và đặt hạn chu kỳ là 00:00 UTC của ngày thứ 30.
- **Kích hoạt qua thanh toán**, khi SePay báo đơn đã được trả tiền ([mục 3.9.2](#sec:c3-thanh-toan)). Đường này đổi gói theo đơn, đặt hạn chu kỳ đúng 30 ngày kể từ lúc kích hoạt, và cộng hạn mức ngày của gói mới vào số dư hiện tại.

Hai đường kích hoạt ở mã c65bc37 khác nhau ở ba điểm: cách tính hạn chu kỳ, việc bảo lưu gói cũ, và việc kiểm tra thứ bậc gói. Kiểm tra chỉ cho nâng cấp không chạy ở đường thanh toán phía máy chủ backend: một yêu cầu gọi thẳng `POST /api/payment/checkout` vẫn tạo được đơn cho gói thấp hơn. [MISSING: sửa mã thống nhất hai đường kích hoạt, rồi cập nhật mục này]

Các thao tác xem gói (`GET /api/subscription/plans`, công khai; `GET /api/subscription/my-plan`), xem lịch sử đơn của mình (`GET /api/subscription/orders`) đều chỉ đọc; người dùng chỉ đọc được đơn của chính mình.

### 3.9.2. Biểu đồ tuần tự {#sec:c3-thanh-toan}

@fig:c3-tuan-tu-thanh-toan trình bày luồng mua một gói trả phí.

![Biểu đồ tuần tự mua gói trả phí qua SePay](hinh/out/c3_tuan_tu_thanh_toan.svg){#fig:c3-tuan-tu-thanh-toan width=15.1cm}

**Tạo đơn.** Máy chủ backend tạo đơn ở trạng thái `pending` với mã đơn mới, rồi dùng thư viện của SePay tạo các trường biểu mẫu thanh toán đã ký ([mục 2.8](#sec:c2-sepay)). Phương thức thanh toán cố định là chuyển khoản qua mã VietQR. Địa chỉ quay về sau thanh toán chỉ lấy từ `FRONTEND_URL` hoặc `CORS_ORIGINS`. Thiếu cấu hình SePay thì máy chủ báo lỗi nêu tên biến thiếu trước khi tạo đơn. Gói giá 0 đồng được kích hoạt ngay mà không qua SePay.

Thông báo thanh toán và việc SePay chuyển trình duyệt về trang kết quả là hai sự kiện độc lập, có thể đến theo thứ tự bất kỳ. Vì vậy trang kết quả đọc trạng thái đơn từ máy chủ backend, và đọc lại định kỳ khi đơn còn `pending`; chỉ chủ đơn hoặc quản trị viên đọc được đơn.

### 3.9.3. Sơ đồ thực thể liên kết {#sec:c3-erd-goi}

@fig:c3-erd-goi-tt trình bày các bảng của ca này.

![Sơ đồ thực thể liên kết của ca gói dịch vụ và thanh toán](hinh/out/c3_erd_goi_tt.svg){#fig:c3-erd-goi-tt width=15.1cm}

Mỗi người dùng có nhiều nhất một dòng `UserSubscriptions`. `SubscriptionOrders.paymentStatus` nhận `pending`, `completed`, `cancelled` hoặc `voided`, và `sepayTransactionId` là duy nhất nên một giao dịch SePay gắn với nhiều nhất một đơn. `TokenUsageLogs` ghi số token của từng câu trả lời và số dư trước, sau khi trừ.

### 3.9.4. Biểu đồ hoạt động {#sec:c3-hd-webhook}

SePay gọi `POST /hooks/sepay-payment` qua Nginx; @fig:c3-hd-webhook trình bày cách máy chủ backend xử lý. Máy chủ băm SHA-256 và so tiêu đề `X-Secret-Key` với khóa cấu hình bằng phép so sánh thời gian hằng; sai hoặc thiếu thì trả 401 mà không đọc nội dung, và thiếu cấu hình khóa bí mật trả 503. Với `ORDER_PAID`, mọi bước nằm trong một transaction: một bước lỗi thì cả transaction bị hủy và lần SePay gửi lại vẫn kích hoạt được. Số tiền hoặc loại tiền không khớp trả 409; thông báo lặp lại cho đơn đã kích hoạt trả 200 và không cộng token lần nữa; không tìm thấy đơn trả 404. Với `TRANSACTION_VOID`, đơn còn `pending` chuyển sang `cancelled`, còn đơn đã `completed` chuyển sang `voided` và gói đã kích hoạt được giữ cho tới khi quản trị viên xử lý.

![Biểu đồ hoạt động xử lý thông báo thanh toán của SePay](hinh/out/c3_hd_webhook.svg){#fig:c3-hd-webhook width=16cm}

## 3.10. Khóa API cho nhà phát triển {#sec:c3-khoa-api}

### 3.10.1. Biểu đồ ca sử dụng {#sec:c3-uc-khoa-api}

@fig:c3-uc-khoa-api trình bày các ca liên quan tới khóa API (R5.6). Chỉ quản trị viên cấp được khóa, và chỉ cho một nhà phát triển đã có sẵn trong bảng `Developers`. Việc xem khóa, xem nhật ký, thu hồi và xóa khóa thuộc về quản trị viên với mọi khóa, và thuộc về người dùng sở hữu nhà phát triển với khóa của mình; khóa của người khác nhận 403.

![Biểu đồ ca sử dụng khóa API](hinh/out/c3_uc_khoa_api.svg){#fig:c3-uc-khoa-api width=16cm}

Khóa gồm tiền tố `flapikey-` và 48 ký tự thập lục phân sinh ngẫu nhiên. Hạn dùng mặc định là 90 ngày và không quá 90 ngày kể từ lúc cấp; hạn yêu cầu phải ở tương lai. Khóa gốc chỉ hiện một lần ở phản hồi khi cấp.

### 3.10.2. Biểu đồ tuần tự {#sec:c3-tt-khoa-api}

@fig:c3-tt-khoa-api trình bày việc cấp khóa và việc nhà phát triển dùng khóa để hỏi đáp. Luồng hỏi đáp sau khi xác định chủ khóa là luồng của [mục 3.4.2](#sec:c3-luot-hoi-dap), và token bị trừ vào tài khoản chủ khóa.

![Biểu đồ tuần tự cấp và dùng khóa API](hinh/out/c3_tt_khoa_api.svg){#fig:c3-tt-khoa-api width=16cm}

### 3.10.3. Sơ đồ thực thể liên kết {#sec:c3-erd-khoa-api}

@fig:c3-erd-khoa-api trình bày ba bảng của ca này. Bảng `ApiKeys` chỉ lưu tiền tố 16 ký tự đầu của khóa và giá trị băm SHA-256, không lưu khóa gốc ([mục 2.7](#sec:c2-bao-mat)). Mỗi khóa thuộc một nhà phát triển, và nhà phát triển thuộc một tài khoản; chỉ liên kết `Developers` với `Users` có khóa ngoại.

![Sơ đồ thực thể liên kết của ca khóa API](hinh/out/c3_erd_khoa_api.svg){#fig:c3-erd-khoa-api width=16cm}

### 3.10.4. Biểu đồ hoạt động {#sec:c3-hd-khoa-api-hd}

@fig:c3-hd-khoa-api trình bày cách một yêu cầu mang khóa API được xác thực. Bước kiểm tra khóa chạy ở một middleware gắn vào mọi route của chatbot, và guard `ChatbotAuthGuard` kiểm tra lại rồi xác định chủ khóa. Middleware ghi một dòng `ApiKeyLogs` khi response đóng, với mã HTTP thật của phản hồi; client ngắt kết nối giữa chừng thì ghi 499.

![Biểu đồ hoạt động xác thực khóa API](hinh/out/c3_hd_khoa_api.svg){#fig:c3-hd-khoa-api width=16cm}

## 3.11. Quản trị tài khoản, tin tức, văn bản {#sec:c3-quan-tri}

### 3.11.1. Biểu đồ ca sử dụng {#sec:c3-uc-quan-tri}

@fig:c3-uc-quan-tri trình bày các ca riêng của quản trị viên (R5.5). Quản trị viên kế thừa các ca của người dùng ([mục 3.1](#sec:c3-tac-nhan)). Mọi ca đều bao gồm bước xác thực quản trị ở [mục 3.11.4](#sec:c3-guard-quan-tri).

![Biểu đồ ca sử dụng của quản trị viên](hinh/out/c3_ca_su_dung_quan_tri.svg){#fig:c3-uc-quan-tri width=16cm}

Quản lý tài khoản gồm xem danh sách, xem một tài khoản, tạo, sửa và xóa (`/api/user`); không xóa được tài khoản quản trị. Quản lý tin tức và văn bản gồm tạo, sửa, xóa, tạo hàng loạt tin tức và tải ảnh cho tin tức. Quản lý khóa API ở [mục 3.10](#sec:c3-khoa-api), duyệt đề xuất ở [mục 3.8](#sec:c3-de-xuat), và xem toàn bộ đơn hàng qua `GET /api/subscription/admin/orders`, tối đa 100 đơn mới nhất.

### 3.11.2. Biểu đồ tuần tự {#sec:c3-tt-quan-tri}

@fig:c3-tt-quan-tri trình bày việc xóa một tài khoản, một thao tác đại diện cho mọi thao tác quản trị: yêu cầu đi qua cổng quản trị của Nginx, rồi guard xác thực quản trị viên trước khi thao tác chạy.

::: ngang
![Biểu đồ tuần tự xóa tài khoản qua cổng quản trị](hinh/out/c3_tt_quan_tri.svg){#fig:c3-tt-quan-tri width=16.9cm}
:::

### 3.11.3. Sơ đồ thực thể liên kết {#sec:c3-erd-quan-tri}

@fig:c3-erd-xoa-tai-khoan trình bày các bảng chịu ảnh hưởng khi xóa một dòng `Users`. Các dòng trong bảy bảng có khóa ngoại bị xóa theo. Các dòng trong `ChatSessions`, `ChatMessages`, `UserSubscriptions`, `RevokedSessions` và `ApiKeys` vẫn nằm lại. Khóa API còn lại không dùng được nữa, vì khi xác thực khóa, máy chủ backend đòi hỏi nhà phát triển và tài khoản sở hữu đều còn tồn tại.

![Sơ đồ thực thể liên kết của các bảng liên quan khi xóa tài khoản](hinh/out/c3_erd_xoa_tai_khoan.svg){#fig:c3-erd-xoa-tai-khoan width=16cm}

### 3.11.4. Biểu đồ hoạt động {#sec:c3-guard-quan-tri}

@fig:c3-hd-quan-tri trình bày các kiểm tra của `AdminAuthGuard`, chạy ở mọi endpoint quản trị. Guard đọc lại tài khoản quản trị từ bảng `Users` ở mỗi yêu cầu, nên tài khoản quản trị bị xóa hoặc đổi vai trò thì mất quyền ngay, khác với `UserAuthGuard` ([mục 3.6.1](#sec:c3-uc-dang-nhap)). Lớp chặn ở Nginx công khai ([mục 3.3](#sec:c3-kien-truc)) không thay cho guard này.

![Biểu đồ hoạt động kiểm tra quyền quản trị](hinh/out/c3_hd_quan_tri.svg){#fig:c3-hd-quan-tri width=11.6cm}

## 3.12. Dựng và nạp kho dữ liệu pháp luật {#sec:c3-kho}

Kho dữ liệu pháp luật là một tệp JSON duy nhất, `ai-engine/corpus/rag_corpus.json`, theo lược đồ `rag_corpus_v3`, dung lượng khoảng 5,3 MB, được đóng vào image của dịch vụ AI. Khi trả lời câu hỏi, dịch vụ AI không đọc tệp này mà đọc Milvus và Neo4j ([mục 3.12.3](#sec:c3-du-lieu-milvus)); tệp kho là đầu vào của bước nạp dữ liệu. Nhóm lưu kho dưới dạng tệp JSON thay vì bảng MySQL (D-26) vì lúc chạy dịch vụ AI chỉ đọc Milvus và Neo4j; thêm MySQL chỉ thêm một bản sao và một phụ thuộc cho dịch vụ này, còn tệp JSON cho phép kiểm tra từng đoạn và đối chiếu bằng mã băm.

### 3.12.1. Biểu đồ ca sử dụng {#sec:c3-uc-kho}

Việc dựng và nạp kho là việc của nhóm phát triển, không phải của người dùng cuối (R1.1 đến R1.3). @fig:c3-uc-kho trình bày các ca.

![Biểu đồ ca sử dụng dựng và nạp kho dữ liệu](hinh/out/c3_uc_kho.svg){#fig:c3-uc-kho width=16cm}

**Dữ liệu nguồn.** Kho được dựng từ tệp nén `ai-engine/data_RAG_new.zip`, gồm thư mục `raw_crawled` (toàn văn 28 văn bản dạng Markdown) và thư mục `processed` (thông tin của cả 29 văn bản, nội dung Luật Lâm nghiệp bản hợp nhất, và một số bản ghi mẫu cho 28 văn bản còn lại). Ghi chú lịch sử sửa đổi của Luật Lâm nghiệp nằm trong tệp `ai-engine/scripts/luatlamnghiep_2026.json`.

Nội dung của 28 văn bản được lấy từ bản toàn văn trong `raw_crawled`. Nội dung Luật Lâm nghiệp được lấy từ `processed`, vì bản thô của luật này là bản gốc năm 2017, chưa hợp nhất các lần sửa đổi. Các bản ghi mẫu trong `processed` chỉ dùng để đối chiếu với kết quả tách bản thô, vì chúng thiếu phần lớn nội dung và một số bản ghi sai. Quy tắc chọn nguồn này là quyết định D-27.

**Đơn vị đoạn.** Mỗi đoạn trong kho là một Khoản của một Điều. Khoản được nhận ra là đoạn văn mở đầu bằng "N." với N tăng dần từ 1 và không nằm trong ngoặc kép, điều kiện này loại các Khoản được trích lại trong nội dung sửa đổi của văn bản khác. Phần trước Khoản 1 thành một đoạn riêng gọi là phần dẫn. Khoản dài hơn 3.000 ký tự được chia thành các phần khoảng 1.800 ký tự, từ phần thứ hai trở đi lặp lại câu dẫn của Khoản. Mỗi đoạn có mã ổn định ghép từ mã văn bản, số Điều và Khoản, ví dụ `luat_16_2017_qh14::D2::K4`. Văn bản nào không tách được thành dãy Điều liên tục 1, 2, 3, ... thì bước dựng kho dừng với lỗi.

**Kết quả dựng kho.** Báo cáo của lần dựng kho được ghi ngay trong tệp kho.

Kho có 29 văn bản, 1.065 Điều và 4.787 đoạn (422 đoạn của Luật Lâm nghiệp và 4.365 đoạn của 28 văn bản khác). Có 55 Khoản dài được chia thành 279 phần; 56 đoạn của Luật Lâm nghiệp có ghi chú sửa đổi; nội dung một đoạn có độ dài trung vị 292 ký tự và lớn nhất 2.978 ký tự (lần dựng ngày 05/12/2026).

Khi dựng kho, bộ dựng cũng sửa các lỗi đã biết của bản hợp nhất trong `processed`: tách một Điều của luật khác bị dính vào Khoản trước, cập nhật 8 tiêu đề Điều đã bị đổi tên theo văn bản sửa đổi, và khôi phục 28 chỗ số hiệu luật được dẫn bị mất số khóa Quốc hội ở cuối, ví dụ "11/2012/QH" thay vì "11/2012/QH13". Khi đối chiếu, 14 bản ghi mẫu của `processed` không có trong bản thô đã tách. Báo cáo ghi rằng các trường hợp đã kiểm tra đều do bản ghi mẫu sai, và kho dùng câu chữ của bản thô. [MISSING: kết quả nhóm kiểm tra lại 14 trường hợp này, ghi sau khi chạy kiểm tra ở mục 5.4]

### 3.12.2. Biểu đồ tuần tự {#sec:c3-tt-nap-kho}

@fig:c3-tt-nap-kho trình bày việc nạp kho trên máy chủ bằng dịch vụ `rag-ingest` với lệnh `docker compose --profile ingest run --rm rag-ingest ingest`. Bước `validate` kiểm tra mã băm của tệp kho; bước `milvus` chia mỗi đoạn thành các cửa sổ vừa giới hạn đầu vào của mô hình embedding ([mục 2.2](#sec:c2-vector)), nhúng, nạp vào collection và ghi bản kê; bước `neo4j` nạp đồ thị ([mục 2.3](#sec:c2-neo4j)). Collection Milvus hoặc đồ thị Neo4j đã có dữ liệu thì bước tương ứng dừng với lỗi, trừ khi chạy kèm tùy chọn `--recreate`. Sau khi nạp lại, dịch vụ AI phải được khởi động lại để dựng lại kho đoạn trong bộ nhớ. Số đoạn trong Milvus trên máy chủ khớp với 4.787 đoạn của kho. [MISSING: số cửa sổ đã nạp vào Milvus, đọc từ bản kê của collection]

![Biểu đồ tuần tự nạp kho vào Milvus và Neo4j](hinh/out/c3_tt_nap_kho.svg){#fig:c3-tt-nap-kho width=16cm}

### 3.12.3. Sơ đồ thực thể liên kết {#sec:c3-du-lieu-milvus}

**Collection Milvus.** Mỗi dòng của collection là một cửa sổ của một đoạn văn bản, như @fig:c3-erd-milvus. Các trường gồm khóa tự sinh `id`; thông tin văn bản (`document_id`, `document_type`, `document_number`, `document_title`, `issuing_authority`, `effective_date`, `legal_status`, ...); vị trí trong văn bản (`chapter`, `article_no`, `article_title`, `clause_id`, `citation`, `position`, ...); nội dung đoạn (`chunk_id`, `text`); thông tin cửa sổ (`window_index`, `window_count`, `window_text`) và `vector` có số chiều bằng số chiều của mô hình embedding.

![Sơ đồ thực thể liên kết của collection Milvus](hinh/out/c3_erd_milvus.svg){#fig:c3-erd-milvus width=9.4cm}

Các trường của đoạn được chép vào mọi cửa sổ của đoạn đó. Khi khởi động, dịch vụ AI đọc các dòng có `window_index` bằng 0, mỗi đoạn một dòng, để dựng kho đoạn trong bộ nhớ dùng cho truy hồi theo từ khóa ([mục 3.4.4](#sec:c3-do-thi-tac-tu)). Vì vậy Milvus là nơi duy nhất dịch vụ AI lấy văn bản của đoạn.

Phần mô tả của collection chứa một bản kê (manifest) dạng JSON, ghi tên lược đồ `rag_corpus_v3`, tên mô hình embedding, số đoạn, số cửa sổ và mã băm SHA-256 của kho. Dịch vụ AI từ chối dùng collection khi thiếu trường, khi lược đồ hoặc mô hình embedding trong bản kê khác giá trị đang dùng, hoặc khi số đoạn trong collection khác bản kê, tức dữ liệu nạp dở dang. Khi đó dịch vụ AI báo kho chưa sẵn sàng thay vì trả lời bằng một kho sai.

**Đồ thị Neo4j.** @fig:c3-erd-neo4j trình bày các nhãn nút và quan hệ do script nạp tạo ra. Mã của `Dieu` ghép cả mã văn bản, nên Điều 5 của Luật Lâm nghiệp và Điều 5 của một nghị định là hai nút khác nhau. Quan hệ `SUA_DOI_BOI` mang ghi chú sửa đổi của Điều mà bước truy hồi lấy ra.

![Sơ đồ thực thể liên kết của đồ thị Neo4j](hinh/out/c3_erd_neo4j.svg){#fig:c3-erd-neo4j width=16cm}

### 3.12.4. Biểu đồ hoạt động {#sec:c3-hd-nap-du-lieu}

@fig:c3-nap-du-lieu trình bày luồng từ dữ liệu nguồn tới khi dịch vụ AI dùng được kho. Script `ai-engine/scripts/rag_pipeline.py` chia luồng thành các bước; bước nào lỗi thì dừng và thoát với mã khác 0, không bỏ qua bước nào.

![Biểu đồ hoạt động dựng và nạp kho dữ liệu pháp luật](hinh/out/c3_nap_du_lieu.svg){#fig:c3-nap-du-lieu width=16cm}

Luồng có hai phần. **Dựng kho** chạy trên máy phát triển, chỉ khi dữ liệu nguồn thay đổi: bước `build` tạo lại tệp kho rồi kiểm tra lược đồ, trường bắt buộc, mã đoạn trùng, đoạn trỏ tới văn bản không tồn tại và giới hạn độ dài trường của Milvus; kho không hợp lệ thì tệp không được ghi. **Nạp kho** chạy trên máy chủ như ở [mục 3.12.2](#sec:c3-tt-nap-kho).

## 3.13. Tiểu kết chương 3 {#sec:c3-tieu-ket}

Chương này lập yêu cầu của hệ thống, gồm 20 yêu cầu chức năng (@tbl:c3-yeu-cau) và 10 yêu cầu phi chức năng (@tbl:c3-phi-chuc-nang), rồi trình bày thiết kế đáp ứng các yêu cầu này theo chín nhóm ca sử dụng, mỗi nhóm có biểu đồ ca sử dụng kèm đặc tả, biểu đồ tuần tự, sơ đồ thực thể liên kết và biểu đồ hoạt động:

- **Kiến trúc.** Ba dịch vụ ứng dụng là ứng dụng web sau Nginx, máy chủ backend NestJS và dịch vụ AI FastAPI. Chúng chạy cùng bốn kho dữ liệu trên một máy chủ bằng Docker Compose. Chỉ cổng công khai của Nginx mở ra ngoài; trang quản trị đi qua một cổng riêng chỉ nghe trên 127.0.0.1 ([mục 3.3](#sec:c3-kien-truc)).
- **Hỏi đáp.** Câu hỏi đi qua đồ thị tác tử bảy nút. Bước truy hồi lai hợp nhất kết quả của tìm kiếm vector và BM25 bằng RRF. Câu trả lời chỉ được sinh từ ngữ cảnh truy hồi. Gói `free` gọi mô hình ngôn ngữ nhiều nhất một lần, gói trả phí nhiều nhất năm lần. Khi một bước lỗi, người dùng nhận mã lỗi, không nhận câu trả lời thay thế và không bị trừ token ([mục 3.4](#sec:c3-truy-hoi)).
- **Tài khoản và xác thực.** Tài khoản công khai chỉ tạo qua mã xác minh email. JWT mang mã phiên `jti` và nằm trong cookie HttpOnly. Khi đăng xuất, `jti` được ghi vào danh sách thu hồi, và mọi guard đều đọc danh sách này ([mục 3.5](#sec:c3-dang-ky) và [mục 3.6](#sec:c3-xac-thuc)).
- **Nội dung và quản trị.** Nội dung do người dùng gói `pro`, `max` đề xuất chỉ hiện sau khi quản trị viên duyệt. Trang và API quản trị cần đồng thời vai trò quản trị và đúng mã tài khoản quản trị ([mục 3.8](#sec:c3-de-xuat) và [mục 3.11](#sec:c3-quan-tri)).
- **Gói, thanh toán và khóa API.** Mỗi gói có hạn mức token mỗi ngày, đặt lại lúc 00:00 UTC. Token được trừ trong cùng transaction lưu câu trả lời, có khóa dòng số dư. Gói trả phí được kích hoạt khi SePay gửi thông báo thanh toán có khóa bí mật đúng và số tiền khớp với đơn. Khóa API chỉ lưu bản băm và chỉ dùng cho chatbot ([mục 3.9](#sec:c3-goi) và [mục 3.10](#sec:c3-khoa-api)).
- **Dữ liệu.** MySQL giữ dữ liệu nghiệp vụ, Milvus giữ các đoạn văn bản pháp luật kèm vector, và Neo4j giữ ghi chú sửa đổi. Kho dữ liệu pháp luật là một tệp JSON trong git, được nạp vào Milvus và Neo4j bằng một dịch vụ nạp riêng ([mục 3.12](#sec:c3-kho)).

Khi đối chiếu thiết kế với mã c65bc37, chương này ghi nhận ba chỗ mã chưa khớp với yêu cầu đã nêu:

- Ở gói `free`, câu hỏi không có đoạn nào đạt ngưỡng bằng chứng nhận mã 502 thay vì câu "không tìm thấy" của R3.2 ([mục 3.4.2](#sec:c3-loi-hoi-dap)).
- Thời gian chờ xấu nhất của gói trả phí vượt thời gian chờ 300 giây của máy chủ backend ([mục 3.4.4](#sec:c3-do-thi-tac-tu)).
- Hai đường kích hoạt gói khác nhau ở hạn chu kỳ, bảo lưu gói cũ và kiểm tra thứ bậc gói ([mục 3.9.1](#sec:c3-han-muc)).

[MISSING: sau khi nhóm sửa mã theo B2, cập nhật ba chỗ chưa khớp ở trên]

Chương 4 trình bày cách cài đặt từng thành phần. Chương 5 kiểm thử các yêu cầu theo mã đã lập ở chương này.
