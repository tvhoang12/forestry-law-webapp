# Kịch bản video demo hệ thống Lâm Luật

Đề tài: Xây dựng chatbot tư vấn luật lâm nghiệp Việt Nam
Hình thức: quay toàn màn hình, lồng tiếng bằng tính năng chuyển văn bản thành giọng nói (Text to speech) của CapCut Pro
Thời lượng dự kiến: 9 đến 11 phút

Luồng demo: Mở đầu → Đăng ký và xác thực OTP → Đăng nhập → Trang chủ → Văn bản pháp luật → Tin tức → Trợ lý AI → Gói cước và thanh toán SePay → Kết thúc

---

## A. Chuẩn bị trước khi quay

### Môi trường

- Quay trên bản đã triển khai lên máy chủ, không quay bản chạy cục bộ. SePay chỉ gửi webhook về máy chủ có địa chỉ công khai, nên bước thanh toán chỉ tự kích hoạt gói trên máy chủ thật.
- Kiểm tra trước: backend, dịch vụ AI và cơ sở dữ liệu đều chạy; hỏi thử chatbot 1 câu; mở trang Gói cước thấy đủ 3 gói Plus, Pro, Max.
- Dùng một email mới chưa từng đăng ký. Mở sẵn hộp thư đó ở một tab khác để lấy mã OTP.
- Chuẩn bị điện thoại có ứng dụng ngân hàng và đủ tiền cho gói Plus (giá theo bản seed là 49.000 đ, xem lại giá thật trên trang trước khi quay).
- Soạn sẵn thông tin đăng ký mẫu:

| Trường | Giá trị mẫu |
|---|---|
| Họ và tên đệm | Nguyễn |
| Tên gọi | Văn An |
| Email | email demo của bạn |
| Số điện thoại | 0912345678 |
| Username | tự điền theo email, giữ nguyên |
| Mật khẩu | `LamLuat@2026` (đủ chữ hoa, chữ thường, số, ký tự đặc biệt) |

### Trình duyệt và máy quay

- Độ phân giải 1920×1080, trình duyệt toàn màn hình (F11), zoom 100% hoặc 110%.
- Dùng cửa sổ ẩn danh hoặc profile sạch: không thanh dấu trang, không tiện ích, không gợi ý tự điền.
- Tắt thông báo hệ điều hành, Zalo, mail.
- Di chuột chậm, dừng 1 đến 2 giây sau mỗi cú nhấp để người xem kịp theo dõi.
- Gõ chữ ở tốc độ vừa phải. Đoạn gõ dài (mật khẩu, câu hỏi) có thể tăng tốc 2x khi dựng.

### Quay theo từng cảnh

Nên quay mỗi cảnh thành một file riêng (canh_1.mp4, canh_2.mp4, ...). Cảnh nào lỗi chỉ cần quay lại cảnh đó. Đầu mỗi file giữ màn hình đứng yên khoảng 3 giây để có chỗ đặt lời giới thiệu.

---

## B. Cách dựng lồng tiếng trong CapCut Pro

1. Nhập toàn bộ file quay vào CapCut, xếp theo thứ tự cảnh.
2. Với mỗi đoạn lời: thêm Văn bản (Text) → dán lời → chọn tab Chuyển văn bản thành giọng nói (Text to speech) → chọn giọng tiếng Việt, ưu tiên giọng đọc trầm, chậm, phù hợp văn phong trang trọng → tạo giọng.
3. Mỗi câu hoặc mỗi đoạn ngắn nên là một clip text riêng, để dễ căn khớp với thao tác và dễ sửa.
4. Lời giới thiệu đặt ở đầu mỗi cảnh, khi màn hình còn đứng yên. Nếu lời dài hơn đoạn đứng yên, dùng Đóng băng khung hình (Freeze) ở khung đầu cảnh để kéo dài.
5. Lời dẫn trong lúc thao tác đặt trùng với bước tương ứng. Bước nào phải chờ (gửi OTP, chatbot trả lời, chờ ngân hàng) thì cắt bớt hoặc tăng tốc phần chờ.
6. Sau khi tạo giọng có thể xóa hoặc ẩn lớp chữ nếu không muốn hiện phụ đề. Nếu muốn có phụ đề, giữ lại và chỉnh font, vị trí ở cạnh dưới.
7. Nhạc nền: âm lượng khoảng 10% đến 15%, thấp hơn hẳn giọng đọc.

