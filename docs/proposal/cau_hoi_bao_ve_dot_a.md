# Câu hỏi tự kiểm tra trước bảo vệ: đợt A (Mở đầu, Chương 1, Chương 2)

Mỗi mục ba câu mà người ký phần đó cần tự trả lời được, không cần nhìn văn bản. Câu nào chưa trả lời được thì đọc lại mục, hoặc mở nguồn trong `bao_cao/tai_lieu.bib`. Câu hỏi do công cụ AI soạn ngày 2026-12-03, xem `docs/ai-log.md`.

## Mở đầu

**Lý do chọn đề tài**
1. Nhu cầu thực tế nào khiến nhóm chọn lĩnh vực lâm nghiệp thay vì một lĩnh vực pháp luật khác?
2. Vì sao hỏi đáp dựa trên truy hồi phù hợp hơn tra cứu theo từ khóa với người dùng mà nhóm nhắm tới?
3. Nếu chỉ có một câu để nói lý do, nhóm nói câu gì?

**Mục đích nghiên cứu**
1. Mỗi mục tiêu O1, O2, ... được kiểm chứng bằng phép đo hay kết quả nào ở Chương 5?
2. Mục tiêu nào chưa đạt đầy đủ, và vì sao?
3. Điểm khác giữa "xây dựng được hệ thống" và "hệ thống trả lời đúng" là gì trong các mục tiêu của nhóm?

**Tình hình nghiên cứu**
1. ALQAC, VLQA và hai preprint về truy hồi pháp luật tiếng Việt khác hệ thống của nhóm ở điểm nào?
2. Con số 17% đến 33% của Magesh và cộng sự đo trên công cụ nào, và có áp dụng trực tiếp cho tiếng Việt không?
3. Vì sao phần lớn nguồn là preprint, và điều đó ảnh hưởng thế nào đến độ tin cậy?

**Đối tượng và phạm vi**
1. Kho dữ liệu gồm những văn bản nào, bao nhiêu đoạn, và đã được kiểm chứng trên Milvus chưa?
2. Vì sao Nghị định 146/2026/NĐ-CP không có trong kho dù được nhắc ở Chương 1?
3. Những gì nằm ngoài phạm vi (tinh chỉnh mô hình, cổng thanh toán khác) và vì sao?

**Phương pháp nghiên cứu**
1. Nhóm đánh giá chất lượng truy hồi và câu trả lời bằng phương pháp nào?
2. Bộ câu hỏi đánh giá do ai soạn, có bao nhiêu câu, đáp án chuẩn lấy từ đâu?
3. Phương pháp nào là khảo sát, phương pháp nào là thực nghiệm trong đồ án?

**Kết cấu của đồ án**
1. Vì sao Chương 2 trình bày công nghệ trước khi Chương 3 trình bày thiết kế?
2. Chương nào trả lời câu hỏi "hệ thống có đáp ứng mục tiêu không"?
3. Phụ lục chứa gì mà thân bài không chứa?

## Chương 1

**1.1. Hệ thống văn bản pháp luật về lâm nghiệp**
1. Luật Lâm nghiệp đã được sửa đổi bởi những luật nào, và văn bản hợp nhất giúp gì cho người tra cứu?
2. Vì sao việc văn bản bị sửa đổi nhiều lần làm khó việc hỏi đáp tự động?
3. Hệ thống xử lý ghi chú sửa đổi của một Điều như thế nào?

**1.2. Đối tượng sử dụng và nhu cầu tra cứu**
1. Con số 29,2% diện tích rừng do hộ gia đình, cá nhân và cộng đồng quản lý được tính từ đâu?
2. Nhóm người dùng nào được nhóm ưu tiên, và nhu cầu của họ khác nhà phát triển ra sao?
3. Nhóm có khảo sát người dùng thật không? Nếu không, nhu cầu được suy ra từ đâu?

**1.3. Khảo sát các hệ thống liên quan**
1. Bảy tiêu chí so sánh được chọn theo cơ sở nào?
2. LuatVietnam đã có trợ lý AI Luật; hệ thống của nhóm khác ở điểm nào?
3. Vì sao so sánh với ChatGPT, một công cụ không chuyên pháp luật?

