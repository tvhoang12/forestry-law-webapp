# KẾT LUẬN VÀ KIẾN NGHỊ {#sec:ket-luan .unnumbered}

## Kết quả đạt được {.unnumbered}

- Xây dựng kho dữ liệu pháp luật lâm nghiệp gồm 29 văn bản, chia thành 4.787 đoạn theo Điều, Khoản, kèm ghi chú lịch sử sửa đổi.
- Xây dựng truy hồi lai kết hợp tìm kiếm vector trên Milvus với BM25, hợp nhất bằng RRF và bổ sung ghi chú sửa đổi từ Neo4j.
- Xây dựng chatbot đa tác tử bằng LangGraph với mô hình Qwen3.5-4B, trả lời chỉ từ ngữ cảnh truy hồi và trích dẫn Điều, Khoản.
- Xây dựng ứng dụng web cho khách, người dùng và quản trị viên: tài khoản, tra cứu văn bản, tin tức, lịch sử hội thoại, đề xuất và duyệt nội dung.
- Xây dựng gói dịch vụ có hạn mức token mỗi ngày và thanh toán qua SePay.
- Triển khai toàn bộ hệ thống bằng Docker Compose trên một máy chủ AWS, truy cập tại https://forestrylaw.app/.

Mức đạt của từng mục tiêu được đánh giá ở [mục 5.5](#sec:c5-danh-gia).

## Hướng phát triển {.unnumbered}

- Xây dựng dữ liệu RAG có giải thích của chuyên gia pháp luật.
- Khai thác thêm quan hệ giữa các văn bản trong đồ thị Neo4j.
- Cập nhật kho văn bản khi có văn bản pháp luật mới.
