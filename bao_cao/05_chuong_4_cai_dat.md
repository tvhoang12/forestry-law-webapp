# CHƯƠNG 4. CÀI ĐẶT HỆ THỐNG {#sec:c4}

Chương này trình bày cách thiết kế ở [Chương 3](#sec:c3) được cài đặt: môi trường và thư viện, cách cài đặt dịch vụ AI, máy chủ backend và ứng dụng web, cách đóng gói và triển khai, và những điểm mã nguồn khác với thiết kế. Nội dung mô tả mã nguồn tại commit `c65bc37` của nhánh `main`, phiên bản sẽ được đóng băng bằng thẻ [MISSING: tên tag git của phiên bản đánh giá]. Các khái niệm và công nghệ đã trình bày ở [Chương 2](#sec:c2) không được nhắc lại.

## 4.1. Môi trường cài đặt {#sec:c4-moi-truong}

Máy chủ backend và ứng dụng web chạy trên Node.js 20, còn dịch vụ AI chạy trên Python 3.11. Phiên bản thư viện Node.js được khóa trong hai tệp `package-lock.json`, một của máy chủ backend và một của ứng dụng web. Hai tệp này nằm trong git, và lệnh `npm ci` khi dựng image cài đúng các phiên bản đã khóa. Thư viện Python được ghi trong `ai-engine/requirements.txt`. Phần lớn thư viện trong tệp này có phiên bản cố định, nhưng các thư viện mà chúng phụ thuộc thì không được khóa. Vì vậy, hai lần dựng image cách xa nhau có thể cài các phiên bản khác nhau. @tbl:c4-thu-vien liệt kê các thư viện chính.

| Thành phần | Thư viện | Phiên bản | Dùng để |
|---|---|---|---|
| Máy chủ backend | NestJS (`@nestjs/core`) | 11.1.28 | Module, controller, guard, pipe |
| | Express | 5.2.1 | Máy chủ HTTP bên dưới NestJS |
| | TypeScript | 5.9.3 | Biên dịch mã nguồn |
| | mysql2 | 3.23.3 | Kết nối MySQL |
| | ioredis | 6.0.0 | Kết nối Redis |
| | jsonwebtoken | 9.0.3 | Ký và kiểm tra JWT |
| | class-validator | 0.14.4 | Kiểm tra DTO |
| | sepay-pg-node | 1.0.0 | Ký biểu mẫu thanh toán SePay |
| Ứng dụng web | React | 18.3.1 | Giao diện |
| | react-router-dom | 6.30.6 | Định tuyến phía trình duyệt |
| | Vite | 5.4.21 | Dựng bản phát hành |
| | TipTap (`@tiptap/react`) | 3.32.0 | Trình soạn thảo nội dung của quản trị viên |
| Dịch vụ AI | FastAPI | 0.115.6 | Endpoint HTTP |
| | Uvicorn | 0.34.0 | Máy chủ ASGI chạy FastAPI |
| | Pydantic | 2.10.6 | Kiểm tra thân yêu cầu |
| | sentence-transformers | 3.4.1 | Nạp và chạy mô hình embedding |
| | PyTorch, bản cho CPU | 2.6.0 | Nền tính toán của mô hình embedding |
| | pymilvus | 2.5.6 | Truy vấn Milvus |
| | neo4j (driver Python) | 5.28.1 | Truy vấn Neo4j |
| | LangGraph | 0.2.74 | Đồ thị tác tử |

: Thư viện chính và phiên bản tại commit c65bc37 {#tbl:c4-thu-vien}

Máy chủ backend còn khai báo ba thư viện `@zilliz/milvus2-sdk-node`, `neo4j-driver` và `@xenova/transformers`. Module chatbot dùng hai thư viện đầu để kiểm tra trạng thái Milvus và Neo4j. Thư viện thứ ba chỉ được một script nạp dữ liệu cũ dùng ([mục 4.3](#sec:c4-backend)).

**Image của các dịch vụ dữ liệu.** Etcd và Milvus chạy từ image có số phiên bản cụ thể, lần lượt là v3.5.5 và v2.4.1. Image MinIO được ghim theo mã băm (digest). Image của MySQL (`mysql:8.0`), Redis (`redis:7-alpine`), Neo4j (`neo4j:5-community`) và Nginx (`nginx:alpine`) chỉ ghi phiên bản chính. Do đó, phiên bản thực tế của bốn image này phụ thuộc vào thời điểm image được kéo về máy chủ. [MISSING: phiên bản image đang chạy trên máy chủ, đọc bằng `docker image inspect`]

**Mô hình.** Mô hình embedding được chọn bằng biến `EMBEDDING_MODEL_NAME`. Các tệp cấu hình mẫu đặt biến này là `sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2` ([mục 2.2](#sec:c2-vector)). Mô hình embedding chạy trên CPU ngay trong dịch vụ AI, nên image chỉ cài bản PyTorch cho CPU. Mô hình ngôn ngữ chạy trên máy chủ riêng của nhóm và được gọi qua API tương thích OpenAI ([mục 2.4](#sec:c2-llm)). Tên mô hình mặc định trong tệp Compose là `Qwen/Qwen3.5-4B`. [MISSING: giá trị `EMBEDDING_MODEL_NAME` và `TUNNEL_MODEL_NAME` trên máy chủ thật; phần mềm phục vụ mô hình ngôn ngữ (vLLM, llama.cpp server hay phần mềm khác) và phiên bản; GPU và cấu hình của máy chủ mô hình]

[MISSING: hệ điều hành và công cụ nhóm dùng khi phát triển, nếu khoa yêu cầu nêu môi trường phát triển]