### Viết lại từ khó đọc cho giọng máy

Giọng đọc tiếng Việt của CapCut thường đọc sai từ tiếng Anh và chữ viết tắt. Trong kịch bản dưới đây, phần lời đọc đã hạn chế các từ này. Nếu vẫn cần dùng, hãy nghe thử và viết lại theo cách đọc:

| Trên màn hình | Nên viết trong lời đọc |
|---|---|
| SePay | Sê Pay |
| VietQR | Việt Q R (nếu đọc sai, viết "Việt kiu a") |
| OTP | Ô Tê Pê |
| AI | trí tuệ nhân tạo, hoặc "Ây Ai" |
| Token | tô-ken |
| Qwen | Quen |
| Email | i-meo (chỉ khi giọng máy đọc sai) |
| 16/2017/QH14 | số mười sáu năm hai nghìn không trăm mười bảy Quốc hội khóa mười bốn |

Lời đọc trong các khung dưới đây là bản đã viết sẵn để dán thẳng vào CapCut.

---

## C. Kịch bản chi tiết

### Cảnh 0. Mở đầu (khoảng 45 giây)

Màn hình: trang chủ Lâm Luật, đứng yên, hoặc một khung tiêu đề dựng trong CapCut gồm tên đề tài, họ tên, lớp, giảng viên hướng dẫn.

**Lời giới thiệu**

> Kính thưa các thầy cô.
>
> Em là [họ và tên], sinh viên lớp [tên lớp], đại diện nhóm thực hiện đồ án tốt nghiệp với đề tài: Xây dựng chatbot tư vấn luật lâm nghiệp Việt Nam, dưới sự hướng dẫn của Phó Giáo sư, Tiến sĩ Nguyễn Trọng Khánh.
>
> Sản phẩm của đồ án là hệ thống Lâm Luật, một cổng tra cứu và tư vấn pháp luật lâm nghiệp, tích hợp trợ lý trí tuệ nhân tạo có khả năng trả lời câu hỏi và dẫn chiếu chính xác điều khoản trong văn bản quy phạm pháp luật.
>
> Trong video này, em xin phép trình bày các chức năng chính của hệ thống theo đúng trình tự sử dụng của một người dùng: từ đăng ký tài khoản, đăng nhập, tra cứu văn bản, đọc tin tức, hỏi đáp với trợ lý, cho đến mua gói dịch vụ qua cổng thanh toán Sê Pay.

---

### Cảnh 1. Đăng ký tài khoản và xác thực email (khoảng 1 phút 30 giây)

Màn hình bắt đầu: trang Đăng ký hồ sơ (`/register`).

**Lời giới thiệu**

> Thưa các thầy cô, chức năng đầu tiên em xin trình bày là đăng ký tài khoản.
>
> Để bảo đảm mỗi tài khoản gắn với một người dùng thật, hệ thống yêu cầu người dùng cung cấp họ tên, địa chỉ email, số điện thoại và mật khẩu. Mật khẩu phải có tối thiểu tám ký tự, bao gồm chữ hoa, chữ thường, chữ số và ký tự đặc biệt. Sau khi gửi thông tin, hệ thống gửi một mã xác thực Ô Tê Pê về email, và tài khoản chỉ được kích hoạt khi người dùng nhập đúng mã này.
>
> Ngoài ra, người dùng cũng có thể đăng ký nhanh bằng tài khoản Google hoặc GitHub.

**Thao tác**

