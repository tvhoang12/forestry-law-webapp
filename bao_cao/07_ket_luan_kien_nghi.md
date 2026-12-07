# KẾT LUẬN VÀ KIẾN NGHỊ {#sec:ket-luan .unnumbered}

## Kết quả đạt được {.unnumbered}

Đồ án đã xây dựng hệ thống hỏi đáp pháp luật lâm nghiệp bằng tiếng Việt, gồm ứng dụng web cho khách, người dùng và quản trị viên, máy chủ backend NestJS và dịch vụ AI FastAPI. Kho dữ liệu gồm 29 văn bản, chia thành 4.787 đoạn theo Điều và Khoản. Truy hồi lai kết hợp tìm kiếm vector trên Milvus với BM25, hợp nhất bằng RRF và bổ sung ghi chú sửa đổi từ Neo4j. Câu trả lời do mô hình Qwen sinh trong đồ thị đa tác tử LangGraph, chỉ từ ngữ cảnh truy hồi và không có đường trả lời dự phòng. Hệ thống có gói dịch vụ với hạn mức token mỗi ngày, thanh toán qua SePay, khóa API cho nhà phát triển, và được đóng gói thành chín dịch vụ chạy bằng Docker Compose. Mức độ đạt của từng mục tiêu O1 đến O8 được đánh giá ở [mục 5.9](#sec:c5-danh-gia).

## Hạn chế {.unnumbered}

- Bộ câu hỏi đánh giá truy hồi chỉ có 42 câu, chưa có người kiểm tra nhãn, và ngưỡng độ phủ từ khóa được hiệu chỉnh trên chính bộ này ([mục 5.8](#sec:c5-do-tin-cay)).
- Đồ án chưa có khảo sát nhu cầu của người dùng thực tế.
- Mô hình Qwen 4 tỷ tham số chạy trên một GPU, nên thời gian phản hồi phụ thuộc vào máy chủ mô hình.
- Một số điểm mã khác với thiết kế ([mục 4.6](#sec:c4-khac-biet)). [MISSING: liệt kê điểm nào còn tồn tại sau khi nhóm sửa mã trước khi gắn thẻ]

## Hướng phát triển {.unnumbered}

- Xây dựng dữ liệu RAG có giải thích từ các chuyên gia pháp luật, để câu trả lời bám sát thực tế và có căn cứ từ chuyên gia.
- Soạn bộ câu hỏi kiểm tra độc lập, có chuyên gia gán nhãn, và đánh giá câu trả lời với nhiều người chấm.
- Khai thác thêm quan hệ giữa các văn bản trong đồ thị Neo4j, thay vì chỉ tra ghi chú sửa đổi.
- Cập nhật kho văn bản khi có văn bản mới, ví dụ Nghị định 146/2026/NĐ-CP về xử phạt vi phạm hành chính trong lĩnh vực lâm nghiệp, chưa có trong kho hiện tại.
