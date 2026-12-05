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

