# Thuật ngữ / Terms

Mỗi khái niệm một cách gọi, dùng thống nhất trong văn bản, bảng và nhãn hình. Thêm dòng khi đặt tên cho một khái niệm mới; sinh viên quyết định tên dùng.
One name per concept, used the same way in the text, tables and figure labels. Add a row when a new concept is named; the student decides which name to use.

> Trạng thái: **đề xuất** ngày 2026-12-03, rút từ mã nhánh main (`ef20a44`), chờ nhóm duyệt. Muốn đổi tên nào thì sửa ở đây trước, rồi mới sửa văn bản.

| Dùng / Use | Không dùng / Avoid | Nghĩa, ghi chú / Meaning, note |
|---|---|---|
| sinh câu trả lời tăng cường truy hồi (RAG) | "RAG pipeline" trong câu văn | Kỹ thuật cho mô hình ngôn ngữ sinh câu trả lời dựa trên các đoạn văn bản được truy hồi. Viết đầy đủ ở lần đầu, sau đó dùng "RAG". |
| truy hồi lai | tìm kiếm lai, hybrid RAG, hybrid search | Truy hồi vector trên Milvus và BM25, hợp nhất bằng RRF, ưu tiên Điều được nêu đích danh, lọc theo ngưỡng bằng chứng, rồi bổ sung ghi chú lịch sử sửa đổi từ Neo4j (mã tại `c65bc37`; cách cộng điểm cũ đã bỏ) |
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
| backend | máy chủ backend, server NestJS | Ứng dụng NestJS; hệ thống chỉ có một máy chủ AWS |
| mã phiên hội thoại, mã phiên đăng nhập | mã phiên (khi chưa rõ loại) | Mã của phiên chatbot; mã ngẫu nhiên trong JWT dùng để thu hồi |
| ứng dụng web | frontend (trong câu văn) | Ứng dụng React (Vite) |
| ghi chú lịch sử sửa đổi | historical note | Ghi chú về Điều đã được sửa đổi, lưu trong Neo4j |
| Điều, Khoản, Điểm | điều, khoản (viết thường khi chỉ đơn vị văn bản) | Viết hoa khi chỉ đơn vị cấu trúc của văn bản pháp luật |
| gói Free, Plus, Pro, Max | `free`, `plus`, `pro`, `max` (trong câu văn), premium, business | Các gói trong `subscription.service.ts` |
| gói trả phí | gói VIP | Gồm Plus, Pro, Max |
| hạn mức token | quota | Số token mỗi ngày theo gói |
| cổng thanh toán SePay | VNPay | Hệ thống chỉ tích hợp SePay. "IPN" chỉ dùng khi thuật lại tài liệu cổng thanh toán của SePay (mục 2.8), không dùng để gọi webhook của hệ thống |
| webhook | IPN, callback | SePay gọi `POST /hooks/sepay-payment` để báo kết quả thanh toán |
| quản trị viên | admin (trong câu văn) | |
| người dùng | khách hàng, customer | Tài khoản đã đăng nhập |
| khách | guest | Người truy cập chưa đăng nhập |
| nhóm | chúng tôi, chúng em (trong thân bài) | Chủ thể của câu văn khi cần |
| giao diện lập trình ứng dụng (API) | — | Viết đầy đủ ở lần đầu (mục 1.3), sau đó dùng "API" |
| văn bản hợp nhất | — | Ví dụ Văn bản hợp nhất số 68/VBHN-VPQH |
| Bộ pháp điển | — | Bộ pháp điển Việt Nam |
| bộ truy hồi, bộ sinh | retriever, generator | Hai thành phần của RAG tổng quát (mục 2.1) |
| tìm kiếm lân cận gần đúng (ANN) | — | Mục 2.2 |
| chưng cất tri thức | knowledge distillation | Mục 2.2 |
| đồ thị thuộc tính; nút; quan hệ; nhãn | property graph; node; relationship; label | Mục 2.3 |
| chế độ suy nghĩ | thinking mode | Mục 2.4 |
| trạng thái; cạnh; cạnh có điều kiện; bộ lưu trạng thái | state; edge; conditional edge; checkpointer | Khái niệm LangGraph (mục 2.5) |
| kho khóa-giá trị | key-value store | Redis (mục 2.6) |
| luồng mã ủy quyền | authorization code flow | OAuth 2.0 (mục 2.7) |
| endpoint | điểm cuối | **Chờ nhóm chọn một tên**: Chương 2 hiện dùng cả hai |
| cửa sổ nhúng | window | Phần của một đoạn văn bản vừa 128 token, lặp lại tiêu đề; mỗi cửa sổ là một dòng Milvus (mục 2.2) |
| ngưỡng bằng chứng | evidence gate | Điều kiện để đoạn được đưa vào ngữ cảnh: Điều được nêu đích danh, cosine ≥ 0,45 hoặc độ phủ từ khóa ≥ 0,5 (mục 2.2) |
| độ phủ từ khóa | lexical coverage | Tỉ lệ tổng IDF của từ trong câu hỏi có mặt trong đoạn (mục 2.2) |
| hợp nhất thứ hạng RRF | rank fusion | Reciprocal Rank Fusion (mục 2.2) |