1. Rê chuột qua tiêu đề "Đăng ký hồ sơ" và các ô nhập.
2. Nhập Họ và tên đệm, Tên gọi.
3. Nhập email. Dừng 1 giây cho thấy ô Username tự điền theo phần đầu email.
4. Nhập số điện thoại.
5. Nhập mật khẩu và xác nhận mật khẩu. Bấm "HIỆN" ở ô mật khẩu để người xem thấy mật khẩu đạt yêu cầu, rồi bấm "ẨN".
6. Bấm vào "ĐIỀU KHOẢN DỊCH VỤ" để mở hộp thoại, cuộn nhẹ, bấm "ĐÓNG HỘP THOẠI".
7. Rê chuột qua hai nút Google và GitHub ở dưới (không bấm).
8. Bấm "ĐĂNG KÝ HỒ SƠ THÀNH VIÊN". Hệ thống chuyển sang trang Xác thực mã bảo mật.
9. Chuyển sang tab hộp thư, mở email chứa mã. (Cân nhắc làm mờ địa chỉ email khi dựng.)
10. Quay lại, nhập mã 6 số, bấm "XÁC NHẬN MÃ VÀ KÍCH HOẠT".
11. Hệ thống chuyển về trang đăng nhập, hiện thông báo "XÁC MINH THÀNH CÔNG". Dừng 2 giây.

**Lời dẫn trong lúc thao tác**

- Bước 3: "Khi nhập email, hệ thống tự gợi ý tên đăng nhập từ phần đầu của địa chỉ email."
- Bước 5: "Mật khẩu được kiểm tra độ mạnh ngay trên giao diện, và được kiểm tra lại ở phía máy chủ."
- Bước 8: "Sau khi gửi hồ sơ, hệ thống chuyển sang bước xác thực."
- Bước 9: "Mã xác thực gồm sáu chữ số được gửi tự động đến hộp thư của người dùng."
- Bước 11: "Mã hợp lệ, tài khoản đã được kích hoạt và người dùng được chuyển đến trang đăng nhập."

---

### Cảnh 2. Đăng nhập (khoảng 40 giây)

Màn hình bắt đầu: trang Xác thực đăng nhập, đang hiện thông báo "XÁC MINH THÀNH CÔNG".

**Lời giới thiệu**

> Tiếp theo, em xin trình bày chức năng đăng nhập.
>
> Người dùng có thể đăng nhập bằng tên đăng nhập hoặc email cùng với mật khẩu đã đăng ký. Hệ thống hỗ trợ ghi nhớ phiên đăng nhập, khôi phục mật khẩu qua email khi người dùng quên mật khẩu, và đăng nhập nhanh qua tài khoản Google hoặc GitHub.

**Thao tác**

1. Nhập email (hoặc username) vừa đăng ký.
2. Nhập mật khẩu.
3. Tích "GHI NHỚ PHIÊN ĐĂNG NHẬP".
4. Rê chuột qua liên kết khôi phục mật khẩu (không bấm).
5. Bấm "XÁC THỰC VÀ TRUY CẬP CỔNG". Hệ thống chuyển vào trang chủ, góc trên hiện tên người dùng.

**Lời dẫn trong lúc thao tác**

- Bước 5: "Đăng nhập thành công, hệ thống đưa người dùng về trang chủ với tài khoản vừa tạo."

---

### Cảnh 3. Trang chủ (khoảng 1 phút)

Màn hình bắt đầu: đầu trang chủ, đã đăng nhập.

**Lời giới thiệu**

> Thưa các thầy cô, đây là trang chủ của hệ thống Lâm Luật.
>
> Trang chủ được thiết kế làm điểm truy cập tập trung. Ngay phần đầu trang là ô tra cứu văn bản, cho phép người dùng nhập số hiệu văn bản, điều khoản hoặc một tình huống cần tìm hiểu. Bên dưới là các từ khóa trọng tâm như Luật Lâm nghiệp năm hai nghìn không trăm mười bảy, Nghị định một trăm năm mươi sáu năm hai nghìn không trăm mười tám, cùng lối vào nhanh tới trợ lý trí tuệ nhân tạo.
>
> Phía dưới trang chủ là các văn bản quy phạm chuyên ngành và bản tin chính sách pháp luật lâm nghiệp mới nhất, có thể lọc theo chủ đề.