**1.4. Khoảng trống và hướng tiếp cận**
1. Khoảng trống cụ thể nào mà các hệ thống trong bảng so sánh chưa lấp?
2. Bằng chứng nào cho thấy khoảng trống đó có thật, không chỉ là giả định của nhóm?
3. Hướng tiếp cận của nhóm có rủi ro gì so với các hệ thống đã có?

**1.5. Tiểu kết chương 1**
1. Ba ý chính của Chương 1 là gì?
2. Ý nào trong Chương 1 dẫn trực tiếp tới yêu cầu ở Chương 3?
3. Nếu hội đồng hỏi "đã có LuatVietnam rồi, làm thêm để làm gì?", nhóm trả lời thế nào?

## Chương 2

**2.1. RAG**
1. RAG khác tinh chỉnh mô hình ở điểm nào, và vì sao nhóm không tinh chỉnh?
2. Bộ truy hồi và bộ sinh trong hệ thống của nhóm là những thành phần cụ thể nào?
3. RAG giảm nhưng không loại bỏ ảo giác; hệ thống còn những cách kiểm soát nào?

**2.2. Vector nhúng, cosine và HNSW**
1. Vì sao chọn mô hình embedding 384 chiều, và giới hạn 128 token ảnh hưởng gì tới đoạn văn bản dài?
2. Công thức điểm truy hồi lai cộng 3,0 cho Điều khớp và 0,4 cho mỗi từ khóa: các hệ số này được chọn thế nào?
3. HNSW với M = 8, efConstruction = 64 khác giá trị mặc định của Milvus thế nào, và đổi lại được gì?

**2.3. Neo4j**
1. Neo4j lưu gì mà Milvus không lưu được?
2. Truy vấn Cypher của hệ thống lấy ghi chú lịch sử sửa đổi như thế nào?
3. Nếu Neo4j không truy cập được, hệ thống phản ứng ra sao, và vì sao chọn cách đó?

**2.4. Qwen và API tương thích OpenAI**
1. Vì sao dùng Qwen 4B chạy trên máy chủ riêng thay vì một API thương mại?
2. Nhiệt độ 0,2 và giới hạn 2.048 token được chọn thế nào?
3. Chế độ suy nghĩ được bật khi nào, và ảnh hưởng gì tới thời gian phản hồi?

**2.5. LangGraph**
1. Bảy nút của đồ thị là gì, nút nào gọi mô hình ngôn ngữ?
2. Cạnh có điều kiện quay lại tác tử tổng hợp có giới hạn số vòng không?
3. Vì sao dùng nhiều tác tử thay vì một lời gọi mô hình duy nhất?

**2.6. Nền tảng phát triển ứng dụng web**
1. Vì sao tách dịch vụ AI bằng Python khỏi máy chủ backend NestJS?
2. Redis lưu gì, với thời hạn bao lâu?
3. Vì sao chọn MySQL thay cho SQL Server dùng ở giai đoạn đầu?

**2.7. Xác thực và bảo mật**
1. PBKDF2 với 1.000 vòng lặp so với khuyến nghị của OWASP thế nào, và nhóm xử lý khoảng cách đó ra sao?
2. Khóa API được lưu như thế nào, và vì sao không lưu khóa gốc?
3. Luồng OAuth 2.0 của hệ thống chống giả mạo yêu cầu bằng tham số nào?

**2.8. SePay và webhook**
1. Webhook của SePay được xác thực bằng những bước nào?
2. Vì sao giới hạn lệch thời gian 300 giây?
3. Hệ thống làm gì nếu số tiền trong webhook khác số tiền của đơn?

**2.9. Docker Compose**
1. Chín dịch vụ trong Compose là gì, và dịch vụ nào chiếm nhiều bộ nhớ nhất?
2. Tổng giới hạn bộ nhớ khoảng 10,9 GB có chạy được trên máy chủ đích của nhóm không?
3. Etcd và MinIO đóng vai trò gì với Milvus?

**2.10. Tiểu kết chương 2**
1. Công nghệ nào trong chương là cốt lõi cho mục tiêu của đồ án, công nghệ nào chỉ là nền tảng?
2. Mỗi lựa chọn công nghệ có lý do của nhóm ghi trong văn bản chưa?
3. Chương 2 chuẩn bị những khái niệm nào cho Chương 3?
