# CHƯƠNG 3. PHÂN TÍCH VÀ THIẾT KẾ HỆ THỐNG {#sec:c3}

Chương này trình bày tác nhân và yêu cầu của hệ thống, kiến trúc tổng thể, thiết kế dữ liệu và các luồng xử lý chính: dựng kho dữ liệu pháp luật, truy hồi lai và sinh câu trả lời, xác thực và thu hồi phiên, gói dịch vụ và thanh toán. Nội dung mô tả phiên bản mã nguồn được đóng băng bằng thẻ [MISSING: tên tag git của phiên bản đánh giá]. Các yêu cầu được lập lại từ mã nguồn của phiên bản này. [MISSING: nhóm xác nhận thứ tự làm việc: yêu cầu có trước khi xây dựng, hay được rút ra sau khi hệ thống đã có]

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

**Ca sử dụng.** @fig:c3-uc-nguoi-dung trình bày các ca sử dụng của khách, người dùng và nhà phát triển. @fig:c3-uc-quan-tri trình bày các ca sử dụng riêng của quản trị viên.

![Biểu đồ ca sử dụng của khách, người dùng và nhà phát triển](hinh/out/c3_ca_su_dung_nguoi_dung.svg){#fig:c3-uc-nguoi-dung width=16cm}

Nhà phát triển chỉ dùng được một ca sử dụng là hỏi đáp với chatbot. Ca mua gói trả phí là ca duy nhất có SePay tham gia, còn ca đăng nhập dùng Google hoặc GitHub khi người dùng chọn đăng nhập bằng OAuth.

![Biểu đồ ca sử dụng của quản trị viên](hinh/out/c3_ca_su_dung_quan_tri.svg){#fig:c3-uc-quan-tri width=15.2cm}

Các ca của quản trị viên chỉ mở được qua trang quản trị, và trang này không được phục vụ ở cổng công khai ([mục 3.4](#sec:c3-kien-truc)).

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

Đặt lịch tư vấn (R5.3) nằm ngoài phạm vi: mã của tính năng này còn trong kho mã nhưng không được nạp vào máy chủ backend, và giao diện không có đường dẫn tới nó. [MISSING: nhóm xác nhận quyết định tắt tính năng đặt lịch tư vấn (D-23) và nêu lý do]

## 3.2. Yêu cầu phi chức năng {#sec:c3-phi-chuc-nang}

Yêu cầu phi chức năng của hệ thống thuộc ba nhóm: tính đúng đắn của câu trả lời và của việc trừ token, bảo mật, và triển khai. @tbl:c3-phi-chuc-nang liệt kê các yêu cầu này cùng cách thiết kế đáp ứng chúng; cách kiểm thử từng yêu cầu được trình bày ở Chương 5.

| Mã | Yêu cầu | Cách thiết kế đáp ứng |
|---|---|---|
| R3.4 | Không có đường trả lời dự phòng: mọi câu trả lời về pháp luật đi qua bước truy hồi; khi mô hình ngôn ngữ, Milvus hoặc Neo4j lỗi thì yêu cầu thất bại | Lỗi mô hình trả HTTP 502, lỗi truy hồi trả 503, quá thời gian chờ trả 504 ([mục 3.7](#sec:c3-truy-hoi)) |
| R6.3 | Không trừ token cho câu trả lời lỗi hoặc chưa được lưu; không mất cập nhật số dư khi nhiều yêu cầu đồng thời | Lưu câu trả lời và trừ token trong cùng một transaction, khóa dòng số dư khi trừ ([mục 3.9](#sec:c3-goi)) |
| R7.1 | Người dùng không xem, sửa hay xóa được dữ liệu của người khác | Mọi truy vấn phiên hội thoại và đơn hàng kiểm tra chủ sở hữu; chỉ quản trị viên được bỏ qua |
| R7.2 | Chống SQL injection | Mọi câu SQL dùng tham số; lớp truy cập cơ sở dữ liệu từ chối tham số kiểu object hoặc mảng |
| R7.3 | Không có bí mật trong mã nguồn | Khóa, mật khẩu và địa chỉ dịch vụ đọc từ biến môi trường; thiếu biến bắt buộc thì báo lỗi nêu tên biến |
| R7.4 | Đăng xuất làm JWT mất hiệu lực ngay ở mọi guard | Danh sách thu hồi theo `jti` trong MySQL; không đọc được danh sách thì từ chối ([mục 3.8](#sec:c3-xac-thuc)) |
| R7.5 | Hạn chế dò mật khẩu và mã xác minh | Giới hạn số lần đăng nhập sai và số lần nhập sai mã xác minh ([mục 3.8](#sec:c3-xac-thuc)) |
| R8.1 | Toàn bộ hệ thống chạy được bằng Docker Compose | Chín dịch vụ trong một tệp Compose ([mục 3.4](#sec:c3-kien-truc)) |
| R8.2 | Thời gian phản hồi của chatbot trong ngưỡng chấp nhận được | [MISSING: ngưỡng thời gian phản hồi và cơ sở của ngưỡng] |
| R8.3 | Bộ nhớ dùng nằm trong giới hạn của máy đích | Mỗi dịch vụ có giới hạn bộ nhớ riêng. [MISSING: cấu hình máy đích] |

: Yêu cầu phi chức năng {#tbl:c3-phi-chuc-nang}

Hai yêu cầu R8.2 và R8.3 chưa có ngưỡng. Tệp Compose đặt tổng giới hạn bộ nhớ của chín dịch vụ là 10.912 MB, trong đó riêng dịch vụ AI được 8.192 MB ([mục 2.9](#sec:c2-docker)). Kho mã chưa ghi cấu hình của máy chủ thật, và các tài liệu cũ của dự án ghi hai cấu hình khác nhau, nên cấu hình máy đích phải được chốt trước khi đo. [MISSING: cấu hình máy chủ triển khai thật của nhóm: nhà cung cấp, CPU, RAM, hệ điều hành]

## 3.3. Đặc tả các ca sử dụng chính {#sec:c3-ca-su-dung}

Mục này đặc tả bốn ca sử dụng mang phần nghiệp vụ chính của hệ thống: hỏi đáp với chatbot, đăng nhập và đăng xuất, mua gói trả phí, đề xuất và duyệt nội dung. Các ca còn lại là thao tác thêm, sửa, xóa, xem thông thường trên một bảng dữ liệu và được liệt kê trong thiết kế API ([mục 3.10](#sec:c3-api)).

| Mục | Nội dung |
|---|---|
| Tác nhân | Người dùng; nhà phát triển (qua khóa API) |
| Yêu cầu | R2.1 đến R4.2, R6.1, R6.3 |
| Tiền điều kiện | Đã đăng nhập hoặc gửi khóa API hợp lệ; số dư token của tài khoản không nhỏ hơn mức tối thiểu cho một câu hỏi (50 token) |
| Luồng chính | (1) Tác nhân gửi câu hỏi, kèm mã phiên hội thoại nếu hỏi tiếp. (2) Máy chủ backend kiểm tra số dư token. (3) Máy chủ backend lưu câu hỏi, tạo phiên nếu chưa có, và đọc 10 tin nhắn gần nhất của phiên làm lịch sử. (4) Máy chủ backend gửi câu hỏi, lịch sử và loại gói (`free` hoặc trả phí) cho dịch vụ AI. (5) Dịch vụ AI truy hồi các đoạn văn bản liên quan và sinh câu trả lời ([mục 3.7](#sec:c3-truy-hoi)). (6) Máy chủ backend lưu câu trả lời và trừ token trong cùng một transaction. (7) Tác nhân nhận câu trả lời, danh sách Điều được trích dẫn và số dư còn lại |
| Luồng thay thế | Không đoạn nào đạt ngưỡng bằng chứng: câu trả lời là thông báo không tìm thấy điều khoản liên quan. Câu hỏi là lời chào: tác tử trò chuyện trả lời, không truy hồi. Số dư sau khi trừ nhỏ hơn 50 token: câu trả lời kèm thông báo hết token trong ngày |
| Ngoại lệ | Số dư không đủ: HTTP 429, không gọi dịch vụ AI. Phiên thuộc người khác: 403. Không lưu được câu hỏi: 503, không gọi dịch vụ AI. Dịch vụ AI lỗi hoặc quá thời gian: 502, 503 hoặc 504, không trừ token. Không lưu được câu trả lời hoặc không trừ được token: cả hai cùng bị hủy, trả 500 |
| Hậu điều kiện | Câu hỏi và câu trả lời nằm trong phiên; số dư giảm theo số token mô hình đã dùng, không xuống dưới 0 |

: Đặc tả ca sử dụng "Hỏi đáp với chatbot" {#tbl:c3-uc-chatbot}

| Mục | Nội dung |
|---|---|
| Tác nhân | Khách (đăng nhập), người dùng (đăng xuất); Google, GitHub |
| Yêu cầu | R5.1, R7.4, R7.5 |
| Tiền điều kiện | Đăng nhập bằng mật khẩu: tài khoản đã đăng ký và xác minh email |
| Luồng chính | (1) Khách nhập tên đăng nhập, email hoặc số điện thoại cùng mật khẩu. (2) Máy chủ backend kiểm tra bộ đếm đăng nhập sai. (3) Máy chủ backend kiểm tra mật khẩu. (4) Máy chủ backend phát hành JWT mang mã phiên `jti`, đặt vào cookie `fl_jwt` có thuộc tính HttpOnly và SameSite=Strict, và trả thông tin tài khoản. (5) Khi đăng xuất, máy chủ backend ghi `jti` vào danh sách thu hồi và xóa cookie |
| Luồng thay thế | Đăng nhập bằng Google hoặc GitHub: máy chủ backend tạo giá trị `state` dùng một lần, lưu vào cookie và chuyển khách sang nhà cung cấp; khi nhà cung cấp chuyển về, máy chủ kiểm tra `state` khớp cookie, đổi mã ủy quyền lấy thông tin tài khoản, đặt cookie `fl_jwt` rồi chuyển về ứng dụng web. Ứng dụng web gọi `POST /api/auth/session` để lấy thông tin phiên |
| Ngoại lệ | Sai thông tin, không có tài khoản, hoặc tài khoản chỉ đăng nhập bằng OAuth: cùng một mã lỗi 400, để không lộ tài khoản nào tồn tại. Quá 5 lần sai cho một cặp tài khoản và địa chỉ IP, hoặc 20 lần sai cho một địa chỉ IP, trong 15 phút: 429 kèm thời gian chờ, kể cả khi mật khẩu đúng. Không ghi được danh sách thu hồi khi đăng xuất: 500, cookie chưa bị xóa |
| Hậu điều kiện | Đăng nhập: trình duyệt giữ cookie phiên. Đăng xuất: token cũ bị mọi guard từ chối dù chưa hết hạn |

: Đặc tả ca sử dụng "Đăng nhập" và "Đăng xuất" {#tbl:c3-uc-dang-nhap}

| Mục | Nội dung |
|---|---|
| Tác nhân | Người dùng; SePay |
| Yêu cầu | R6.1, R6.2 |
| Tiền điều kiện | Đã đăng nhập; gói được chọn là gói trả phí đang bán |
| Luồng chính | (1) Người dùng chọn gói trên trang bảng giá. (2) Máy chủ backend tạo đơn hàng ở trạng thái `pending` và các trường biểu mẫu thanh toán đã ký. (3) Trình duyệt gửi biểu mẫu sang trang thanh toán của SePay; người dùng quét mã VietQR để chuyển khoản. (4) SePay gọi webhook của hệ thống với thông báo `ORDER_PAID`. (5) Máy chủ backend xác thực khóa bí mật, đối chiếu số tiền và loại tiền với đơn, rồi kích hoạt gói và cấp hạn mức token trong một transaction. (6) SePay chuyển người dùng về trang kết quả; trang này đọc trạng thái đơn từ máy chủ backend |
| Luồng thay thế | Gói giá 0 đồng (`free`): kích hoạt ngay, không qua SePay. Người dùng hủy trên trang SePay: đơn giữ trạng thái `pending`. SePay gửi `TRANSACTION_VOID`: giao dịch bị ghi nhận là đã hủy |
| Ngoại lệ | Sai hoặc thiếu khóa bí mật: 401, không đọc nội dung thông báo. Số tiền hoặc loại tiền không khớp: 409, đơn không được kích hoạt. Thông báo lặp lại cho cùng giao dịch: trả 200, không cấp thêm token. Thông báo của giao dịch khác cho đơn đã kích hoạt: không kích hoạt lần hai, ghi vào đơn để đối soát |
| Hậu điều kiện | Gói của người dùng đổi sang gói đã mua, chu kỳ 30 ngày; hạn mức token mỗi ngày theo gói mới |

: Đặc tả ca sử dụng "Mua gói trả phí" {#tbl:c3-uc-mua-goi}

| Mục | Nội dung |
|---|---|
| Tác nhân | Người dùng gói `pro` hoặc `max`; quản trị viên |
| Yêu cầu | R5.5, R5.8 |
| Tiền điều kiện | Gói hiện tại của người dùng cho phép đề xuất nội dung |
| Luồng chính | (1) Người dùng gửi tin tức hoặc văn bản đề xuất. (2) Máy chủ backend lưu nội dung ở trạng thái chờ duyệt, kèm người gửi. (3) Quản trị viên xem danh sách đề xuất và duyệt hoặc từ chối, kèm ghi chú. (4) Nội dung được duyệt xuất hiện trong danh sách công khai |
| Ngoại lệ | Gói không cho phép đề xuất: 403 kèm lời mời nâng cấp gói. Nội dung chưa duyệt hoặc bị từ chối: không hiển thị với người khác ngoài người gửi và quản trị viên |
| Hậu điều kiện | Người gửi xem được trạng thái các đề xuất của mình |

: Đặc tả ca sử dụng "Đề xuất và duyệt nội dung" {#tbl:c3-uc-de-xuat}


## 3.4. Kiến trúc tổng thể {#sec:c3-kien-truc}

Hệ thống gồm ba dịch vụ ứng dụng và bốn kho dữ liệu, cùng chạy trên một máy chủ bằng Docker Compose ([mục 2.9](#sec:c2-docker)). Ngoài máy chủ có bốn hệ thống bên ngoài: máy chủ chạy mô hình Qwen, SePay, Google và GitHub, máy chủ thư. @fig:c3-kien-truc trình bày các thành phần và đường gọi giữa chúng.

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

**Phân chia truy cập dữ liệu.** Trình duyệt chỉ nói chuyện với Nginx. Máy chủ backend là thành phần duy nhất truy cập MySQL và Redis, và không tự truy hồi điều luật: khi người dùng hỏi, nó gửi câu hỏi cùng lịch sử hội thoại tới `POST /api/v1/rag/chat` của dịch vụ AI. Dịch vụ AI là thành phần duy nhất đọc dữ liệu từ Milvus và Neo4j và gọi máy chủ Qwen; nó không truy cập MySQL. Máy chủ backend cũng mở kết nối tới Milvus và Neo4j, nhưng chỉ để trả lời yêu cầu kiểm tra trạng thái `GET /api/chatbot/health`: kiểm tra collection có tồn tại trong Milvus và chạy một truy vấn thử trên Neo4j. Vì dịch vụ AI không đọc MySQL, nó không biết người hỏi là ai hay còn bao nhiêu token: máy chủ backend kiểm tra hạn mức trước khi gọi và trừ token sau khi nhận câu trả lời ([mục 3.9](#sec:c3-goi)).

**Trang công khai và trang quản trị.** Container ứng dụng web chạy hai máy chủ Nginx dùng chung phần cấu hình chuyển tiếp:

- máy chủ công khai nghe cổng 80 trong container, được ánh xạ ra cổng 8080 của máy chủ. Máy chủ này trả 404 cho trang quản trị `/admin`, cho trang tài liệu API `/api-docs`, và cho các API mà máy chủ backend chỉ cho quản trị viên gọi;
- máy chủ quản trị nghe cổng 8081, chỉ được ánh xạ ra 127.0.0.1:8081. Quản trị viên vào trang này qua đường hầm SSH tới máy chủ.

Danh sách API quản trị bị chặn ở máy chủ công khai được khai báo tay trong `frontend/nginx.conf`, theo các route có guard quản trị trong mã của máy chủ backend; khi thêm route quản trị mới phải cập nhật danh sách này. Lớp chặn ở Nginx không thay cho guard: một yêu cầu tới được API quản trị vẫn phải qua kiểm tra quyền của máy chủ backend ([mục 3.8](#sec:c3-xac-thuc)).

Trừ cổng 8080, mọi cổng khác trong @tbl:c3-thanh-phan chỉ nghe trên 127.0.0.1, nên không truy cập được từ Internet. Các dịch vụ gọi nhau theo tên dịch vụ trong mạng nội bộ của Docker Compose. [MISSING: tên miền của máy chủ thật và nơi kết thúc TLS (Nginx trên máy chủ, reverse proxy khác hay dịch vụ như Cloudflare); README tại c65bc37 cũng để trống mục này]

**Thời gian chờ.** Một câu hỏi có thể đi qua nhiều lần gọi mô hình ngôn ngữ ([mục 3.7](#sec:c3-truy-hoi)), nên thời gian chờ được đặt theo từng chặng:

- Nginx chờ máy chủ backend 30 giây cho các đường dẫn `/api`, 60 giây cho `/hooks`, và 310 giây riêng cho `POST /api/chatbot/message`;
- máy chủ backend chờ dịch vụ AI tối đa 300 giây (biến `AI_SERVICE_TIMEOUT`), quá thời gian thì trả 504;
- dịch vụ AI chờ máy chủ Qwen tối đa 120 giây cho mỗi lần gọi (biến `TUNNEL_TIMEOUT`).

Nginx giữ kết nối hỏi đáp lâu hơn máy chủ backend 10 giây, để lỗi 504 do máy chủ backend trả về tới được trình duyệt thay vì kết nối bị Nginx cắt trước.

**Nạp dữ liệu.** Dịch vụ `rag-ingest` dùng cùng ảnh với dịch vụ AI nhưng thuộc profile `ingest`, nên không chạy cùng `docker compose up`. Nhóm chạy nó bằng tay khi cần nạp lại kho dữ liệu vào Milvus và Neo4j; luồng này được trình bày ở [mục 3.6](#sec:c3-kho).

**Các quyết định kiến trúc.** Kiến trúc trên phản ánh ba quyết định trong nhật ký quyết định của nhóm:

- D-03: dùng MySQL làm cơ sở dữ liệu chính, thay cho SQL Server dùng ở giai đoạn đầu;
- D-04: tách phần RAG thành dịch vụ Python riêng chạy FastAPI, sau một giai đoạn phần này được viết bằng Node.js trong máy chủ backend;
- D-05: truy hồi trên Milvus và lấy ghi chú sửa đổi từ Neo4j.

[MISSING: lý do của nhóm cho D-03, D-04 và D-05, và các phương án đã cân nhắc cho D-05, ví dụ chỉ dùng truy hồi vector hoặc truy hồi từ khóa trên MySQL; xem docs/proposal/decisions.md]

## 3.5. Thiết kế dữ liệu {#sec:c3-du-lieu}

Dữ liệu của hệ thống nằm trong ba kho. MySQL giữ dữ liệu nghiệp vụ: tài khoản, nội dung, hội thoại, gói dịch vụ, đơn thanh toán và khóa API. Milvus giữ kho văn bản pháp luật đã chia đoạn, kèm vector của từng cửa sổ. Neo4j giữ đồ thị văn bản, Điều và ghi chú sửa đổi, đã trình bày ở [mục 2.3](#sec:c2-neo4j). Redis không giữ dữ liệu nghiệp vụ nào ([mục 2.6](#sec:c2-web)).

### 3.5.1. Cơ sở dữ liệu MySQL {#sec:c3-du-lieu-mysql}

**Cách tạo lược đồ.** Lược đồ được tạo theo hai đường:

- khi volume dữ liệu của MySQL còn trống, container MySQL chạy `database/init.sql` rồi sáu tệp trong `database/migrations/` theo thứ tự tên. Volume đã có dữ liệu thì các tệp này không chạy lại; migration còn thiếu phải chạy tay;
- khi máy chủ backend khởi động, một số module tự tạo bảng hoặc cột còn thiếu. Hai bảng `ChatSessions` và `ChatMessages` chỉ được tạo theo đường này. Module gói dịch vụ bổ sung cột cho `UserSubscriptions` và `SubscriptionOrders`, module tin tức bổ sung hai cột cho `News`, module thông tin cá nhân bổ sung sáu cột hồ sơ cho `Users`.

Một số bảng, như `ApiKeys`, `UserSubscriptions` và `SubscriptionPlans`, được khai báo ở cả hai đường.

**Các bảng được dùng.** Hai đường trên khai báo tổng cộng 27 bảng. Các module được nạp vào máy chủ backend dùng 17 bảng, chia theo chức năng trong @tbl:c3-bang-mysql.

| Nhóm chức năng | Bảng |
|---|---|
| Tài khoản và phiên đăng nhập | `Users`, `RevokedSessions` |
| Nội dung | `News`, `LegalDocuments` |
| Dữ liệu cá nhân của người dùng | `UserSavedNews`, `UserNewsHistory`, `UserSavedDocuments`, `UserDocumentHistory` |
| Hội thoại với chatbot | `ChatSessions`, `ChatMessages` |
| Gói dịch vụ và thanh toán | `SubscriptionPlans`, `UserSubscriptions`, `SubscriptionOrders`, `TokenUsageLogs` |
| Khóa API | `Developers`, `ApiKeys`, `ApiKeyLogs` |

: Các bảng MySQL được dùng, theo nhóm chức năng {#tbl:c3-bang-mysql}

@fig:c3-erd-tai-khoan và @fig:c3-erd-goi trình bày các bảng này bằng ký hiệu chân chim. Mỗi hình chỉ ghi khóa và các cột được nhắc tới trong chương; định nghĩa đầy đủ nằm trong các tệp SQL và mã đã nêu. Đường liền chỉ liên kết có ràng buộc khóa ngoại. Đường nét đứt chỉ liên kết qua giá trị của cột, không có ràng buộc trong cơ sở dữ liệu.

![Sơ đồ thực thể liên kết của nhóm tài khoản, nội dung và hội thoại](hinh/out/c3_erd_tai_khoan.svg){#fig:c3-erd-tai-khoan width=15.1cm}

Trong @fig:c3-erd-tai-khoan:

- `Users.password` để trống với tài khoản chỉ đăng nhập bằng Google hoặc GitHub; khi đó `authProvider` và `providerId` cho biết nhà cung cấp và mã tài khoản bên đó.
- `News` và `LegalDocuments` có cột `status` nhận một trong ba giá trị `pending`, `approved`, `rejected`, cùng người gửi `submittedBy` và người duyệt `reviewedBy`. Các cột này phục vụ ca sử dụng đề xuất và duyệt nội dung (@tbl:c3-uc-de-xuat).
- Bốn bảng dữ liệu cá nhân là bảng nối giữa `Users` với `News` hoặc `LegalDocuments`. Mỗi bảng có ràng buộc duy nhất trên cặp người dùng và nội dung, nên một người lưu hoặc xem một nội dung chỉ tạo một dòng; với lịch sử xem, lần xem sau cập nhật cột `viewedAt`.
- Mã của `ChatSessions` là chuỗi UUID do máy chủ backend sinh. Mỗi dòng `ChatMessages` có vai trò người gửi, nội dung, và ba cột do dịch vụ AI trả về cho câu trả lời: các đoạn được trích dẫn (`contextReferences`), cách truy hồi (`retrievalMethod`) và câu hỏi đã viết lại (`rewrittenQuery`).

![Sơ đồ thực thể liên kết của nhóm phiên, khóa API, gói dịch vụ và thanh toán](hinh/out/c3_erd_goi.svg){#fig:c3-erd-goi width=16cm}

Trong @fig:c3-erd-goi:

- `RevokedSessions` có khóa chính là mã phiên `jti` của JWT. Cột `expiresAt` bằng thời điểm hết hạn của token; mỗi lần ghi một phiên bị thu hồi, máy chủ backend xóa tối đa 1.000 dòng đã quá `expiresAt`.
- Mỗi người dùng có nhiều nhất một dòng `UserSubscriptions`, vì `userId` là duy nhất. Cột `plan` chứa mã gói, khớp với `SubscriptionPlans.code`. Các cột về token và chu kỳ được trình bày ở [mục 3.9](#sec:c3-goi).
- `SubscriptionOrders.paymentStatus` nhận một trong bốn giá trị `pending`, `completed`, `cancelled`, `voided`. Cột `sepayTransactionId` có ràng buộc duy nhất, nên một giao dịch SePay gắn với nhiều nhất một đơn.
- `TokenUsageLogs` ghi số token của từng câu trả lời và số dư trước, sau khi trừ.
- Khóa API thuộc một nhà phát triển (`ApiKeys.developerId`), và nhà phát triển thuộc một tài khoản (`Developers.userId`). Bảng `ApiKeys` chỉ lưu tiền tố và giá trị băm của khóa ([mục 2.7](#sec:c2-bao-mat)).

**Ràng buộc khóa ngoại.** Ràng buộc khóa ngoại chỉ có ở bảy bảng: bốn bảng dữ liệu cá nhân, `SubscriptionOrders`, `TokenUsageLogs` và `Developers`; tất cả đều xóa theo khi dòng được tham chiếu bị xóa. Khi quản trị viên xóa một tài khoản, máy chủ backend chỉ xóa dòng trong `Users`. Các dòng của tài khoản đó trong bảy bảng trên bị xóa theo, còn các dòng trong `ChatSessions`, `ChatMessages`, `UserSubscriptions`, `RevokedSessions` và `ApiKeys` vẫn nằm lại. Khóa API còn lại không dùng được nữa, vì khi xác thực khóa, máy chủ backend đòi hỏi nhà phát triển và tài khoản sở hữu đều còn tồn tại.

**Các bảng không được dùng.** Mười bảng còn lại không được module nào đang nạp đọc hay ghi:

- `Appointments`, của tính năng đặt lịch tư vấn nằm ngoài phạm vi ([mục 3.1](#sec:c3-tac-nhan));
- `UserDailyUsage`;
- tám bảng mô tả cấu trúc văn bản pháp luật trong MySQL: `Documents`, `Chapters`, `Sections`, `Articles`, `Clauses`, `Points`, `LegalUnits` và `LegalChunks`. Trong kho mã, chỉ có một script nạp dữ liệu chạy riêng của máy chủ backend ghi vào `LegalChunks`; bảy bảng kia chỉ được tạo, không có mã nào ghi vào. Văn bản pháp luật mà chatbot dùng được lấy từ Milvus và Neo4j.

### 3.5.2. Collection Milvus {#sec:c3-du-lieu-milvus}

Mỗi dòng của collection là một cửa sổ của một đoạn văn bản. Cách chia văn bản thành đoạn và đoạn thành cửa sổ được trình bày ở [mục 3.6](#sec:c3-kho). @tbl:c3-milvus liệt kê các trường theo nhóm.

| Nhóm | Trường | Kiểu |
|---|---|---|
| Khóa | `id` | INT64, tự sinh |
| Văn bản | `document_id`, `document_type`, `document_number`, `document_label`, `document_title`, `issuing_authority`, `effective_date`, `legal_status` | VARCHAR |
| Vị trí trong văn bản | `chapter`, `article_no`, `article_key`, `article_title`, `article_source_doc`, `clause_id`, `clause_key`, `citation` | VARCHAR |
| | `position` | INT64 |
| Đoạn | `chunk_id`, `text` | VARCHAR |
| Cửa sổ | `window_index`, `window_count` | INT64 |
| | `window_text` | VARCHAR |
| Vector | `vector` | FLOAT_VECTOR, số chiều bằng số chiều của mô hình embedding |

: Các trường của collection Milvus {#tbl:c3-milvus}

Các trường của đoạn được chép vào mọi cửa sổ của đoạn đó. Khi khởi động, dịch vụ AI đọc các dòng có `window_index` bằng 0, mỗi đoạn một dòng, để dựng kho đoạn trong bộ nhớ dùng cho truy hồi theo từ khóa ([mục 3.7](#sec:c3-truy-hoi)). Vì vậy Milvus là nơi duy nhất dịch vụ AI lấy văn bản của đoạn, cho cả truy hồi vector lẫn truy hồi theo từ khóa.

Phần mô tả của collection chứa một bản kê (manifest) dạng JSON, ghi tên lược đồ `rag_corpus_v3`, tên mô hình embedding, số đoạn, số cửa sổ và mã băm SHA-256 của danh sách văn bản và đoạn trong kho dữ liệu. Dịch vụ AI từ chối dùng collection trong bốn trường hợp: thiếu trường so với @tbl:c3-milvus; lược đồ trong bản kê khác `rag_corpus_v3`; mô hình embedding trong bản kê khác mô hình đang chạy; số dòng có `window_index` bằng 0 khác số đoạn trong bản kê, tức dữ liệu nạp dở dang. Khi đó dịch vụ AI ghi lý do và báo kho chưa sẵn sàng, thay vì trả lời bằng một kho sai.

## 3.6. Kho dữ liệu pháp luật và luồng nạp {#sec:c3-kho}

Kho dữ liệu pháp luật là một tệp JSON duy nhất, `ai-engine/corpus/rag_corpus.json`, theo lược đồ `rag_corpus_v3`. Tệp có dung lượng khoảng 5,3 MB, nằm trong git và được đóng vào image của dịch vụ AI. Khi trả lời câu hỏi, dịch vụ AI không đọc tệp này mà đọc Milvus và Neo4j ([mục 3.5.2](#sec:c3-du-lieu-milvus)); tệp kho là đầu vào của bước nạp dữ liệu. Cách lưu kho này là quyết định D-26 trong nhật ký quyết định. [MISSING: nhóm xác nhận D-26 (kho là tệp JSON trong git, không lưu vào MySQL) và nêu lý do]

**Dữ liệu nguồn.** Kho được dựng từ tệp nén `ai-engine/data_RAG_new.zip`, gồm hai thư mục:

- `raw_crawled`: toàn văn 28 văn bản dạng Markdown;
- `processed`: thông tin của cả 29 văn bản (số hiệu, tên, cơ quan ban hành, ngày ban hành, hiệu lực, văn bản bị sửa đổi), nội dung Luật Lâm nghiệp bản hợp nhất, và một số bản ghi mẫu cho 28 văn bản còn lại.

Ngoài ra, ghi chú lịch sử sửa đổi của Luật Lâm nghiệp nằm trong tệp `ai-engine/scripts/luatlamnghiep_2026.json`.

Nội dung của 28 văn bản được lấy từ bản toàn văn trong `raw_crawled`. Nội dung Luật Lâm nghiệp được lấy từ `processed`, vì bản thô của luật này là bản gốc năm 2017, chưa hợp nhất các lần sửa đổi. Các bản ghi mẫu trong `processed` không được đưa vào kho, chỉ dùng để đối chiếu với kết quả tách bản thô. Quy tắc chọn nguồn này là quyết định D-27. [MISSING: nhóm xác nhận D-27 và nêu lý do]

**Đơn vị đoạn.** Mỗi đoạn trong kho là một Khoản của một Điều:

- Khoản được nhận ra là đoạn văn mở đầu bằng "N." với N tăng dần từ 1 và không nằm trong ngoặc kép. Điều kiện ngoặc kép loại trừ các Khoản được trích lại trong nội dung sửa đổi của văn bản khác.
- Phần trước Khoản 1 của một Điều thành một đoạn riêng, gọi là phần dẫn. Điều không có Khoản thì cả nội dung là phần dẫn.
- Khoản dài hơn 3.000 ký tự được chia thành các phần khoảng 1.800 ký tự. Chỗ cắt được chọn theo thứ tự ưu tiên: trước một Điều được trích, trước một mục đánh số, trước một điểm, rồi giữa hai đoạn văn. Từ phần thứ hai trở đi, mỗi phần lặp lại câu dẫn của Khoản, rút gọn còn khoảng 300 ký tự nếu câu dẫn dài hơn.

Mỗi đoạn có mã ổn định ghép từ mã văn bản, số Điều và Khoản, ví dụ `luat_16_2017_qh14::D2::K4` cho Khoản 4 Điều 2 của Luật Lâm nghiệp, hay `...::K7.p2` cho phần thứ hai của một Khoản dài. Văn bản nào không tách được thành dãy Điều liên tục 1, 2, 3, ... thì bước dựng kho dừng với lỗi.

**Kết quả dựng kho.** Báo cáo của lần dựng kho được ghi ngay trong tệp kho. @tbl:c3-kho tóm tắt các con số chính.

| Chỉ số | Giá trị |
|---|---|
| Số văn bản | 29 |
| Số Điều | 1.065 |
| Số đoạn | 4.787, gồm 422 đoạn của Luật Lâm nghiệp và 4.365 đoạn của 28 văn bản khác |
| Số Khoản dài được chia | 55 Khoản, thành 279 phần |
| Số đoạn của Luật Lâm nghiệp có ghi chú sửa đổi | 56 |
| Độ dài nội dung một đoạn | trung vị 292 ký tự, lớn nhất 2.978 ký tự |

: Kết quả dựng kho dữ liệu pháp luật (báo cáo trong tệp kho, lần dựng ngày 05/12/2026) {#tbl:c3-kho}

Khi dựng kho, bộ dựng cũng sửa các lỗi đã biết của bản hợp nhất trong `processed`: tách một Điều của luật khác bị dính vào Khoản trước, cập nhật 8 tiêu đề Điều đã bị đổi tên theo văn bản sửa đổi, và khôi phục 28 chỗ số hiệu luật được dẫn trong bản hợp nhất bị mất số khóa Quốc hội ở cuối, ví dụ "11/2012/QH" thay vì "11/2012/QH13". Khi đối chiếu, 14 bản ghi mẫu của `processed` không có trong bản thô đã tách. Báo cáo ghi rằng các trường hợp đã kiểm tra đều do bản ghi mẫu sai, và kho dùng câu chữ của bản thô. [MISSING: nhóm xác nhận đã kiểm tra 14 trường hợp này, hoặc nêu số trường hợp đã kiểm tra]

**Luồng nạp.** @fig:c3-nap-du-lieu trình bày luồng từ dữ liệu nguồn tới khi dịch vụ AI dùng được kho. Script `ai-engine/scripts/rag_pipeline.py` chia luồng thành các bước; bước nào lỗi thì dừng và thoát với mã khác 0, không bỏ qua bước nào.

![Biểu đồ hoạt động dựng và nạp kho dữ liệu pháp luật](hinh/out/c3_nap_du_lieu.svg){#fig:c3-nap-du-lieu width=16cm}

Luồng có hai phần, chạy ở hai nơi:

- **Dựng kho**, trên máy phát triển, chỉ khi dữ liệu nguồn thay đổi. Bước `build` tạo lại tệp kho rồi kiểm tra: lược đồ, trường bắt buộc, mã đoạn trùng hoặc không khớp khóa, đoạn trỏ tới văn bản không tồn tại, vị trí trùng trong một văn bản, và giới hạn độ dài trường của Milvus. Kho không hợp lệ thì tệp không được ghi.
- **Nạp kho**, trên máy chủ, bằng dịch vụ `rag-ingest` với lệnh `docker compose --profile ingest run --rm rag-ingest ingest`. Bước `validate` đọc lại tệp kho có sẵn trong image và kiểm tra mã băm. Bước `milvus` chia mỗi đoạn thành các cửa sổ vừa giới hạn đầu vào của mô hình embedding ([mục 2.2](#sec:c2-vector)), nhúng từng cửa sổ, nạp vào collection và ghi bản kê vào mô tả collection. Bước `neo4j` nạp đồ thị theo lược đồ ở [mục 2.3](#sec:c2-neo4j).

Collection Milvus hoặc đồ thị Neo4j đã có dữ liệu thì bước tương ứng dừng với lỗi, trừ khi chạy kèm tùy chọn `--recreate` để xóa và nạp lại. Sau khi nạp lại, dịch vụ AI phải được khởi động lại để dựng lại kho đoạn trong bộ nhớ từ collection mới. [MISSING: số cửa sổ đã nạp vào Milvus trên máy chủ, đọc từ bản kê của collection]

## 3.7. Truy hồi lai và điều phối đa tác tử {#sec:c3-truy-hoi}

Mục này trình bày đường đi của một câu hỏi: từ máy chủ backend sang dịch vụ AI, qua đồ thị tác tử, tới khi câu trả lời được lưu và trừ token. Cách tính điểm truy hồi và các tham số đã được trình bày ở [mục 2.2](#sec:c2-vector), chế độ suy nghĩ của mô hình ở [mục 2.4](#sec:c2-llm).

### 3.7.1. Một lượt hỏi đáp {#sec:c3-luot-hoi-dap}

@fig:c3-tuan-tu-hoi-dap trình bày một lượt hỏi đáp thành công, với trình duyệt là bên gửi; yêu cầu bằng khóa API đi theo cùng luồng.

![Biểu đồ tuần tự một lượt hỏi đáp với chatbot](hinh/out/c3_tuan_tu_hoi_dap.svg){#fig:c3-tuan-tu-hoi-dap width=16cm}

Máy chủ backend làm bốn việc theo thứ tự:

1. Kiểm tra số dư token của người hỏi ([mục 3.9](#sec:c3-goi)). Thiếu thì trả 429 và dừng.
2. Lưu câu hỏi vào phiên, rồi đọc 10 tin nhắn gần nhất trước câu hỏi làm lịch sử hội thoại.
3. Gọi `POST /api/v1/rag/chat` của dịch vụ AI, gửi câu hỏi, mã phiên, lịch sử và hạng gói. Hạng gói là `paid` khi người hỏi là quản trị viên hoặc mã gói chứa một trong các chuỗi `plus`, `pro`, `max`, `enterprise`, `unlimited`, `paid`; ngược lại là `free`. Với bốn gói đang có, mọi gói trừ `free` đều thuộc hạng `paid`.
4. Kiểm tra phản hồi của dịch vụ AI, rồi lưu câu trả lời và trừ token trong cùng một transaction.

Phản hồi của dịch vụ AI gồm câu trả lời, ngữ cảnh đã dùng, danh sách trích dẫn, câu hỏi đã viết lại, tên mô hình và số token. Máy chủ backend chỉ chấp nhận phản hồi có câu trả lời khác rỗng, có tên mô hình và có tổng số token lớn hơn 0, vì token được trừ theo đúng số máy chủ mô hình báo về, không ước lượng.

### 3.7.2. Đồ thị tác tử {#sec:c3-do-thi-tac-tu}

Trong dịch vụ AI, câu hỏi đi qua đồ thị LangGraph bảy nút ở @fig:c3-do-thi-tac-tu.

![Biểu đồ hoạt động của đồ thị tác tử trong dịch vụ AI](hinh/out/c3_do_thi_tac_tu.svg){#fig:c3-do-thi-tac-tu width=16cm}

Các nút làm việc như sau:

- **Tác tử định tuyến** quyết định câu hỏi đi nhánh pháp lý hay nhánh trò chuyện. Câu chứa một trong sáu cụm chào hỏi cố định, như "xin chào" hay "bạn là ai", đi nhánh trò chuyện mà không gọi mô hình. Với các câu khác, gói `free` luôn đi nhánh pháp lý, còn gói trả phí gọi mô hình để phân loại.
- **Tác tử viết lại câu hỏi** chỉ gọi mô hình ở gói trả phí và khi có lịch sử hội thoại. Nó đọc 6 tin nhắn gần nhất và viết câu hỏi mới thành một câu tự đủ nghĩa, ví dụ thay "quy định trên" bằng tên quy định đã nói tới. Trước khi tìm kiếm, dòng `[Chế độ yêu cầu: ...]` mà giao diện gắn vào câu hỏi bị bỏ đi.
- **Bước truy hồi lai** không gọi mô hình. Nó lấy 40 cửa sổ gần nhất từ Milvus và 40 đoạn có điểm BM25 cao nhất, hợp nhất thứ hạng bằng RRF, xếp Điều được nêu đích danh lên trước, lọc theo ngưỡng bằng chứng và giữ 5 đoạn cho gói `free` hoặc 8 đoạn cho gói trả phí. Sau đó nó lấy ghi chú sửa đổi trong Neo4j của các Điều chứa những đoạn đã giữ, và ghép thành ngữ cảnh: mỗi đoạn có dòng tiêu đề gồm văn bản, Chương và Điều, rồi đến nội dung Khoản, ghi chú sửa đổi đặt sau Điều tương ứng.
- **Bước phân tích ngữ cảnh** không gọi mô hình. Nó chuyển ngữ cảnh sang bước sau và bật chế độ suy nghĩ khi câu hỏi khớp một trong các mẫu đã nêu ở [mục 2.4](#sec:c2-llm).
- **Tác tử tổng hợp** gọi mô hình với ngữ cảnh, câu hỏi, câu hỏi đã viết lại và 4 tin nhắn gần nhất. Lời nhắc hệ thống yêu cầu trích dẫn số Điều, Khoản và tên văn bản, đối chiếu quy định gốc với quy định sau sửa đổi khi có ghi chú sửa đổi, và chỉ dùng dữ liệu trong ngữ cảnh. Lịch sử hội thoại chỉ dùng để hiểu câu hỏi, không làm căn cứ pháp lý. Nếu ngữ cảnh rỗng, tác tử trả câu cố định "Hệ thống không tìm thấy điều khoản luật liên quan trong cơ sở dữ liệu để trả lời câu hỏi này." mà không gọi mô hình.
- **Tác tử kiểm duyệt** chỉ gọi mô hình ở gói trả phí, ở vòng tổng hợp đầu và khi ngữ cảnh khác rỗng. Nó đối chiếu bản nháp với ngữ cảnh và trả về một đối tượng JSON gồm kết luận đạt hay không và góp ý. Bản nháp không đạt thì quay lại tác tử tổng hợp kèm góp ý; vòng thứ hai là vòng cuối, không kiểm duyệt nữa. Kết quả kiểm duyệt không phải JSON hợp lệ thì bản nháp được giữ.
- **Tác tử trò chuyện** gọi mô hình để trả lời lời chào và giới thiệu chức năng tra cứu, không truy hồi.

Mỗi tin nhắn lịch sử đưa cho tác tử được cắt còn tối đa 1.200 ký tự. Đồ thị không dùng bộ lưu trạng thái, nên mỗi lượt bắt đầu từ trạng thái rỗng cùng lịch sử do máy chủ backend gửi.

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

Lời gọi tổng hợp được sinh tối đa 2.048 token, các lời gọi còn lại tối đa 512 token. Với gói trả phí, năm lần gọi mô hình, mỗi lần chờ tối đa 120 giây, có thể vượt thời gian chờ 300 giây của máy chủ backend ([mục 3.4](#sec:c3-kien-truc)); khi đó máy chủ backend trả 504.

[MISSING: nhóm xác nhận và nêu lý do cho các quyết định về đồ thị tác tử: D-10 (giữ kiến trúc đa tác tử), D-11 (gói `free` chỉ một lượt sinh, không viết lại, không kiểm duyệt), D-20 (tác tử tổng hợp nhận 4 tin nhắn gần nhất), D-21 (bỏ dòng chế độ yêu cầu khi tìm kiếm); xem docs/proposal/decisions.md]

### 3.7.3. Xử lý lỗi {#sec:c3-loi-hoi-dap}

Hệ thống không có đường trả lời dự phòng: khi một bước lỗi, lượt hỏi đáp thất bại và người dùng nhận mã lỗi, không nhận câu trả lời sinh ra mà không có ngữ cảnh. @tbl:c3-loi-hoi-dap liệt kê các trường hợp.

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

[MISSING: mã tại c65bc37 có một trường hợp lệch với thiết kế: với gói `free`, câu hỏi không có đoạn nào đạt ngưỡng bằng chứng đi qua đồ thị mà không gọi mô hình lần nào, nên tổng số token bằng 0 và máy chủ backend trả 502 thay vì câu "không tìm thấy"; nhóm sửa mã trước khi gắn thẻ, hoặc mô tả hành vi này ở Chương 4 và Chương 5]

## 3.8. Xác thực, phân quyền và thu hồi phiên {#sec:c3-xac-thuc}

Các cơ chế mật mã của phần này, gồm JWT, OAuth 2.0, PBKDF2 và cách lưu khóa API, đã được trình bày ở [mục 2.7](#sec:c2-bao-mat). Mục này trình bày cách máy chủ backend dùng chúng để quyết định ai được gọi endpoint nào.

### 3.8.1. Guard và phân quyền {#sec:c3-guard}

Mỗi endpoint cần xác thực được gắn một guard của NestJS. Guard đọc JWT từ tiêu đề `Authorization: Bearer` hoặc, nếu không có, từ cookie `fl_jwt`; đọc khóa API từ tiêu đề `X-API-Key` hoặc `Authorization: Bearer flapikey-...`. @tbl:c3-guard liệt kê sáu guard đang được dùng.

| Guard | Nhận | Kiểm tra | Số endpoint |
|---|---|---|---|
| `JwtAuthGuard` | JWT | Phiên chưa bị thu hồi; tài khoản còn trong bảng `Users`, thông tin người dùng đọc lại từ cơ sở dữ liệu | 25 |
| `UserAuthGuard` | JWT; khóa API bị từ chối với mã 403 | Phiên chưa bị thu hồi; thông tin người dùng lấy từ nội dung JWT | 9 |
| `ChatbotAuthGuard` | JWT hoặc khóa API | Như `UserAuthGuard`; với khóa API: khóa còn hạn, chưa bị thu hồi, nhà phát triển và tài khoản sở hữu còn tồn tại | 5 |
| `OptionalUserAuthGuard` | Không bắt buộc; khóa API bị từ chối với mã 403 | JWT hợp lệ và chưa bị thu hồi thì gắn người dùng, ngược lại coi như khách | 3 |
| `OptionalChatbotAuthGuard` | Không bắt buộc; nhận cả khóa API | Như `OptionalUserAuthGuard` | 1 |
| `AdminAuthGuard` | JWT; không bao giờ nhận khóa API | Mã người dùng bằng `ADMIN_USER_ID` và vai trò `admin`, kiểm tra cả trong JWT lẫn trong bảng `Users` | 19 |

: Các guard của máy chủ backend {#tbl:c3-guard}

Ở module khóa API, `JwtAuthGuard` được gắn cho cả controller, nên áp cho cả năm endpoint; endpoint tạo khóa còn có thêm `AdminAuthGuard`. 23 endpoint còn lại không gắn guard; danh sách đầy đủ nằm ở [Phụ lục A](#sec:pl-api).

Từ @tbl:c3-guard có ba điểm thiết kế:

- Khóa API chỉ dùng được cho chatbot. Gửi khóa API tới endpoint khác bị từ chối với mã 403, kể cả khi khóa hợp lệ, thay vì bị coi như khách. Yêu cầu bằng khóa API mang quyền của tài khoản sở hữu khóa nhưng không bao giờ mang quyền quản trị.
- Quản trị viên là một tài khoản duy nhất, cố định bằng biến môi trường. Phiên hợp lệ của người khác gọi endpoint quản trị nhận 403, còn thiếu cấu hình `ADMIN_USER_ID` thì mọi endpoint quản trị bị từ chối.
- `UserAuthGuard` và `ChatbotAuthGuard` dùng nội dung JWT mà không tra bảng `Users`. Vì vậy với một tài khoản đã bị xóa, JWT còn hạn vẫn qua được hai guard này, tới khi token hết hạn.

Bộ lọc ở Nginx ([mục 3.4](#sec:c3-kien-truc)) là lớp chặn thêm phía trước: API quản trị không tới được máy chủ backend từ cổng công khai.

### 3.8.2. Phiên đăng nhập và thu hồi {#sec:c3-thu-hoi}

Khi đăng nhập thành công, máy chủ backend phát hành JWT mang mã phiên `jti` và đặt vào cookie `fl_jwt`. Cookie có thuộc tính HttpOnly, nên mã JavaScript trên trang không đọc được, và SameSite=Strict, nên trình duyệt không gửi cookie kèm yêu cầu khởi phát từ trang web khác. Thuộc tính Secure được bật khi biến `NODE_ENV` là `production`, giá trị đặt sẵn trong image của máy chủ backend; khi đó trình duyệt chỉ gửi cookie qua HTTPS. Điều này đòi hỏi bản triển khai có HTTPS ở phía trước Nginx, nơi chưa được xác định ở [mục 3.4](#sec:c3-kien-truc).

Thu hồi phiên theo quyết định D-25:

- Khi đăng xuất, máy chủ backend ghi `jti` của token trong cookie và trong tiêu đề `Authorization`, nếu có, vào bảng `RevokedSessions` cùng thời điểm hết hạn của token, rồi mới xóa cookie. Không ghi được thì trả 500 và giữ nguyên cookie, để người dùng biết phiên chưa được đăng xuất.
- Mọi guard nhận JWT đều tra `RevokedSessions` sau khi kiểm tra chữ ký và hạn dùng. Không tra được, ví dụ khi mất kết nối cơ sở dữ liệu, thì yêu cầu bị từ chối thay vì cho qua.
- Token không mang `jti` hợp lệ, gồm các token cấp trước khi có cơ chế thu hồi, bị từ chối; người dùng chỉ cần đăng nhập lại một lần.

[MISSING: nhóm xác nhận D-25 và nêu lý do chọn bảng MySQL thay vì Redis cho danh sách thu hồi]

### 3.8.3. Mã xác minh, giới hạn đăng nhập và OAuth {#sec:c3-otp}

**Mã xác minh qua email.** Ba luồng đăng ký, quên mật khẩu và đổi email dùng chung một kho mã xác minh với các quy tắc:

- mã gồm 6 chữ số, sinh bằng bộ sinh số ngẫu nhiên an toàn mật mã, có hiệu lực 10 phút;
- mỗi lượt xác minh được nhập sai tối đa 10 lần; lần sai thứ 10 hủy mã và trả 429, người dùng phải bắt đầu lượt mới;
- gửi lại mã trong cùng lượt thì đổi mã nhưng giữ bộ đếm số lần sai; hai lần phát mã cho cùng một đối tượng cách nhau ít nhất 60 giây;
- mỗi địa chỉ email nhận tối đa 5 mã trong 24 giờ cho mỗi luồng; lần gửi thư thất bại không bị tính;
- mã được so sánh bằng phép so sánh thời gian hằng `crypto.timingSafeEqual`, để thời gian phản hồi không lộ mã đúng tới đâu.

**Giới hạn đăng nhập sai.** Bộ đếm đăng nhập sai có hai mức: 5 lần sai cho một cặp tài khoản và địa chỉ IP, và 20 lần sai cho một địa chỉ IP, trong cửa sổ 15 phút. Vượt một trong hai mức thì yêu cầu đăng nhập bị từ chối với mã 429 kèm thời gian chờ, kể cả khi mật khẩu đúng. Địa chỉ IP được lấy từ phần tử cuối của tiêu đề `X-Forwarded-For` do Nginx nối vào, nên người dùng không giả được địa chỉ bằng cách tự gửi tiêu đề này. Cách lấy địa chỉ này giả định máy chủ backend đứng sau đúng một proxy là Nginx. Nếu đặt thêm một proxy trước Nginx, ví dụ để kết thúc TLS, phần tử cuối sẽ là địa chỉ của proxy đó, mọi người dùng chung một địa chỉ, và cấu hình này phải được xem lại.

Mã xác minh và bộ đếm đăng nhập sai đều nằm trong bộ nhớ của tiến trình máy chủ backend. Thiết kế này đúng khi chỉ chạy một bản máy chủ backend, như cấu hình Docker Compose hiện tại; khởi động lại máy chủ backend thì mất cả mã lẫn bộ đếm.

**OAuth.** Khi bắt đầu đăng nhập bằng Google hoặc GitHub, máy chủ backend sinh giá trị `state` gồm 32 byte ngẫu nhiên, lưu vào cookie HttpOnly SameSite=Lax có hiệu lực 10 phút cùng tên nhà cung cấp, rồi chuyển trình duyệt sang nhà cung cấp. Ở bước nhà cung cấp chuyển về, máy chủ backend so `state` nhận được với cookie trước mọi bước khác và xóa cookie ngay, nên mỗi `state` chỉ dùng một lần. Không khớp thì dừng trước khi đổi mã ủy quyền lấy thông tin tài khoản. Cookie này dùng SameSite=Lax thay vì Strict vì yêu cầu quay về đến từ trang của nhà cung cấp; với Strict, trình duyệt sẽ không gửi cookie kèm yêu cầu đó.

## 3.9. Gói dịch vụ, hạn mức token và thanh toán {#sec:c3-goi}

### 3.9.1. Gói dịch vụ và hạn mức token {#sec:c3-han-muc}

Mỗi gói dịch vụ là một dòng của bảng `SubscriptionPlans`. Migration khởi tạo bốn gói trong @tbl:c3-goi; các giá trị này là giá trị ban đầu và nằm trong cơ sở dữ liệu, không nằm trong mã.

| Mã gói | Giá mỗi tháng (đồng) | Hạn mức token mỗi ngày | Được đề xuất nội dung |
|---|---|---|---|
| `free` | 0 | 10.000 | Không |
| `plus` | 49.000 | 100.000 | Không |
| `pro` | 149.000 | 500.000 | Có |
| `max` | 299.000 | 2.000.000 | Có |

: Các gói dịch vụ khởi tạo {#tbl:c3-goi}

Cả bốn gói có mức tối thiểu để hỏi (`minTokenAsk`) là 50 token. Hạn mức được tính theo ngày UTC:

- **Đặt lại hằng ngày.** Khi đọc gói của người dùng, nếu ngày UTC đã đổi so với lần đặt lại trước, máy chủ backend đặt số dư về đúng hạn mức ngày của gói. Token còn thừa không được cộng dồn sang ngày sau.
- **Chặn trước khi hỏi.** Số dư nhỏ hơn mức tối thiểu thì câu hỏi bị từ chối với mã 429 trước khi gọi dịch vụ AI.
- **Trừ sau khi trả lời.** Số token bị trừ bằng tổng số token mà máy chủ mô hình báo cho cả lượt hỏi, gồm mọi lần gọi mô hình của đồ thị tác tử (@tbl:c3-free-tra-phi). Câu trả lời tốn nhiều hơn số dư thì số dư về 0, câu trả lời vẫn được trả kèm thông báo hết token. Bảng `TokenUsageLogs` vẫn ghi số token mô hình báo, kèm số dư trước và sau.
- **Trừ đồng thời.** Dòng `UserSubscriptions` của người dùng được khóa bằng `SELECT ... FOR UPDATE` khi trừ, nên các câu hỏi song song của cùng một người được trừ lần lượt. Trừ token và lưu câu trả lời nằm trong cùng một transaction ([mục 3.7.1](#sec:c3-luot-hoi-dap)).
- **Quản trị viên** không bị kiểm tra số dư và không bị trừ token, nhưng lượt hỏi vẫn được ghi vào `TokenUsageLogs`.

**Chu kỳ gói.** Gói trả phí có chu kỳ 30 ngày. Khi chu kỳ hết, gói trở về `free`, trừ trường hợp gói cũ được bảo lưu còn hạn như mô tả dưới đây. Gói có hai đường kích hoạt:

- **Kích hoạt trực tiếp**, qua `POST /api/subscription/upgrade`, dành cho gói giá 0 đồng và cho quản trị viên. Đường này chỉ cho nâng lên gói cao hơn theo thứ tự `free`, `plus`, `pro`, `max`; mua trùng hoặc hạ cấp khi gói hiện tại còn chu kỳ bị từ chối. Khi nâng cấp, gói cũ còn hạn được bảo lưu trong hai cột `upgradedFromPlan` và `oldPlanExpiresAt`, và được dùng lại nếu gói mới hết chu kỳ trước. Hạn chu kỳ là 00:00 UTC của ngày thứ 30 kể từ ngày kích hoạt.
- **Kích hoạt qua thanh toán**, khi SePay báo đơn đã được trả tiền ([mục 3.9.2](#sec:c3-thanh-toan)). Đường này đổi gói theo đơn, đặt hạn chu kỳ đúng 30 ngày kể từ thời điểm kích hoạt, và cộng hạn mức ngày của gói mới vào số dư hiện tại.

Hai đường kích hoạt ở mã c65bc37 khác nhau ở ba điểm: cách tính hạn chu kỳ, việc bảo lưu gói cũ, và việc kiểm tra thứ bậc gói. Kiểm tra chỉ cho nâng cấp không chạy ở đường thanh toán phía máy chủ backend; trang bảng giá của ứng dụng web khóa nút mua gói thấp hơn gói hiện tại, nhưng một yêu cầu gọi thẳng `POST /api/payment/checkout` vẫn tạo được đơn cho gói thấp hơn. [MISSING: nhóm quyết định hai đường kích hoạt có cần thống nhất không; nếu sửa mã thì sửa trước khi gắn thẻ]

### 3.9.2. Thanh toán qua SePay {#sec:c3-thanh-toan}

@fig:c3-tuan-tu-thanh-toan trình bày luồng mua một gói trả phí.

![Biểu đồ tuần tự mua gói trả phí qua SePay](hinh/out/c3_tuan_tu_thanh_toan.svg){#fig:c3-tuan-tu-thanh-toan width=16cm}

**Tạo đơn.** Máy chủ backend tạo đơn ở trạng thái `pending` với mã đơn mới, rồi dùng thư viện của SePay tạo các trường biểu mẫu thanh toán đã ký ([mục 2.8](#sec:c2-sepay)). Phương thức thanh toán cố định là chuyển khoản ngân hàng qua mã VietQR, số tiền gửi sang cổng được làm tròn tới đồng. Địa chỉ quay về sau thanh toán chỉ được lấy từ `FRONTEND_URL` hoặc danh sách `CORS_ORIGINS`, nên không ai chuyển được người dùng sang một trang khác sau khi trả tiền. Thiếu cấu hình SePay thì máy chủ backend báo lỗi nêu tên biến thiếu trước khi tạo đơn, để không sinh đơn `pending` không bao giờ được thanh toán.

**Nhận thông báo thanh toán.** SePay gọi `POST /hooks/sepay-payment` qua Nginx. Máy chủ backend xử lý như sau:

1. So tiêu đề `X-Secret-Key` với khóa bí mật cấu hình trên máy chủ, sau khi băm cả hai bằng SHA-256, bằng phép so sánh thời gian hằng. Sai hoặc thiếu thì trả 401 mà không đọc nội dung thông báo.
2. Với thông báo `ORDER_PAID`: trong một transaction, khóa dòng đơn, kiểm tra số tiền và loại tiền SePay báo khớp với đơn, đánh dấu đơn `completed`, ghi mã giao dịch SePay vào đơn, rồi cập nhật gói và token của người dùng. Một bước lỗi thì cả transaction bị hủy, và lần SePay gửi lại thông báo vẫn kích hoạt được đơn.
3. Với thông báo `TRANSACTION_VOID`: đơn còn `pending` chuyển sang `cancelled`, và thông báo `ORDER_PAID` của chính giao dịch đó đến sau sẽ không kích hoạt đơn. Đơn đã `completed` bằng giao dịch bị hủy chuyển sang `voided`; gói đã kích hoạt được giữ lại cho tới khi quản trị viên xử lý, vì số dư trước khi kích hoạt không còn được lưu để khôi phục và token có thể đã được dùng.
4. Loại thông báo khác được nhận với mã 200 nhưng không xử lý.

@tbl:c3-ipn liệt kê cách máy chủ backend phản hồi các tình huống bất thường.

| Tình huống | Phản hồi | Kết quả |
|---|---|---|
| Thiếu hoặc sai `X-Secret-Key` | 401 | Không đọc nội dung thông báo |
| Số tiền hoặc loại tiền không khớp đơn | 409 | Đơn không được kích hoạt, ghi nhật ký để đối soát |
| Mã giao dịch đã gắn với một đơn khác | 409 | Không kích hoạt, ghi nhật ký |
| SePay gửi lại thông báo cho đơn đã kích hoạt | 200 | Không cộng token lần nữa |
| Không tìm thấy đơn | 404 | Không xử lý |
| Thiếu cấu hình khóa bí mật trên máy chủ | 503 | Không xử lý |

: Phản hồi của máy chủ backend với thông báo thanh toán bất thường {#tbl:c3-ipn}

Thông báo thanh toán và việc SePay chuyển trình duyệt về trang kết quả là hai sự kiện độc lập, có thể đến theo thứ tự bất kỳ. Vì vậy trang kết quả không dựa vào tham số trạng thái trên địa chỉ trả về mà đọc trạng thái đơn từ máy chủ backend, và đọc lại định kỳ khi đơn còn `pending`; chỉ chủ đơn hoặc quản trị viên đọc được đơn. [MISSING: nhóm xác nhận lý do chọn SePay (D-14)]

## 3.10. Thiết kế API {#sec:c3-api}

### 3.10.1. API của máy chủ backend {#sec:c3-api-backend}

Máy chủ backend cung cấp 84 endpoint theo kiểu REST, trả dữ liệu JSON. Trừ hai endpoint kiểm tra trạng thái và endpoint nhận thông báo của SePay dưới `/hooks`, mọi endpoint có tiền tố `/api`. @tbl:c3-api tóm tắt số endpoint theo module và theo mức truy cập; danh sách đầy đủ nằm ở [Phụ lục A](#sec:pl-api).

| Module | Tiền tố | Số endpoint | Công khai | Không bắt buộc đăng nhập | Cần đăng nhập | Chỉ quản trị viên |
|---|---|---|---|---|---|---|
| Kiểm tra trạng thái | `/`, `/health` | 2 | 2 | | | |
| Xác thực | `/api/auth` | 8 | 8 | | | |
| Tài khoản | `/api/user` | 13 | 8 | | | 5 |
| Thông tin cá nhân | `/api/user-info` | 20 | | | 20 | |
| Tin tức | `/api/news` | 11 | 1 | 1 | 2 | 7 |
| Văn bản | `/api/documents` | 10 | 1 | 2 | 2 | 5 |
| Chatbot | `/api/chatbot` | 7 | 1 | 1 | 5 | |
| Khóa API | `/api/api-keys` | 5 | | | 4 | 1 |
| Gói dịch vụ | `/api/subscription` | 5 | 1 | | 3 | 1 |
| Thanh toán | `/api/payment`, `/hooks` | 3 | 1 | | 2 | |
| **Tổng** | | **84** | **23** | **4** | **38** | **19** |

: Số endpoint của máy chủ backend theo module và mức truy cập {#tbl:c3-api}

Endpoint công khai duy nhất của module thanh toán là `POST /hooks/sepay-payment`, được xác thực bằng khóa bí mật trong tiêu đề thay cho guard ([mục 3.9.2](#sec:c3-thanh-toan)). Các endpoint công khai của module tài khoản là các bước đăng ký, đăng nhập, đăng xuất, quên mật khẩu và gửi lại mã.

Các quy ước chung của API:

- **Kiểm tra dữ liệu vào.** Với các endpoint khai báo lớp DTO, thân yêu cầu được kiểm tra theo các ràng buộc `class-validator` của lớp đó. Trường không khai báo trong DTO làm yêu cầu bị từ chối với mã 400, thay vì bị bỏ qua. Thân yêu cầu JSON tối đa 15 MB, và Nginx nhận tối đa 25 MB cho mỗi yêu cầu, để chứa tệp tải lên.
- **Định dạng lỗi.** Có hai định dạng. Phần lớn lỗi theo định dạng mặc định của NestJS, gồm `statusCode` và `message`; các lỗi mà ứng dụng web cần phân biệt có thêm trường `code`, ví dụ `AUTH_SESSION_INVALID`, `OTP_ATTEMPTS_EXCEEDED`, `CHAT_PERSIST_FAILED`. Lỗi từ `UserAuthGuard`, `ChatbotAuthGuard`, lỗi gửi khóa API tới endpoint không nhận khóa, và lỗi hết hạn mức token nằm trong một đối tượng `error` gồm `code`, `message`, `status` và danh sách `details` ghi lý do, ví dụ `API_KEY_NOT_ALLOWED`.
- **CORS.** Máy chủ backend chỉ chấp nhận yêu cầu khác nguồn từ các địa chỉ trong biến `CORS_ORIGINS`, có gửi kèm cookie. Ở môi trường production mà biến này để trống thì không nguồn nào được chấp nhận.
- **Tài liệu API.** Trang Swagger `/api-docs` được sinh từ chú thích trong mã. Ở môi trường production, trang chỉ bật khi đặt `SWAGGER_ENABLED=true`, và chỉ vào được qua cổng quản trị ([mục 3.4](#sec:c3-kien-truc)).

### 3.10.2. API của dịch vụ AI {#sec:c3-api-ai}

Dịch vụ AI có năm endpoint, đều không có xác thực riêng; chúng chỉ nghe trên 127.0.0.1 của máy chủ và trong mạng nội bộ của Docker Compose (@tbl:c3-thanh-phan). Máy chủ backend chỉ gọi hai endpoint là `GET /health` và `POST /api/v1/rag/chat`. Ba endpoint còn lại, `POST /api/v1/embeddings`, `POST /api/v1/rag/search` và `POST /api/v1/rag/ask`, lần lượt trả vector nhúng, trả kết quả truy hồi lai, và trả lời một câu hỏi bằng một lần sinh không qua đồ thị tác tử; máy chủ backend không gọi ba endpoint này.

| Trường | Ràng buộc |
|---|---|
| `message` | Bắt buộc, từ 1 đến 4.000 ký tự |
| `session_id` | Từ 1 đến 128 ký tự |
| `user_tier` | `free` hoặc `paid` |
| `history` | Tối đa 12 tin nhắn; mỗi tin nhắn có vai trò `user`, `assistant` hoặc `system` và nội dung tối đa 10.000 ký tự |

: Thân yêu cầu của `POST /api/v1/rag/chat` {#tbl:c3-api-chat}

Phản hồi thành công gồm câu trả lời, mã phiên, hạng gói, ngữ cảnh, danh sách trích dẫn, câu hỏi đã viết lại, tên mô hình, tên bộ điều phối và số token (`prompt_tokens`, `completion_tokens`, `total_tokens`, `llm_calls`). Mã lỗi theo @tbl:c3-loi-hoi-dap.

## 3.11. Tiểu kết chương 3 {#sec:c3-tieu-ket}

Chương này lập lại yêu cầu của hệ thống từ mã nguồn phiên bản c65bc37, gồm 20 yêu cầu chức năng (@tbl:c3-yeu-cau) và 10 yêu cầu phi chức năng (@tbl:c3-phi-chuc-nang). Chương cũng đặc tả bốn ca sử dụng chính. Thiết kế đáp ứng các yêu cầu này gồm năm phần:

- **Kiến trúc.** Ba dịch vụ ứng dụng là ứng dụng web sau Nginx, máy chủ backend NestJS và dịch vụ AI FastAPI. Chúng chạy cùng bốn kho dữ liệu trên một máy chủ bằng Docker Compose. Chỉ cổng công khai của Nginx mở ra ngoài; trang quản trị đi qua một cổng riêng chỉ nghe trên 127.0.0.1 ([mục 3.4](#sec:c3-kien-truc)).
- **Dữ liệu.** MySQL giữ dữ liệu nghiệp vụ, Milvus giữ các đoạn văn bản pháp luật kèm vector, và Neo4j giữ ghi chú sửa đổi ([mục 3.5](#sec:c3-du-lieu)). Kho dữ liệu pháp luật là một tệp JSON trong git, được nạp vào Milvus và Neo4j bằng một dịch vụ nạp riêng ([mục 3.6](#sec:c3-kho)).
- **Hỏi đáp.** Câu hỏi đi qua đồ thị tác tử bảy nút. Bước truy hồi lai hợp nhất kết quả của tìm kiếm vector và BM25 bằng RRF. Câu trả lời chỉ được sinh từ ngữ cảnh truy hồi. Gói `free` gọi mô hình ngôn ngữ nhiều nhất một lần, gói trả phí nhiều nhất năm lần. Khi một bước lỗi, người dùng nhận mã lỗi, không nhận câu trả lời thay thế và không bị trừ token ([mục 3.7](#sec:c3-truy-hoi)).
- **Xác thực.** JWT mang mã phiên `jti` và nằm trong cookie HttpOnly. Khi đăng xuất, `jti` được ghi vào danh sách thu hồi, và mọi guard đều đọc danh sách này. Trang và API quản trị cần đồng thời vai trò quản trị và đúng mã tài khoản quản trị ([mục 3.8](#sec:c3-xac-thuc)).
- **Gói và thanh toán.** Mỗi gói có hạn mức token mỗi ngày, đặt lại lúc 00:00 UTC. Token được trừ trong cùng transaction lưu câu trả lời, có khóa dòng số dư. Gói trả phí được kích hoạt khi SePay gửi thông báo thanh toán có khóa bí mật đúng và số tiền khớp với đơn ([mục 3.9](#sec:c3-goi)).

Khi đối chiếu thiết kế với mã c65bc37, chương này ghi nhận ba chỗ mã chưa khớp với yêu cầu đã nêu:

- Ở gói `free`, câu hỏi không có đoạn nào đạt ngưỡng bằng chứng nhận mã 502 thay vì câu "không tìm thấy" của R3.2 ([mục 3.7.3](#sec:c3-loi-hoi-dap)).
- Thời gian chờ xấu nhất của gói trả phí vượt thời gian chờ 300 giây của máy chủ backend ([mục 3.7.2](#sec:c3-do-thi-tac-tu)).
- Hai đường kích hoạt gói khác nhau ở hạn chu kỳ, bảo lưu gói cũ và kiểm tra thứ bậc gói ([mục 3.9.1](#sec:c3-han-muc)).

[MISSING: nhóm quyết định sửa mã trước khi gắn thẻ hay giữ nguyên và mô tả ở Chương 4, Chương 5]

Chương 4 trình bày cách cài đặt từng thành phần. Chương 5 kiểm thử các yêu cầu theo mã đã lập ở chương này.