**Thao tác**

1. Rê chuột qua thanh điều hướng trên cùng (Văn bản, Tin tức, Trợ lý AI, Gói cước).
2. Rê chuột qua ô tìm kiếm và các nút từ khóa trọng tâm.
3. Rê chuột qua nút "Hỏi nhanh trợ lý AI".
4. Cuộn chậm xuống phần số liệu, phần văn bản quy phạm chuyên ngành.
5. Cuộn tiếp xuống "Bản tin Chính sách & Pháp luật Lâm nghiệp", bấm thử 1 hoặc 2 chủ đề ở "Lọc theo chủ đề bạn quan tâm" (ví dụ "Bảo vệ rừng", "Khai thác lâm sản").
6. Cuộn lên đầu trang, bấm mục Văn bản trên thanh điều hướng.

**Lời dẫn trong lúc thao tác**

- Bước 5: "Bản tin có thể được lọc nhanh theo các chủ đề như bảo vệ rừng, khai thác lâm sản hay đất lâm nghiệp."

---

### Cảnh 4. Văn bản pháp luật (khoảng 1 phút 30 giây)

Màn hình bắt đầu: trang "Văn bản pháp luật lâm nghiệp" (`/documents`).

**Lời giới thiệu**

> Tiếp theo là trang văn bản pháp luật.
>
> Đây là kho văn bản quy phạm pháp luật trong lĩnh vực lâm nghiệp mà hệ thống đã thu thập và chuẩn hóa, bao gồm luật, nghị định, thông tư và quyết định. Kho văn bản này đồng thời là nguồn dữ liệu để trợ lý trí tuệ nhân tạo truy hồi và trích dẫn khi trả lời. Toàn bộ hai mươi chín văn bản đã được tách theo chương, điều và khoản để việc trích dẫn đạt độ chính xác đến từng khoản.
>
> Trên trang này, người dùng có thể tìm kiếm theo tên, số hiệu hoặc nội dung trích yếu, lọc theo loại văn bản, lưu văn bản vào tủ cá nhân, và xem chi tiết từng văn bản.

**Thao tác**

1. Rê chuột qua khối thống kê: Tổng văn bản, Đạo luật, Nghị định, Đã lưu trong tủ.
2. Bấm vào ô tìm kiếm, gõ "khai thác" hoặc "156/2018". Dừng cho danh sách lọc lại.
3. Xóa ô tìm kiếm. Bấm bộ lọc loại văn bản "Nghị định".
4. Bấm biểu tượng dấu trang ở một văn bản để lưu vào tủ cá nhân. Cho thấy số "Đã lưu trong tủ" tăng lên.
5. Bấm "Xem chi tiết" ở văn bản Luật Lâm nghiệp.
6. Ở trang chi tiết: rê chuột qua Loại văn bản, Mã/Số hiệu, Ngày ban hành.
7. Rê chuột qua khối "Tra cứu và giải thích điều khoản cùng Trợ lý AI" và khối "Tra cứu tài liệu" (xem hoặc tải bản gốc). Có thể bấm mở bản tài liệu nếu văn bản có liên kết.
8. Bấm mục Tin tức trên thanh điều hướng.

**Lời dẫn trong lúc thao tác**

- Bước 2: "Kết quả được lọc ngay khi người dùng nhập từ khóa."
- Bước 4: "Văn bản đã lưu được gắn với tài khoản, nên người dùng có thể xem lại trên bất kỳ thiết bị nào."
- Bước 7: "Từ trang chi tiết, người dùng có thể chuyển nội dung văn bản sang trợ lý để được giải thích bằng ngôn ngữ dễ hiểu."

---

