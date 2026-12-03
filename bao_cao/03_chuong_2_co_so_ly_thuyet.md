# CHƯƠNG 2. CƠ SỞ LÝ THUYẾT VÀ CÔNG NGHỆ {#sec:c2}

Chương này trình bày các khái niệm và công nghệ mà hệ thống thực sự sử dụng, để người đọc theo dõi được phần thiết kế ở Chương 3. Với mỗi nội dung, chương nêu khái niệm, vai trò của nó trong hệ thống, các phương án thay thế mà nhóm đã ghi nhận và lý do lựa chọn. Chương không tóm tắt lại tài liệu của từng công nghệ. Mọi mô tả về hệ thống ở đây chỉ áp dụng cho nhánh `main` của mã nguồn, trong đó mô hình ngôn ngữ lớn chạy trên máy chủ riêng của nhóm và cổng thanh toán là SePay.

## 2.1. Sinh câu trả lời tăng cường truy hồi (RAG) {#sec:c2-rag}

Mô hình ngôn ngữ lớn (large language model, LLM) lưu tri thức trong tham số của mô hình. Cách lưu này khó cập nhật và khó chỉ ra nguồn của một khẳng định, nên hiệu quả giảm ở các tác vụ đòi hỏi nhiều tri thức [@lewis2020rag]. Lewis và cộng sự đề xuất sinh câu trả lời tăng cường truy hồi (retrieval-augmented generation, RAG): trước khi sinh, hệ thống truy hồi từ một kho văn bản bên ngoài các đoạn liên quan đến câu hỏi, rồi đưa cả câu hỏi và các đoạn đó cho bộ sinh [@lewis2020rag]. Trong bài báo gốc, bộ truy hồi là một bộ truy hồi vector dày (dense) trên chỉ mục Wikipedia và bộ sinh là một mô hình seq2seq tiền huấn luyện. Hệ thống của đồ án giữ nguyên nguyên lý hai bước này nhưng dùng các thành phần khác, và không huấn luyện thêm mô hình nào.

@fig:c2-rag mô tả luồng RAG tổng quát. Câu hỏi được mã hóa để tìm các đoạn gần nhất trong kho văn bản đã lập chỉ mục (bước 1 đến 3). Các đoạn tìm được làm ngữ cảnh, cùng câu hỏi đưa vào bộ sinh (bước 4), và bộ sinh trả về câu trả lời (bước 5). Chất lượng câu trả lời vì vậy phụ thuộc vào hai khâu liên tiếp: bộ truy hồi có tìm đúng đoạn hay không, và bộ sinh có bám vào các đoạn đó hay không.

![Luồng sinh câu trả lời tăng cường truy hồi (RAG) tổng quát. Phỏng theo [@lewis2020rag]](hinh/out/c2_rag.svg){#fig:c2-rag width=11.6cm}

Trong hệ thống, văn bản pháp luật lâm nghiệp được chia thành các đoạn văn bản (chunk), thường là một Khoản hoặc một Điều, và lưu trong cơ sở dữ liệu vector. Bộ truy hồi là bước truy hồi lai, kết hợp tìm kiếm vector với điểm theo số Điều và từ khóa, rồi bổ sung ghi chú lịch sử sửa đổi từ cơ sở dữ liệu đồ thị (mục @sec:c2-vector và @sec:c2-neo4j). Bộ sinh là mô hình ngôn ngữ Qwen (mục @sec:c2-llm), được yêu cầu trích dẫn Điều, Khoản và tên văn bản, và chỉ dùng ngữ cảnh đã truy hồi. Luồng cụ thể giữa các bước được trình bày ở Chương 3.

Các phương án khác cho cùng bài toán là dùng trực tiếp LLM mà không truy hồi, hoặc tinh chỉnh LLM trên văn bản pháp luật. Hệ thống không có thành phần huấn luyện hay tinh chỉnh mô hình, nên cả hai phương án đều không được hiện thực. [MISSING: lý do nhóm chọn RAG thay vì dùng LLM trực tiếp hoặc tinh chỉnh, xem câu hỏi cuối]
