# MỞ ĐẦU {#sec:mo-dau .unnumbered}

## Lý do chọn đề tài {#sec:md-ly-do .unnumbered}

Quy định pháp luật về lâm nghiệp không nằm trong một văn bản duy nhất. Luật Lâm nghiệp số 16/2017/QH14 đã được sửa đổi, bổ sung bởi ba luật ban hành sau. Bên cạnh đó còn có các nghị định và thông tư hướng dẫn thi hành. Bức tranh chi tiết về hệ thống văn bản này được trình bày ở [Chương 1](#sec:c1-van-ban).

[MISSING: lý do chọn đề tài theo lời của nhóm: nhu cầu thực tế nào nhóm nhận thấy, vì sao chọn lĩnh vực lâm nghiệp, vì sao chọn hướng hỏi đáp dựa trên truy hồi; xem câu hỏi cuối]

## Mục đích nghiên cứu {#sec:md-muc-dich .unnumbered}

[MISSING: mục tiêu của đồ án đã được nhóm xác nhận, mỗi mục tiêu kiểm chứng được và có mã O1, O2, ...; bản đề xuất từ mã nguồn nằm trong docs/proposal/plan.md, mục "Mục tiêu"]

## Tình hình nghiên cứu {#sec:md-tinh-hinh .unnumbered}

**Trên thế giới.** Năm 2020, Lewis và cộng sự đề xuất kỹ thuật sinh câu trả lời tăng cường truy hồi (Retrieval-Augmented Generation, RAG) [@lewis2020rag]. Kỹ thuật này cho mô hình ngôn ngữ sinh câu trả lời dựa trên các đoạn văn bản được truy hồi từ một kho tài liệu bên ngoài.

Trong lĩnh vực pháp lý, RAG đã được dùng trong một số công cụ nghiên cứu pháp luật thương mại. Magesh và cộng sự đánh giá các công cụ của LexisNexis và Thomson Reuters theo một quy trình đăng ký trước. Kết quả cho thấy mỗi công cụ vẫn sinh thông tin sai hoặc dẫn nguồn không đúng trong khoảng 17% đến 33% số câu hỏi; tỉ lệ này thấp hơn ở các chatbot đa dụng [@magesh2024hallucination]. Đây là bản preprint.

**Trong nước.** Cuộc thi Automated Legal Question Answering Competition (ALQAC) được tổ chức lần đầu năm 2021, với ba nhiệm vụ trên văn bản luật tiếng Việt: truy hồi văn bản, suy diễn văn bản và hỏi đáp [@alqac2021summary]. Cuộc thi được duy trì hằng năm đến năm 2025 [@alqacweb].

Các công trình gần đây theo ba hướng:

- **Dữ liệu.** VLQA là bộ dữ liệu hỏi đáp pháp luật tiếng Việt, gồm câu hỏi thực tế của người dân được chuyên gia pháp lý gán nhãn điều luật liên quan [@nguyen2025vlqa].
- **Truy hồi.** Pham Tien và cộng sự dùng mô hình ngôn ngữ lớn sinh câu hỏi tổng hợp cho các đoạn văn bản pháp luật, rồi dùng dữ liệu này để huấn luyện bộ truy hồi [@pham2024synthetic].
- **Hệ thống.** Nguyen Ba và cộng sự mô tả một hệ thống hỏi đáp pháp luật tiếng Việt dùng RAG, kết hợp tìm kiếm từ khóa với tìm kiếm vector [@nguyenba2024legalir].

Cả ba công trình đều là bản preprint.

Về ứng dụng thực tế, các hệ thống tra cứu pháp luật hiện có được khảo sát và so sánh theo tiêu chí ở [Chương 1](#sec:c1-khao-sat).