### Cảnh 5. Tin tức (khoảng 1 phút 15 giây)

Màn hình bắt đầu: trang "Bản tin & Chuyên san Pháp luật Lâm nghiệp" (`/news`).

**Lời giới thiệu**

> Thưa các thầy cô, tiếp theo là trang tin tức.
>
> Bên cạnh văn bản pháp luật, hệ thống cung cấp các bản tin về chính sách, hướng dẫn pháp luật và hoạt động quản lý, bảo vệ rừng. Các bài viết do quản trị viên đăng tải và kiểm duyệt trước khi công khai.
>
> Người dùng có thể xem tin tiêu điểm, lọc theo chuyên mục và khoảng thời gian, tìm kiếm theo từ khóa, lưu bài viết để đọc lại, và xuất bài viết thành tệp PDF.

**Thao tác**

1. Rê chuột qua khối "Tiêu điểm hôm nay".
2. Bấm lần lượt các chuyên mục: "Chính sách & Luật", "Quản lý & Bảo vệ", rồi "Tất cả".
3. Gõ một từ khóa vào ô tìm kiếm (ví dụ "cháy rừng"), sau đó xóa.
4. Chọn "Từ ngày", "Đến ngày" ở bộ lọc thời gian, xem kết quả, rồi bấm "Thiết lập lại bộ lọc".
5. Bấm biểu tượng dấu trang ở một bài để lưu. Thông báo "Đã lưu bài viết vào tủ tài liệu cá nhân" hiện lên.
6. Bấm "Đọc bài viết" ở một bài có ảnh đẹp.
7. Cuộn chậm qua nội dung bài, dừng ở phần "NGUỒN" và "Tin tức liên quan".
8. Rê chuột qua nút tải PDF (có thể bấm để hiện hộp thoại in, rồi hủy).
9. Bấm mục Trợ lý AI trên thanh điều hướng.

**Lời dẫn trong lúc thao tác**

- Bước 2: "Bài viết được phân loại theo chuyên mục để người dùng dễ theo dõi."
- Bước 5: "Bài viết đã lưu được đồng bộ vào tủ tài liệu cá nhân của tài khoản."
- Bước 7: "Mỗi bài viết đều ghi rõ nguồn và gợi ý các tin tức liên quan."

---

### Cảnh 6. Trợ lý AI tư vấn pháp luật (khoảng 2 phút)

Màn hình bắt đầu: trang "Cố vấn Pháp luật Lâm nghiệp" (`/chatbot`), cuộc trò chuyện trống, hiện các gợi ý chuyên đề.

**Lời giới thiệu**

> Kính thưa các thầy cô, đây là chức năng trọng tâm của đồ án: trợ lý tư vấn pháp luật lâm nghiệp.
>
> Khi người dùng đặt câu hỏi bằng ngôn ngữ tự nhiên, hệ thống không để mô hình ngôn ngữ tự trả lời theo hiểu biết sẵn có. Thay vào đó, hệ thống tìm kiếm các khoản luật liên quan nhất trong kho văn bản, kết hợp tìm kiếm theo ngữ nghĩa, tìm kiếm theo từ khóa và đồ thị quan hệ giữa các văn bản, rồi đưa những khoản luật đó cho mô hình ngôn ngữ để soạn câu trả lời. Nhờ vậy, mỗi câu trả lời đều kèm theo căn cứ pháp lý, có số hiệu văn bản và điều khoản cụ thể để người dùng tự kiểm chứng.
>
> Mô hình ngôn ngữ được nhóm em lựa chọn sau khi đánh giá so sánh chín mô hình mã nguồn mở trên cùng một bộ câu hỏi pháp luật lâm nghiệp. Hệ thống cũng ghi nhớ ngữ cảnh hội thoại, cho phép người dùng hỏi tiếp các câu nối tiếp mà không cần nhắc lại từ đầu.

**Thao tác**

