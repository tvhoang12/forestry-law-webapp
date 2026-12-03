# Thuật ngữ / Terms

Mỗi khái niệm một cách gọi, dùng thống nhất trong văn bản, bảng và nhãn hình. Thêm dòng khi đặt tên cho một khái niệm mới; sinh viên quyết định tên dùng.
One name per concept, used the same way in the text, tables and figure labels. Add a row when a new concept is named; the student decides which name to use.

> Trạng thái: **đề xuất** ngày 2026-12-03, rút từ mã nhánh main (`ef20a44`), chờ nhóm duyệt. Muốn đổi tên nào thì sửa ở đây trước, rồi mới sửa văn bản.

| Dùng / Use | Không dùng / Avoid | Nghĩa, ghi chú / Meaning, note |
|---|---|---|
| sinh câu trả lời tăng cường truy hồi (RAG) | "RAG pipeline" trong câu văn | Kỹ thuật cho mô hình ngôn ngữ sinh câu trả lời dựa trên các đoạn văn bản được truy hồi. Viết đầy đủ ở lần đầu, sau đó dùng "RAG". |
| truy hồi lai | tìm kiếm lai, hybrid RAG, hybrid search | Truy hồi vector trên Milvus, cộng điểm theo số Điều và từ khóa, rồi bổ sung ghi chú lịch sử sửa đổi từ Neo4j |
| đoạn văn bản | khối, chunk (đứng riêng) | Đơn vị lưu trong Milvus, thường là một Khoản hoặc một Điều. Lần đầu ghi "đoạn văn bản (chunk)". |
| kho dữ liệu pháp luật | corpus, kho tri thức | Tập đoạn văn bản đã nạp vào Milvus |
| vector nhúng | embedding vector | Vector 384 chiều biểu diễn một đoạn văn bản hoặc câu hỏi |
| mô hình embedding | mô hình nhúng | `paraphrase-multilingual-MiniLM-L12-v2` |
| mô hình ngôn ngữ lớn (LLM) | mô hình AI (khi nói về LLM) | Qwen 4B chạy trên máy chủ riêng, gọi qua API tương thích OpenAI |
| cơ sở dữ liệu vector Milvus | vector DB | |
| cơ sở dữ liệu đồ thị Neo4j | graph DB | |
| tác tử | agent (trong câu văn) | Một bước trong luồng LangGraph có gọi LLM |
| điều phối đa tác tử | multi-agent orchestration | Luồng LangGraph trong dịch vụ AI |
| tác tử định tuyến | supervisor, router | Node `supervisor_router` |
| tác tử viết lại câu hỏi | rewriter | Node `context_rewriter` |
| bước truy hồi lai | retriever node | Node `hybrid_retriever`, không gọi LLM |
| bước phân tích ngữ cảnh | context analyzer | Node `context_analyzer`, không gọi LLM |
| tác tử tổng hợp | synthesis agent | Node `legal_synthesis` |
| tác tử kiểm duyệt | auditor | Node `compliance_auditor` |
| tác tử trò chuyện | chitchat | Node `chitchat_service` |
| dịch vụ AI | ai-engine, lõi AI, AI service | Dịch vụ FastAPI (Python) chạy cổng 8001 |
| máy chủ backend | server NestJS | Ứng dụng NestJS |
| ứng dụng web | frontend (trong câu văn) | Ứng dụng React (Vite) |
| ghi chú lịch sử sửa đổi | historical note | Ghi chú về Điều đã được sửa đổi, lưu trong Neo4j |
| Điều, Khoản, Điểm | điều, khoản (viết thường khi chỉ đơn vị văn bản) | Viết hoa khi chỉ đơn vị cấu trúc của văn bản pháp luật |
| gói dịch vụ `free`, `plus`, `pro`, `max` | premium, business | Các gói trong `subscription.service.ts` |
| gói trả phí | gói VIP | Gồm `plus`, `pro`, `max` |
| hạn mức token | quota | Số token mỗi ngày theo gói |
| khóa API | API key (trong câu văn) | Khóa có tiền tố `flapikey-` |
| cổng thanh toán SePay | VNPay, IPN | Hệ thống chỉ tích hợp SePay |
| webhook | IPN, callback | SePay gọi `POST /hooks/sepay-payment` để báo kết quả thanh toán |
| quản trị viên | admin (trong câu văn) | |
| người dùng | khách hàng, customer | Tài khoản đã đăng nhập |
| khách | guest | Người truy cập chưa đăng nhập |
| nhóm | chúng tôi, chúng em (trong thân bài) | Chủ thể của câu văn khi cần |
