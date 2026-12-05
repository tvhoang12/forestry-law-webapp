# MỞ ĐẦU {#sec:mo-dau .unnumbered}

## Lý do chọn đề tài {#sec:md-ly-do .unnumbered}

Quy định pháp luật về lâm nghiệp không nằm trong một văn bản duy nhất. Luật Lâm nghiệp số 16/2017/QH14 đã được sửa đổi, bổ sung bởi ba luật ban hành sau. Bên cạnh đó còn có các nghị định và thông tư hướng dẫn thi hành. Bức tranh chi tiết về hệ thống văn bản này được trình bày ở [Chương 1](#sec:c1-van-ban).

[MISSING: lý do chọn đề tài theo lời của nhóm: nhu cầu thực tế nào nhóm nhận thấy, vì sao chọn lĩnh vực lâm nghiệp, vì sao chọn hướng hỏi đáp dựa trên truy hồi; xem câu hỏi cuối]

## Mục đích nghiên cứu {#sec:md-muc-dich .unnumbered}

[MISSING: mục tiêu của đồ án đã được nhóm xác nhận, mỗi mục tiêu kiểm chứng được và có mã O1, O2, ...; bản đề xuất từ mã nguồn nằm trong docs/proposal/plan.md, mục "Mục tiêu"]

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

Văn bản được thu thập từ trang Thư viện Pháp luật. Cách chia văn bản thành đoạn được trình bày ở [Chương 3](#sec:c3-kho). [MISSING: xác nhận số đoạn đã nạp vào Milvus trên máy chủ, đọc từ manifest của collection, so với 4.787] [MISSING: nhóm xác nhận phạm vi kho gồm toàn văn 28 văn bản hướng dẫn (quyết định D-06) và nêu lý do]

**Phạm vi hệ thống.** Đồ án mô tả phiên bản mã nguồn được đóng băng bằng thẻ [MISSING: tên tag git của phiên bản đánh giá]. Hệ thống dùng mô hình ngôn ngữ lớn và mô hình embedding có sẵn. Nhóm không huấn luyện hay tinh chỉnh mô hình nào. Câu hỏi và câu trả lời đều bằng tiếng Việt. Cổng thanh toán duy nhất được tích hợp là SePay.

## Phương pháp nghiên cứu {#sec:md-phuong-phap .unnumbered}

Đồ án dùng các phương pháp sau:

- **Nghiên cứu tài liệu.** Đọc văn bản pháp luật về lâm nghiệp, tài liệu kỹ thuật của các công nghệ được dùng và các công trình liên quan đến hỏi đáp pháp luật.
- **Khảo sát và so sánh.** Đối chiếu các hệ thống tra cứu pháp luật hiện có theo những tiêu chí được nêu trước.
- **Phân tích và thiết kế.** Xác định tác nhân và yêu cầu chức năng, phi chức năng, rồi thiết kế kiến trúc, dữ liệu và các luồng xử lý chính bằng biểu đồ UML.
- **Thực nghiệm xây dựng.** Cài đặt máy chủ backend, dịch vụ AI và ứng dụng web, rồi đóng gói triển khai bằng Docker Compose.
- **Kiểm thử và đánh giá.** [MISSING: phương pháp kiểm thử và đánh giá chốt ở đợt viết sau: ca kiểm thử chức năng gắn với yêu cầu, kiểm thử bảo mật và truy cập đồng thời, đo chất lượng truy hồi và câu trả lời trên bộ câu hỏi có nhãn, cỡ mẫu và người chấm]

## Kết cấu của đồ án {#sec:md-ket-cau .unnumbered}

Ngoài Mở đầu, Kết luận, Tài liệu tham khảo và Phụ lục, đồ án gồm năm chương.

- [Chương 1](#sec:c1), **Tổng quan bài toán và các hệ thống liên quan**. Trình bày hệ thống văn bản pháp luật về lâm nghiệp và các nhóm người dùng, rồi so sánh các hệ thống tra cứu pháp luật hiện có theo tiêu chí.
- [Chương 2](#sec:c2), **Cơ sở lý thuyết và công nghệ**. Trình bày các khái niệm và công nghệ mà hệ thống sử dụng, gồm RAG, vector nhúng, cơ sở dữ liệu vector và đồ thị, mô hình ngôn ngữ lớn, điều phối đa tác tử, các nền tảng web, cơ chế xác thực, cổng thanh toán và cách triển khai.
- Chương 3, **Phân tích và thiết kế hệ thống**. Trình bày tác nhân, yêu cầu, ca sử dụng, kiến trúc, thiết kế dữ liệu và các luồng xử lý chính.
- Chương 4, **Cài đặt hệ thống**. Trình bày môi trường, cách cài đặt từng thành phần và những điểm khác so với thiết kế.
- Chương 5, **Kiểm thử và đánh giá**. Trình bày kế hoạch kiểm thử gắn với yêu cầu, kết quả kiểm thử và đánh giá so với mục tiêu.

<!-- Chương 3–5 chưa có nhãn #sec:c3..c5; thêm liên kết khi viết xong đợt B. -->