1. Rê chuột qua cột trái: "+ Cuộc trò chuyện mới", ô tìm kiếm lịch sử, mục "LỊCH SỬ TƯ VẤN".
2. Rê chuột qua khối "GỢI Ý CHUYÊN ĐỀ PHÁP LÝ THƯỜNG GẶP".
3. Bấm gợi ý: "Hồ sơ và điều kiện để hộ gia đình khai thác gỗ rừng trồng được quy định như thế nào?" (hoặc gõ tay câu này).
4. Màn hình hiện "ĐANG TRA CỨU DỮ LIỆU VĂN BẢN PHÁP LUẬT VÀ PHÂN TÍCH…". Khi dựng, cắt hoặc tăng tốc đoạn chờ.
5. Khi có câu trả lời: cuộn chậm qua nội dung, dừng ở khối "CĂN CỨ PHÁP LÝ & TRÍCH LỤC VĂN BẢN QUY PHẠM". Khi dựng có thể phóng to (zoom) vào khối này.
6. Bấm câu hỏi tiếp theo được gợi ý: "Cho tôi một ví dụ tình huống áp dụng thực tế".
7. Chờ câu trả lời, cuộn qua nội dung.
8. Bấm "SAO CHÉP CÂU TRẢ LỜI" ở một câu trả lời, thấy chữ đổi thành "ĐÃ SAO CHÉP".
9. Rê chuột qua cột trái, thấy phiên vừa hỏi đã xuất hiện trong lịch sử.
10. Bấm mục Gói cước trên thanh điều hướng.

**Lời dẫn trong lúc thao tác**

- Bước 3: "Em xin đặt một câu hỏi thường gặp về điều kiện khai thác gỗ rừng trồng của hộ gia đình."
- Bước 4: "Hệ thống đang truy hồi các khoản luật liên quan và phân tích để soạn câu trả lời."
- Bước 5: "Câu trả lời được trình bày theo từng ý, và bên dưới là danh sách căn cứ pháp lý được trích dẫn từ các văn bản quy phạm."
- Bước 6: "Người dùng có thể hỏi tiếp một câu nối tiếp. Hệ thống tự hiểu câu hỏi này đang nói về nội dung khai thác gỗ rừng trồng ở lượt trước."
- Bước 9: "Lịch sử tư vấn được lưu theo tài khoản, người dùng có thể mở lại, đổi tên hoặc xóa từng phiên."

---

### Cảnh 7. Gói cước và thanh toán qua SePay (khoảng 2 phút)

Màn hình bắt đầu: trang "Gói cước Trợ lý AI Lâm nghiệp" (`/pricing`), đang ở gói Free.

**Lời giới thiệu**

> Thưa các thầy cô, chức năng cuối cùng em xin trình bày là mua gói dịch vụ, có tích hợp cổng thanh toán Sê Pay.
>
> Mỗi lượt hỏi đáp với trợ lý tiêu tốn một lượng tô-ken nhất định. Tài khoản mới được cấp gói miễn phí với mười nghìn tô-ken mỗi ngày. Khi cần sử dụng nhiều hơn, người dùng có thể nâng cấp lên một trong ba gói trả phí là Plus, Pro và Max, với hạn mức tô-ken tăng dần.
>
> Việc thanh toán được thực hiện bằng hình thức chuyển khoản qua mã QR ngân hàng. Khi người dùng chuyển khoản thành công, Sê Pay gửi thông báo về máy chủ. Máy chủ xác thực thông báo, đối chiếu mã đơn hàng, sau đó tự động kích hoạt gói, cộng tô-ken vào tài khoản và gửi hóa đơn qua email, mà không cần quản trị viên xử lý thủ công.

**Thao tác**

