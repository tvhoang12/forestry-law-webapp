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

