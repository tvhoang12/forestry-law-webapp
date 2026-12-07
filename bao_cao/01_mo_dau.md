# MỞ ĐẦU {#sec:mo-dau .unnumbered}

## Lý do chọn đề tài {#sec:md-ly-do .unnumbered}

Quy định pháp luật về lâm nghiệp không nằm trong một văn bản duy nhất. Luật Lâm nghiệp số 16/2017/QH14 đã được sửa đổi, bổ sung bởi ba luật ban hành sau. Bên cạnh đó còn có các nghị định và thông tư hướng dẫn thi hành. Bức tranh chi tiết về hệ thống văn bản này được trình bày ở [Chương 1](#sec:c1-van-ban).

Nhóm chọn đề tài vì bốn lý do:

- **Nhu cầu thực tế.** Người dân và các tổ chức hoạt động trong lĩnh vực lâm nghiệp thường xuyên phải tra cứu các quy định pháp luật liên quan.
- **Khó khăn khi tra cứu.** Văn bản nằm ở nhiều nguồn và nhiều văn bản sửa đổi, nên người dùng mất thời gian tìm và đối chiếu.
- **Khả năng của công nghệ mới.** Mô hình ngôn ngữ lớn và kỹ thuật tìm kiếm hiện đại cho phép trả lời câu hỏi bằng ngôn ngữ tự nhiên. Hướng hỏi đáp dựa trên truy hồi cho phép giới hạn câu trả lời trong nội dung văn bản đã nạp và dẫn được căn cứ.
- **Giá trị học tập.** Đề tài vận dụng kiến thức lập trình web, cơ sở dữ liệu, thiết kế hệ thống và trí tuệ nhân tạo vào một sản phẩm hoàn chỉnh.

## Mục đích nghiên cứu {#sec:md-muc-dich .unnumbered}

Đồ án xây dựng một hệ thống hỏi đáp pháp luật lâm nghiệp bằng tiếng Việt, trả lời từ kho văn bản đã nạp và dẫn căn cứ. Đồ án có tám mục tiêu, mỗi mục tiêu kiểm chứng được ở [Chương 5](#sec:c5):

- **O1.** Xây dựng kho văn bản pháp luật lâm nghiệp có cấu trúc theo Điều, Khoản, kèm thông tin hiệu lực và lịch sử sửa đổi.
- **O2.** Tìm đúng điều luật liên quan cho câu hỏi tiếng Việt bằng truy hồi lai, kết hợp tìm kiếm vector trên Milvus với tìm kiếm từ khóa BM25, và làm giàu bằng ghi chú sửa đổi trong Neo4j.
- **O3.** Sinh câu trả lời trích dẫn đúng Điều, Khoản trong ngữ cảnh truy hồi, không thêm thông tin ngoài ngữ cảnh, và báo "không tìm thấy" khi câu hỏi nằm ngoài kho.
- **O4.** Hỗ trợ hội thoại nhiều lượt: viết lại câu hỏi phụ thuộc ngữ cảnh và kiểm duyệt bản nháp cho gói trả phí.
- **O5.** Xây dựng ứng dụng web cho người dùng và quản trị viên: tài khoản, tra cứu văn bản, tin tức, lịch sử hội thoại và quản trị nội dung.
- **O6.** Xây dựng gói dịch vụ có hạn mức token và thanh toán qua SePay.
- **O7.** Bảo đảm an toàn và đúng khi truy cập đồng thời: chống truy cập chéo dữ liệu người dùng, chống SQL injection, không mất cập nhật số dư token, thu hồi phiên khi đăng xuất.
- **O8.** Triển khai toàn bộ hệ thống bằng Docker Compose.

## Tình hình nghiên cứu {#sec:md-tinh-hinh .unnumbered}

**Trên thế giới.** Năm 2020, Lewis và cộng sự đề xuất kỹ thuật sinh câu trả lời tăng cường truy hồi (Retrieval-Augmented Generation, RAG) [@lewis2020rag]. Kỹ thuật này cho mô hình ngôn ngữ sinh câu trả lời dựa trên các đoạn văn bản được truy hồi từ một kho tài liệu bên ngoài.

Trong lĩnh vực pháp lý, RAG đã được dùng trong một số công cụ nghiên cứu pháp luật thương mại. Magesh và cộng sự đánh giá các công cụ của LexisNexis và Thomson Reuters theo một quy trình đăng ký trước. Kết quả cho thấy mỗi công cụ vẫn sinh thông tin sai hoặc dẫn nguồn không đúng trong khoảng 17% đến 33% số câu hỏi, dù thấp hơn so với các chatbot đa dụng [@magesh2024hallucination]. Đây là bản preprint.

**Trong nước.** Cuộc thi Automated Legal Question Answering Competition (ALQAC) được tổ chức lần đầu năm 2021, với ba nhiệm vụ trên văn bản luật tiếng Việt: truy hồi văn bản, suy diễn văn bản và hỏi đáp [@alqac2021summary]. Trang chính thức của cuộc thi liệt kê các lần tổ chức hằng năm từ năm 2021 đến năm 2026 [@alqacweb].

Các công trình gần đây theo ba hướng:

- **Dữ liệu.** VLQA là bộ dữ liệu hỏi đáp pháp luật tiếng Việt, gồm câu hỏi thực tế của người dân được chuyên gia pháp lý gán nhãn điều luật liên quan [@nguyen2025vlqa].
- **Truy hồi.** Pham Tien và cộng sự dùng mô hình ngôn ngữ lớn sinh câu hỏi tổng hợp cho các đoạn văn bản pháp luật, rồi dùng dữ liệu này để huấn luyện bộ truy hồi [@pham2024synthetic].
- **Hệ thống.** Nguyen Ba và cộng sự mô tả một hệ thống hỏi đáp pháp luật tiếng Việt dùng RAG, kết hợp tìm kiếm từ khóa với tìm kiếm vector [@nguyenba2024legalir].

Cả ba công trình đều là bản preprint.

Về ứng dụng thực tế, các hệ thống tra cứu pháp luật hiện có được khảo sát và so sánh theo tiêu chí ở [Chương 1](#sec:c1-khao-sat).

## Đối tượng và phạm vi nghiên cứu {#sec:md-doi-tuong .unnumbered}

**Đối tượng nghiên cứu** gồm ba thành phần:

- hệ thống văn bản quy phạm pháp luật về lâm nghiệp của Việt Nam;
- kỹ thuật RAG, kết hợp truy hồi lai trên cơ sở dữ liệu vector với ghi chú lịch sử sửa đổi lưu trong cơ sở dữ liệu đồ thị, và điều phối đa tác tử khi sinh câu trả lời;
- ứng dụng web cung cấp chức năng tra cứu văn bản và hỏi đáp cho người dùng, kèm gói dịch vụ có hạn mức token và thanh toán trực tuyến.

**Phạm vi dữ liệu.** Kho dữ liệu pháp luật gồm 29 văn bản, chia thành 4.787 đoạn văn bản:

- 422 đoạn thuộc Luật Lâm nghiệp số 16/2017/QH14, bản hợp nhất các lần sửa đổi, bổ sung;
- 4.365 đoạn thuộc 28 văn bản khác, gồm 3 luật, 14 nghị định và 11 thông tư. Các văn bản này được đưa vào kho với toàn văn; mỗi văn bản có từ 14 đến 1.281 đoạn.

Văn bản được thu thập từ trang Thư viện Pháp luật. Cách chia văn bản thành đoạn được trình bày ở [Chương 3](#sec:c3-kho). Số đoạn đã nạp vào Milvus trên máy chủ khớp với 4.787. Nhóm chọn phạm vi này để kho chứa đủ văn bản cho mô hình ngôn ngữ trả lời được câu hỏi của người dùng, không chỉ trong Luật Lâm nghiệp mà cả trong các văn bản sửa đổi và hướng dẫn thi hành.

**Phạm vi hệ thống.** Đồ án mô tả phiên bản mã nguồn được đóng băng bằng thẻ `v1.1.1`. Tính năng khóa API cho nhà phát triển chưa phát hành nên đã tắt ở phiên bản này và không thuộc phạm vi đồ án. Hệ thống dùng mô hình ngôn ngữ lớn và mô hình embedding có sẵn. Nhóm không huấn luyện hay tinh chỉnh mô hình nào. Câu hỏi và câu trả lời đều bằng tiếng Việt. Cổng thanh toán duy nhất được tích hợp là SePay.

## Phương pháp nghiên cứu {#sec:md-phuong-phap .unnumbered}

Đồ án dùng các phương pháp sau:

- **Nghiên cứu tài liệu.** Đọc văn bản pháp luật về lâm nghiệp, tài liệu kỹ thuật của các công nghệ được dùng và các công trình liên quan đến hỏi đáp pháp luật.
- **Khảo sát và so sánh.** Đối chiếu các hệ thống tra cứu pháp luật hiện có theo những tiêu chí được nêu trước.
- **Phân tích và thiết kế.** Xác định tác nhân và yêu cầu chức năng, phi chức năng, rồi thiết kế kiến trúc, dữ liệu và các luồng xử lý chính bằng biểu đồ UML.
- **Thực nghiệm xây dựng.** Cài đặt máy chủ backend, dịch vụ AI và ứng dụng web, rồi đóng gói triển khai bằng Docker Compose.
- **Kiểm thử và đánh giá.** Chạy ca kiểm thử chức năng gắn với từng yêu cầu, kiểm thử bảo mật và truy cập đồng thời, đo chất lượng truy hồi trên bộ câu hỏi có nhãn, và đo triển khai trên máy chủ thật.

## Kết cấu của đồ án {#sec:md-ket-cau .unnumbered}

Ngoài Mở đầu, Kết luận, Tài liệu tham khảo và Phụ lục, đồ án gồm năm chương.

- [Chương 1](#sec:c1), **Tổng quan bài toán và các hệ thống liên quan**. Trình bày hệ thống văn bản pháp luật về lâm nghiệp và các nhóm người dùng, rồi so sánh các hệ thống tra cứu pháp luật hiện có theo tiêu chí.
- [Chương 2](#sec:c2), **Cơ sở lý thuyết và công nghệ**. Trình bày các khái niệm và công nghệ mà hệ thống sử dụng, gồm RAG, vector nhúng, cơ sở dữ liệu vector và đồ thị, mô hình ngôn ngữ lớn, điều phối đa tác tử, các nền tảng web, cơ chế xác thực, cổng thanh toán và cách triển khai.
- [Chương 3](#sec:c3), **Phân tích và thiết kế hệ thống**. Trình bày tác nhân, yêu cầu và kiến trúc, rồi thiết kế theo từng nhóm ca sử dụng: mỗi nhóm có biểu đồ ca sử dụng, biểu đồ tuần tự, sơ đồ thực thể liên kết và biểu đồ hoạt động.
- [Chương 4](#sec:c4), **Cài đặt hệ thống**. Trình bày môi trường, cách cài đặt từng thành phần và những điểm khác so với thiết kế.
- [Chương 5](#sec:c5), **Kiểm thử và đánh giá**. Trình bày kế hoạch kiểm thử gắn với yêu cầu, kết quả kiểm thử và đánh giá so với mục tiêu.