1. Rê chuột qua khối "Gói cước hiện tại của bạn": gói FREE, số dư Token trong ngày.
2. Rê chuột lần lượt qua 3 thẻ gói Plus, Pro, Max: giá, hạn mức Token, danh sách quyền lợi.
3. Rê chuột qua đoạn "BẢO MẬT THANH TOÁN".
4. Bấm "ĐĂNG KÝ GÓI PLUS". Cửa sổ thanh toán mở ra với mã QR, số tài khoản, ngân hàng, số tiền, nội dung chuyển khoản là mã đơn hàng, và đồng hồ đếm ngược 15 phút.
5. Dừng 3 giây cho người xem đọc thông tin.
6. Dùng ứng dụng ngân hàng trên điện thoại quét mã và chuyển khoản. (Nếu muốn, quay thêm màn hình điện thoại hoặc chèn ảnh chụp màn hình điện thoại vào góc video khi dựng.)
7. Giữ nguyên màn hình máy tính. Sau vài giây, cửa sổ tự chuyển sang "XÁC THỰC: GIAO DỊCH HOÀN TẤT", hiện gói đã mua, mã giao dịch, hạn mức Token nhận được. Đoạn chờ có thể cắt bớt khi dựng.
8. Đóng cửa sổ. Trang hiện thông báo thanh toán thành công; khối gói hiện tại chuyển sang PLUS, số dư Token tăng.
9. Cuộn xuống bảng "Lịch sử giao dịch & đăng ký gói cước", dừng ở dòng đơn vừa thanh toán.
10. Chuyển sang tab hộp thư, mở email hóa đơn xác nhận vừa nhận.

**Lời dẫn trong lúc thao tác**

- Bước 4: "Khi người dùng chọn gói, hệ thống tạo một đơn hàng chờ thanh toán và sinh mã QR, trong đó số tiền và nội dung chuyển khoản đã được điền sẵn."
- Bước 6: "Em tiến hành quét mã và chuyển khoản bằng ứng dụng ngân hàng."
- Bước 7: "Trang thanh toán liên tục kiểm tra trạng thái đơn hàng. Ngay khi máy chủ nhận được xác nhận từ Sê Pay, giao dịch được ghi nhận là hoàn tất."
- Bước 8: "Gói Plus đã được kích hoạt và hạn mức tô-ken đã được cộng vào tài khoản."
- Bước 10: "Đồng thời, hệ thống gửi email hóa đơn xác nhận giao dịch đến người dùng."

---

### Cảnh 8. Kết thúc (khoảng 40 giây)

Màn hình: quay lại trang chủ, hoặc khung kết dựng trong CapCut có tên đề tài và lời cảm ơn.

**Lời giới thiệu**

> Kính thưa các thầy cô, trên đây là phần trình bày các chức năng chính của hệ thống Lâm Luật, bao gồm: đăng ký và xác thực tài khoản, đăng nhập, tra cứu văn bản pháp luật, theo dõi tin tức, hỏi đáp với trợ lý tư vấn pháp luật lâm nghiệp, và mua gói dịch vụ với thanh toán tự động qua Sê Pay.
>
> Em rất mong nhận được những ý kiến nhận xét và góp ý của các thầy cô để hệ thống được hoàn thiện hơn.
>
> Em xin trân trọng cảm ơn các thầy cô đã theo dõi.

---

## D. Lưu ý khi dựng

- Làm mờ (Mosaic/Blur trong CapCut) email cá nhân, số điện thoại, mã OTP, tên trong ứng dụng ngân hàng và số dư tài khoản ngân hàng trên điện thoại.
- Phóng to (keyframe zoom) ở những chỗ chữ nhỏ: khối căn cứ pháp lý của chatbot, mã QR và thông tin chuyển khoản, bảng lịch sử giao dịch.
- Lời giới thiệu không nên chèn lên lúc màn hình đang chuyển trang hoặc đang gõ nhanh. Đặt lời khi màn hình đứng yên.
- Sau khi tạo giọng, nghe lại toàn bộ một lượt để bắt các từ bị đọc sai, rồi sửa theo bảng ở mục B.
- Nếu muốn chèn nhãn chữ cho từng cảnh (ví dụ "1. Đăng ký tài khoản"), đặt ở góc trên bên trái, hiện trong 2 đến 3 giây đầu cảnh.
