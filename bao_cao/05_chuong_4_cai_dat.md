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

## 4.2. Dịch vụ AI {#sec:c4-ai}

Mã của dịch vụ AI nằm trong thư mục `ai-engine/`, gồm ba phần: mã phục vụ yêu cầu trong `src/`, các script dữ liệu và đánh giá trong `scripts/`, và tệp kho `corpus/rag_corpus.json`. @tbl:c4-ai-tep liệt kê các tệp của phần phục vụ.

| Tệp | Nội dung |
|---|---|
| `src/config.py` | Đọc và kiểm tra biến môi trường |
| `src/main.py` | Khởi động dịch vụ; endpoint `/health` |
| `src/routers/api_v1.py` | Bốn endpoint `/api/v1/...`; kiểm tra thân yêu cầu; đổi lỗi thành mã HTTP |
| `src/services/embedding_service.py` | Nạp mô hình embedding, tính vector |
| `src/services/rag_service.py` | Kết nối Milvus và Neo4j; dựng kho BM25; truy hồi lai |
| `src/services/hybrid_ranker.py` | BM25, hợp nhất RRF, ngưỡng bằng chứng, ưu tiên Điều được nêu đích danh |
| `src/services/corpus_store.py`, `legal_text.py` | Đọc và kiểm tra tệp kho; ghép đoạn văn bản thành ngữ cảnh |
| `src/services/llm_service.py` | Gọi mô hình ngôn ngữ |
| `src/services/multi_agent_graph.py` | Đồ thị tác tử LangGraph |

: Các tệp mã phục vụ của dịch vụ AI {#tbl:c4-ai-tep}

**Cấu hình.** `config.py` đọc biến môi trường một lần, khi dịch vụ khởi động. Thiếu một biến bắt buộc thì dịch vụ không khởi động. Các biến bắt buộc gồm tên mô hình embedding, địa chỉ Milvus, tên collection và thông tin kết nối Neo4j. Các tham số truy hồi có miền giá trị cho phép: số đoạn đưa vào ngữ cảnh từ 1 đến 20, các ngưỡng bằng chứng từ 0 đến 1, số ứng viên và hằng số k của RRF từ 1 đến 1.000. Giá trị ngoài miền cũng làm dịch vụ dừng ngay khi khởi động, thay vì chạy với một cấu hình sai.

**Khởi động.** Khi khởi động, dịch vụ làm ba bước theo thứ tự:

1. nạp mô hình embedding, chờ tối đa 120 giây;
2. kết nối Milvus và Neo4j, nạp collection, kiểm tra lược đồ của collection, rồi đọc các đoạn văn bản trong collection để dựng kho BM25 trong bộ nhớ ([mục 3.5.2](#sec:c3-du-lieu-milvus));
3. kiểm tra cấu hình nhà cung cấp mô hình ngôn ngữ, rồi dựng đồ thị tác tử.

Nếu mô hình embedding không nạp được, hoặc cấu hình nhà cung cấp mô hình sai, dịch vụ dừng. Nếu Milvus hay Neo4j chưa sẵn sàng, dịch vụ vẫn chạy và kết nối lại khi có yêu cầu truy hồi. Nếu máy chủ mô hình ngôn ngữ không trả lời lúc khởi động, dịch vụ chỉ ghi cảnh báo, và các lượt hỏi đáp lỗi cho tới khi máy chủ mô hình chạy lại.

Endpoint `/health` trả mã 200 chỉ khi bốn thành phần đều sẵn sàng: mô hình embedding, kết nối Milvus, collection và kho BM25. Nếu không, nó trả 503 kèm trạng thái của từng thành phần. Trạng thái của Neo4j và của máy chủ mô hình có trong phản hồi nhưng không nằm trong điều kiện trên. Vì vậy dịch vụ vẫn báo sẵn sàng khi Neo4j ngừng, còn các lượt hỏi đáp khi đó lỗi với mã 503 (@tbl:c3-loi-hoi-dap). Docker dùng endpoint này để kiểm tra sức khỏe container, và máy chủ backend chỉ khởi động sau khi dịch vụ AI khỏe ([mục 4.5](#sec:c4-trien-khai)).

**Mô hình embedding.** `embedding_service.py` nạp mô hình bằng thư viện sentence-transformers trên CPU, và chuẩn hóa mỗi vector về độ dài 1. PyTorch được đặt dùng 2 luồng tính toán. Dịch vụ chạy một tiến trình Uvicorn duy nhất (`--workers 1`), và mô hình cùng kho BM25 nằm trong bộ nhớ của tiến trình này.

**Gọi mô hình ngôn ngữ.** `llm_service.py` gửi yêu cầu `POST /v1/chat/completions` tới máy chủ mô hình bằng mô-đun `urllib` của thư viện chuẩn Python. Mỗi lần gọi chờ tối đa `TUNNEL_TIMEOUT` giây, mặc định 120 giây. Yêu cầu mang danh sách tin nhắn, nhiệt độ, số token sinh tối đa, và tùy chọn `chat_template_kwargs.enable_thinking` để bật hay tắt chế độ suy nghĩ của Qwen. Phần suy nghĩ nằm trong thẻ `<think>` bị bỏ khỏi câu trả lời. Số token được lấy từ trường `usage` của phản hồi, và máy chủ backend dùng tổng số này để trừ token ([mục 3.9](#sec:c3-goi)). Lỗi HTTP, lỗi kết nối, quá thời gian chờ và phản hồi sai định dạng đều được gom thành một loại lỗi, mà endpoint đổi thành mã 502.

Mã còn một chế độ chạy mô hình ngay trong tiến trình (`LLM_PROVIDER=local`), dùng thư viện llama-cpp-python. Tuy nhiên, dòng cài thư viện này trong `requirements.txt` đang bị chú thích, nên trong image chỉ chế độ gọi máy chủ từ xa chạy được. Nếu chọn chế độ `local` khi chạy từ image, dịch vụ dừng ngay lúc khởi động.

**Đồ thị tác tử.** `multi_agent_graph.py` dựng đồ thị một lần khi khởi động, như @lst:c4-do-thi.

```{#lst:c4-do-thi .python caption="Dựng đồ thị tác tử (rút gọn từ multi_agent_graph.py)"}
workflow = StateGraph(MultiAgentState)
workflow.add_node("supervisor_router", self._node_supervisor_router)
workflow.add_node("context_rewriter", self._node_context_rewriter)
workflow.add_node("hybrid_retriever", self._node_hybrid_retriever)
workflow.add_node("context_analyzer", self._node_context_analyzer)
workflow.add_node("legal_synthesis", self._node_legal_synthesis)
workflow.add_node("compliance_auditor", self._node_compliance_auditor)
workflow.add_node("chitchat_service", self._node_chitchat_service)

workflow.add_edge(START, "supervisor_router")
workflow.add_conditional_edges("supervisor_router", route_by_intent, {...})
workflow.add_edge("context_rewriter", "hybrid_retriever")
workflow.add_edge("hybrid_retriever", "context_analyzer")
workflow.add_edge("context_analyzer", "legal_synthesis")
workflow.add_edge("legal_synthesis", "compliance_auditor")

def route_after_audit(state):
    passed = state.get("critique_passed", True)
    iteration = state.get("iteration_count", 1)
    if not passed and iteration < 2 and state.get("user_tier", "free") == "paid":
        return "legal_synthesis"
    return END

workflow.add_conditional_edges("compliance_auditor", route_after_audit, {...})
workflow.add_edge("chitchat_service", END)
self._graph = workflow.compile()
```

Tên nút trong mã ứng với các vai trò ở [mục 3.7.2](#sec:c3-do-thi-tac-tu) như sau:

- `supervisor_router`: tác tử định tuyến;
- `context_rewriter`: tác tử viết lại câu hỏi;
- `hybrid_retriever`: bước truy hồi lai;
- `context_analyzer`: bước phân tích ngữ cảnh;
- `legal_synthesis`: tác tử tổng hợp;
- `compliance_auditor`: tác tử kiểm duyệt;
- `chitchat_service`: tác tử trò chuyện.

Hàm `route_after_audit` chỉ cho quay lại tác tử tổng hợp khi đủ ba điều kiện: bản nháp không đạt, đang ở vòng đầu, và gói là trả phí. Vì vậy mỗi lượt có nhiều nhất hai vòng tổng hợp. Đồ thị được biên dịch mà không kèm bộ lưu trạng thái ([mục 3.7.2](#sec:c3-do-thi-tac-tu)).

**Script dữ liệu.** `scripts/rag_pipeline.py` là điểm vào của luồng nạp ở [mục 3.6](#sec:c3-kho). Nó có các lệnh `extract`, `build`, `validate`, `milvus`, `neo4j`, và hai lệnh gộp: `ingest` chạy `validate`, `milvus`, `neo4j`; `all` chạy `build` rồi ba bước đó. Lệnh này gọi năm script khác:

- `build_rag_corpus.py`, `legal_parser.py` và `normalize_rag_data.py` để dựng tệp kho;
- `json_to_milvus.py` và `corpus_to_neo4j.py` để nạp tệp kho vào Milvus và Neo4j.

Script đánh giá truy hồi `evaluate_retrieval.py` dùng lại cách nhúng của `json_to_milvus.py`. Mười bốn script còn lại trong thư mục `scripts/` không được luồng nạp gọi tới; ví dụ `crawl_tvpl_documents.py` là script thu thập văn bản.

## 4.3. Máy chủ backend {#sec:c4-backend}

Mã của máy chủ backend nằm trong `backend/src/`, chia ba lớp:

- `core/`: kết nối MySQL (`database/`), kết nối Redis (`redis/`) và gửi thư (`mail/`);
- `common/`: các guard, tiện ích bảo mật, bộ lọc lỗi và tiện ích dùng chung;
- `modules/`: chín module nghiệp vụ, mỗi module gồm controller, service và các lớp DTO. Thư mục `modules/appointments/` của tính năng đặt lịch tư vấn còn trong mã nhưng không được nạp ([mục 3.1](#sec:c3-tac-nhan)).

**Khởi động.** Trước khi nhận yêu cầu, `main.ts` cấu hình ứng dụng như sau:

- kiểm tra biến `JWT_EXPIRES_IN`: giá trị sai định dạng làm máy chủ dừng ngay, thay vì lỗi ở lần đăng nhập đầu tiên;
- đặt `trust proxy` bằng 1, để địa chỉ IP của người dùng được lấy từ giá trị cuối của tiêu đề `X-Forwarded-For` do Nginx ghi;
- phục vụ các tệp tải lên trong thư mục `uploads/` kèm tiêu đề `X-Content-Type-Options: nosniff`. Trừ tệp PDF, các tệp này còn kèm một chính sách nội dung (Content-Security-Policy) chặn mọi script;
- giới hạn thân yêu cầu 15 MB;
- gắn tiền tố `/api` cho mọi đường dẫn, trừ `/`, `/health` và `/hooks/...`;
- bật `ValidationPipe` toàn cục, CORS và Swagger theo các quy ước ở [mục 3.10.1](#sec:c3-api-backend).

Ngoài ra, `app.module.ts` đăng ký một bộ lọc lỗi toàn cục. Bộ lọc này trả lỗi `AiQuotaException` dưới dạng đối tượng `error` đã nêu ở [mục 3.10.1](#sec:c3-api-backend).

**Truy cập MySQL.** Máy chủ backend không dùng ORM. Tệp `core/database/database.provider.ts` là một lớp bọc quanh `mysql2` ([mục 2.6](#sec:c2-web)), gọi theo dạng `request().input(tên, kiểu, giá trị).query(câu SQL)`. Lớp bọc đổi mỗi tham số `@tên` trong câu SQL thành dấu `?` của `mysql2`, theo thứ tự xuất hiện. Nó báo lỗi trong bốn trường hợp:

- câu SQL dùng một tham số chưa được truyền giá trị. Ở MySQL, `@tên` chưa gán là một biến phiên có giá trị NULL, nên nếu không chặn thì câu lệnh vẫn chạy nhưng sai nghĩa;
- tham số là số không hữu hạn hoặc ngày không hợp lệ;
- tham số là object hoặc mảng (R7.2);
- câu SQL còn cú pháp của SQL Server.

Hàm `transaction(work)` chạy `work` trên cùng một kết nối. Nó gọi `COMMIT` khi `work` chạy xong, và `ROLLBACK` khi `work` ném lỗi.

**Trừ token.** @lst:c4-tru-token trích hàm `recordTokenUsage` của module gói dịch vụ. Đây là nơi cài đặt yêu cầu R6.3.

```{#lst:c4-tru-token .typescript caption="Trừ token có khóa dòng trong transaction (rút gọn từ subscription.service.ts)"}
return pool.transaction(async (tx) => {
  const locked = await tx
    .request()
    .input('userId', sql.Int, userId)
    .query('SELECT `tokenBalance` FROM `UserSubscriptions` WHERE `userId` = @userId FOR UPDATE');
  const row = locked.recordset?.[0];
  // ... không có dòng gói thì ném lỗi SUBSCRIPTION_NOT_FOUND

  const tokensBefore = Math.max(0, Number(row.tokenBalance) || 0);
  const tokensCharged = Math.min(tokensBefore, totalTokens);
  const tokensAfter = tokensBefore - tokensCharged;

  await tx.request()
    .input('userId', sql.Int, userId)
    .input('tokenBalance', sql.Int, tokensAfter)
    .input('tokensCharged', sql.Int, tokensCharged)
    .query(`UPDATE \`UserSubscriptions\`
            SET \`tokenBalance\` = @tokenBalance,
                \`dailyTokensUsed\` = \`dailyTokensUsed\` + @tokensCharged, ...
            WHERE \`userId\` = @userId`);
  await this.insertTokenUsageLog(tx.request(), userId, data, totalTokens, tokensBefore, tokensAfter);

  const charge = { tokensCharged, tokensBefore, tokensAfter,
                   isOutOfTokens: tokensAfter < minTokenAsk, ... };
  if (withinTransaction) await withinTransaction(tx, charge);
  return charge;
});
```

Câu `SELECT ... FOR UPDATE` khóa dòng số dư của người dùng cho tới khi transaction kết thúc. Nhờ vậy, hai câu trả lời đồng thời của cùng một người dùng được trừ lần lượt, không ghi đè lên nhau. Số token bị trừ không vượt quá số dư (`Math.min`), nên số dư không bao giờ âm. Hàm `withinTransaction` do module chatbot truyền vào, và lưu câu trả lời trong cùng transaction. Nếu việc lưu lỗi, cả lần trừ token bị hoàn tác, và người dùng nhận lỗi `CHAT_PERSIST_FAILED`.

**Gọi dịch vụ AI.** Module chatbot gọi `POST /api/v1/rag/chat` bằng hàm `fetch` của Node.js, và hủy yêu cầu sau `AI_SERVICE_TIMEOUT` mili giây, mặc định 300.000. Loại gói gửi cho dịch vụ AI được suy ra từ tên gói của người dùng. Tên gói chứa `plus`, `pro` hoặc `max`, hoặc một trong ba chuỗi `enterprise`, `unlimited`, `paid`, thì gửi `paid`. Quản trị viên cũng được gửi `paid`. Các trường hợp còn lại gửi `free`.

**Phiên và bảo mật.** Các tiện ích trong `common/security/` cài đặt những cơ chế ở [mục 3.8](#sec:c3-xac-thuc): băm mật khẩu PBKDF2, phát hành và kiểm tra JWT có `jti`, đọc danh sách thu hồi, đếm số lần đăng nhập sai và lưu mã xác minh. Bộ đếm đăng nhập sai và kho mã xác minh nằm trong bộ nhớ của tiến trình backend, không ở Redis hay MySQL. Chú thích trong mã nêu hai hệ quả của cách này:

- cách này chỉ đúng khi chạy một bản backend, như tệp Compose hiện khai báo;
- khởi động lại backend làm mất mọi mã xác minh đang chờ cùng các bộ đếm.

**Gửi thư.** Tệp `core/mail/mail.service.ts` tự cài giao thức SMTP trên socket của Node.js, không dùng thư viện gửi thư nào. Cổng mặc định là 465. Với cổng này, dịch vụ mở kết nối TLS nhưng tắt việc kiểm tra chứng chỉ của máy chủ thư (`rejectUnauthorized: false`). Với cổng khác, mã không dùng lệnh `STARTTLS`, nên mọi lệnh SMTP, kể cả lệnh đăng nhập `AUTH LOGIN`, đi trên kết nối không mã hóa. Mỗi kết nối chờ tối đa 15 giây.

**Thanh toán.** Thư viện `sepay-pg-node` ký các trường của biểu mẫu thanh toán ([mục 2.8](#sec:c2-sepay)). Thông báo IPN đi vào `POST /hooks/sepay-payment`, một đường dẫn không mang tiền tố `/api`, và được xử lý như ở [mục 3.9.2](#sec:c3-thanh-toan).

**Script nạp dữ liệu cũ.** `package.json` của máy chủ backend khai báo ba script, chạy bằng ts-node từ mã nguồn:

- `seed:news` nạp tin tức mẫu vào bảng `News`;
- `seed:mysql` ghi các đoạn của Luật Lâm nghiệp vào bảng `LegalChunks`;
- `seed:rag` dựng một collection Milvus và một đồ thị Neo4j, bằng mô hình embedding chạy trong Node.js (`@xenova/transformers`).

Cả ba script không thuộc luồng nạp của dịch vụ AI. Image của máy chủ backend chỉ cài thư viện chạy, không có ts-node, nên các script này không chạy được trong container. Hệ quả khi chạy `seed:rag` với cấu hình hiện tại được nêu ở [mục 4.6](#sec:c4-khac-biet).

## 4.4. Ứng dụng web {#sec:c4-web}

Ứng dụng web là một ứng dụng trang đơn (single-page application) viết bằng React. Vite dựng ứng dụng thành các tệp tĩnh, và Nginx phục vụ các tệp đó. Mã trong `frontend/src/` được chia như sau:

- `features/`: theo chức năng, gồm tài khoản, đăng nhập, chatbot, văn bản, tin tức và gói dịch vụ;
- `pages/`: trang chủ và các trang quản trị;
- `services/`: các hàm gọi API và quản lý phiên.

**Định tuyến.** `App.jsx` khai báo các đường dẫn bằng react-router, chia ba nhóm:

- trang công khai: trang chủ, tin tức, văn bản, chatbot, bảng giá, kết quả thanh toán, và các trang đăng ký, đăng nhập, quên mật khẩu, xác minh mã;
- trang của người dùng: tài khoản và thông tin cá nhân. Các trang này chỉ mở sau khi máy chủ backend xác nhận phiên;
- trang quản trị, dưới `/admin`: tổng quan, tin tức, tài khoản, văn bản, duyệt đề xuất và khóa API, cùng một trang đăng nhập riêng.

Ba đường dẫn `/library`, `/guide` và `/quiz` chỉ chuyển hướng sang trang khác. Việc kiểm tra vai trò ở ứng dụng web chỉ quyết định trang nào được hiển thị. Quyền thật được kiểm tra ở hai nơi: guard của máy chủ backend, và Nginx, vốn chỉ phục vụ trang quản trị ở cổng 8081 ([mục 3.4](#sec:c3-kien-truc)).

**Phiên đăng nhập.** JWT nằm trong cookie HttpOnly, nên mã JavaScript của ứng dụng không đọc được và không lưu token. Khi tải trang, ứng dụng gọi `POST /api/auth/session` để biết người dùng hiện tại. Mọi yêu cầu sau đó gửi kèm cookie (`credentials: "include"`). Khi một yêu cầu nhận mã 401, ứng dụng gọi lại `POST /api/auth/session` để kiểm tra phiên còn hiệu lực hay không.

**Gọi API.** Mọi yêu cầu đi qua một hàm chung trong `services/api.js`. Hàm này đặt thời gian chờ 30 giây cho mỗi yêu cầu; riêng yêu cầu gửi câu hỏi cho chatbot chờ 320 giây. Thời gian chờ giảm dần từ trình duyệt vào trong:

- trình duyệt: 320 giây;
- Nginx: 310 giây;
- máy chủ backend: 300 giây;
- dịch vụ AI: 120 giây cho mỗi lần gọi mô hình.

Nhờ vậy, khi máy chủ backend hết thời gian chờ, mã 504 mà nó trả về tới được giao diện, thay vì bị tầng ngoài cắt trước. Lỗi trả về cho trang giữ ba thông tin: mã HTTP, trường `code` và thời gian phải chờ (`retryAfterSeconds`). Nhờ đó, mỗi trang xử lý riêng được các trường hợp như nhập sai mã xác minh quá số lần hay bị chặn đăng nhập.

**Gửi câu hỏi.** Trên trang chatbot, người dùng chọn một chế độ yêu cầu. Ứng dụng gắn vào đầu câu hỏi một dòng `[Chế độ yêu cầu: ...]`. Khi trang được mở kèm tham số `document` trên địa chỉ, ứng dụng gắn thêm dòng `[Văn bản liên quan: ...]`. Dịch vụ AI bỏ dòng chế độ trước khi truy hồi ([mục 3.7.2](#sec:c3-do-thi-tac-tu)). Dòng văn bản liên quan thì được giữ lại và đi vào truy vấn.

**Giao diện.** [MISSING: ảnh chụp màn hình các trang chính trên bản triển khai: trang chủ, tra cứu văn bản, hội thoại với chatbot có trích dẫn, bảng giá và trang kết quả thanh toán, trang quản trị duyệt đề xuất; mỗi ảnh cắt sát phần được bàn tới, theo docs/figures.md]

## 4.5. Đóng gói và triển khai {#sec:c4-trien-khai}

**Image.** Ba dịch vụ ứng dụng được dựng từ ba Dockerfile:

- máy chủ backend được dựng hai giai đoạn trên `node:20-slim`. Giai đoạn đầu cài đủ thư viện và biên dịch TypeScript. Giai đoạn sau chỉ cài thư viện chạy (`npm ci --omit=dev`), chép mã đã biên dịch và đặt `NODE_ENV=production`;
- ứng dụng web cũng được dựng hai giai đoạn. Giai đoạn đầu dựng bằng Vite trên `node:20-alpine`. Giai đoạn sau chép các tệp tĩnh vào `nginx:alpine`, cùng cấu hình hai server của Nginx;
- dịch vụ AI được dựng một giai đoạn trên `python:3.11-slim`. PyTorch bản CPU được cài trước, từ kho gói riêng của PyTorch, để pip không kéo theo các thư viện CUDA. Image chứa mã, các script và tệp kho `rag_corpus.json`.

Mỗi image có lệnh kiểm tra sức khỏe riêng. Dịch vụ nạp dữ liệu `rag-ingest` dùng lại image của dịch vụ AI, với điểm vào là `scripts/rag_pipeline.py`. Dịch vụ này thuộc profile `ingest`, nên không chạy cùng lệnh `docker compose up`.

**Giới hạn tài nguyên.** @tbl:c4-tai-nguyen ghi giới hạn CPU và bộ nhớ mà tệp Compose đặt cho từng dịch vụ, cùng các tham số bộ nhớ riêng của từng dịch vụ. Đây là mức trần mỗi container được dùng, không phải mức dùng đo được.

| Dịch vụ | CPU | Bộ nhớ (MB) | Tham số riêng |
|---|---|---|---|
| MySQL | 0,75 | 384 | Bộ đệm InnoDB 128 MB; tối đa 50 kết nối |
| Redis | 0,25 | 64 | |
| etcd | 0,25 | 96 | |
| MinIO | 0,50 | 192 | |
| Milvus | 1,00 | 896 | |
| Neo4j | 0,75 | 640 | Heap 128 đến 384 MB; page cache 128 MB |
| Dịch vụ AI | 1,00 | 8.192 | 3 luồng OpenMP và MKL |
| Máy chủ backend | 0,75 | 384 | Heap Node.js tối đa 384 MB |
| Ứng dụng web (Nginx) | 0,25 | 64 | |
| **Tổng chín dịch vụ** | **5,5** | **10.912** | |
| `rag-ingest`, chỉ khi nạp dữ liệu | 1,00 | 3.072 | 3 luồng OpenMP và MKL |

: Giới hạn tài nguyên của các dịch vụ trong tệp Compose {#tbl:c4-tai-nguyen}

Khi chạy thêm `rag-ingest`, tổng giới hạn là 6,5 CPU và 13.984 MB. [MISSING: mức bộ nhớ và CPU dùng thật của từng container trên máy chủ, đo bằng `docker stats` khi rảnh và khi đang trả lời câu hỏi]

**Cấu hình.** Hệ thống đọc hai tệp biến môi trường:

- tệp `.env` ở thư mục gốc cấp biến cho tệp Compose: mật khẩu của MySQL, Redis và Neo4j, địa chỉ ứng dụng web, các nguồn được phép của CORS, tên mô hình embedding, tên collection và địa chỉ máy chủ mô hình. Thiếu một biến bắt buộc thì Compose dừng và nêu tên biến đó;
- tệp `backend/.env` cấp phần còn lại cho máy chủ backend, gồm khóa ký JWT, mã tài khoản quản trị, cấu hình SMTP và SePay.

Dịch vụ AI cũng đọc toàn bộ `backend/.env`, nên nhận cả các khóa bí mật mà nó không dùng tới. Cả hai tệp đều không nằm trong git; kho mã chỉ có các tệp mẫu `.env.example`. MinIO dùng tài khoản mặc định ghi thẳng trong tệp Compose, và không mở cổng nào ra máy chủ.

**Hai cách triển khai.** Kho mã có hai script triển khai.

- `deploy.sh` dựng image ngay trên máy chủ. Trước khi dựng, nếu swap hiện có dưới 4 GB, script tạo một tệp swap 8 GB, hoặc 4 GB khi ổ đĩa còn trống dưới 12 GB. Sau đó script dựng lần lượt ba image, rồi khởi động các dịch vụ theo bốn tầng: MySQL, Redis, etcd, MinIO; rồi Milvus, Neo4j; rồi dịch vụ AI; cuối cùng là máy chủ backend và ứng dụng web.
- `build-images.sh` dựng image trên một máy khác. Script từ chối dựng khi cây làm việc còn thay đổi chưa commit, và gắn cho image thẻ bằng mã commit. Mỗi image được nén thành một tệp, kèm tệp `SHA256SUMS` ghi mã băm của các tệp nén. Trên máy chủ, người triển khai kiểm tra mã băm, nạp image bằng `docker load`, rồi chạy `docker compose up -d --no-build`.

**Thứ tự cài đặt lần đầu.** Lần cài đầu trên một máy chủ mới gồm sáu bước:

1. tạo hai tệp `.env` từ tệp mẫu và điền giá trị thật;
2. dựng image, hoặc nạp image dựng sẵn;
3. khởi động MySQL, Redis, etcd, MinIO, Milvus và Neo4j. Khi volume của MySQL còn trống, MySQL chạy `database/init.sql` và sáu tệp migration để tạo lược đồ ([mục 3.5.1](#sec:c3-du-lieu-mysql));
4. chạy `rag-ingest ingest` để nạp tệp kho vào Milvus và Neo4j;
5. khởi động dịch vụ AI, máy chủ backend và ứng dụng web;
6. chạy `create-admin.sh` để tạo tài khoản quản trị có mã bằng `ADMIN_USER_ID`. Script băm mật khẩu theo cùng cách với máy chủ backend, và không đưa mật khẩu vào tham số dòng lệnh của tiến trình.

Bước 4 phải chạy trước bước 5. Lý do là dịch vụ AI chỉ khỏe khi collection đã được nạp, còn máy chủ backend chỉ khởi động sau khi dịch vụ AI khỏe. `deploy.sh` không chạy bước 4. Vì vậy, ở lần cài đầu, máy chủ backend không khởi động được cho tới khi nạp xong dữ liệu và chạy lại `docker compose up -d`.

**HTTPS.** Image của máy chủ backend đặt `NODE_ENV=production`, nên cookie phiên có cờ `Secure`. Trình duyệt chỉ lưu cookie này khi trang được mở qua HTTPS, hoặc qua `localhost`. Nginx trong kho mã chỉ nghe HTTP, nên phải có một lớp HTTPS đặt trước cổng 8080. Lớp này chưa được ghi trong kho mã ([mục 3.4](#sec:c3-kien-truc)).

**Triển khai thực tế.** [MISSING: nhật ký triển khai bản được gắn thẻ trên máy chủ: cấu hình máy chủ, cách triển khai đã dùng (deploy.sh hay build-images.sh), kết quả `docker compose ps` và `docker stats`, thời gian từ lúc khởi động tới khi mọi dịch vụ khỏe; các bước nâng cấp từ bản đang chạy theo mục G14 của docs/proposal/plan.md]

## 4.6. Những điểm khác so với thiết kế {#sec:c4-khac-biet}

Đối chiếu mã tại `c65bc37` với thiết kế ở Chương 3 cho thấy bảy điểm khác, liệt kê trong @tbl:c4-khac-biet. Ba điểm đầu đã được nêu ở Chương 3.

| STT | Điểm khác | Hệ quả | Yêu cầu |
|---|---|---|---|
| 1 | Ở gói `free`, câu hỏi không có đoạn nào đạt ngưỡng bằng chứng đi qua đồ thị mà không gọi mô hình, nên số token bằng 0 ([mục 3.7.3](#sec:c3-loi-hoi-dap)) | Máy chủ backend trả 502 thay vì câu "không tìm thấy" | R3.2 |
| 2 | Gói trả phí gọi mô hình tối đa 5 lần, mỗi lần chờ tối đa 120 giây ([mục 3.7.2](#sec:c3-do-thi-tac-tu)) | Một lượt hỏi có thể vượt thời gian chờ 300 giây của máy chủ backend; người dùng nhận 504 | R8.2 |
| 3 | Đường kích hoạt gói qua thanh toán không kiểm tra thứ bậc gói và không bảo lưu gói cũ ([mục 3.9.1](#sec:c3-han-muc)) | Gọi thẳng API vẫn tạo được đơn cho gói thấp hơn gói hiện tại | R6.2 |
| 4 | `UserAuthGuard`, `ChatbotAuthGuard` và `OptionalUserAuthGuard` lấy người dùng từ JWT, không đọc bảng `Users`. Dòng `UserSubscriptions` của tài khoản đã xóa vẫn còn ([mục 3.5.1](#sec:c3-du-lieu-mysql)) | Sau khi quản trị viên xóa một tài khoản, JWT của tài khoản đó vẫn qua được các guard này cho tới khi hết hạn, mặc định sau 1 ngày. Ví dụ, với chatbot, câu hỏi vẫn được lưu và dịch vụ AI vẫn được gọi, rồi lượt hỏi lỗi ở bước trừ token, vì bảng `TokenUsageLogs` có khóa ngoại tới `Users` | R5.5 |
| 5 | Script `seed:rag` của máy chủ backend xóa collection Milvus có tên bằng biến `MILVUS_COLLECTION` rồi tạo lại theo lược đồ cũ, và xóa toàn bộ đồ thị Neo4j | Chạy script này với cấu hình hiện tại làm mất kho đang dùng. Dịch vụ AI báo chưa sẵn sàng cho tới khi nạp lại bằng `rag-ingest` | R1.1, R1.2 |
| 6 | Dịch vụ thư không kiểm tra chứng chỉ TLS của máy chủ thư; ở cổng khác 465 thì không mã hóa ([mục 4.3](#sec:c4-backend)) | Trên đường truyền tới máy chủ thư, mã xác minh và mật khẩu SMTP có thể bị đọc | R5.1 |
| 7 | Mã không dùng còn trong kho: module đặt lịch tư vấn, `ApiKeyGuard`, lớp lỗi và bộ lọc lỗi dành cho Gemini, bộ lọc `HttpExceptionFilter`, 10 bảng MySQL ([mục 3.5.1](#sec:c3-du-lieu-mysql)) và 14 script dữ liệu ([mục 4.2](#sec:c4-ai)) | Không đổi hành vi của hệ thống; người đọc mã khó phân biệt phần đang dùng | — |

: Các điểm mã nguồn khác với thiết kế và yêu cầu {#tbl:c4-khac-biet}

[MISSING: nhóm quyết định với từng điểm trong @tbl:c4-khac-biet: sửa mã trước khi gắn thẻ, hay giữ nguyên và ghi vào phần Hạn chế của Kết luận. Điểm nào được sửa thì cập nhật bảng theo commit sửa và mô tả lại hành vi ở Chương 3]

## 4.7. Khó khăn khi cài đặt {#sec:c4-kho-khan}

Kho mã còn dấu vết của một số thay đổi lớn trong quá trình cài đặt:

- cơ sở dữ liệu chính chuyển từ SQL Server sang MySQL. Lớp bọc `mysql2` vẫn từ chối các câu SQL còn cú pháp SQL Server ([mục 4.3](#sec:c4-backend));
- phần RAG chuyển từ mã Node.js trong máy chủ backend sang dịch vụ Python riêng ([mục 2.6](#sec:c2-web)). Script `seed:rag` là phần còn lại của cách làm cũ;
- mô hình ngôn ngữ đang dùng là Qwen, chạy trên máy chủ của nhóm, trong khi kho mã còn lớp lỗi và script dành cho Gemini;
- kho dữ liệu pháp luật được gom thành một tệp duy nhất theo lược đồ `rag_corpus_v3` ([mục 3.6](#sec:c3-kho)).

Từ commit `ef20a44` đến `c65bc37`, mã được sửa 16 lỗi phát hiện qua một lần rà soát (B1 đến B16). Cùng giai đoạn, mã có thêm cơ chế thu hồi phiên khi đăng xuất và kho dữ liệu `rag_corpus_v3`. Lần rà soát này được làm bằng công cụ AI, như ghi trong `docs/proposal/ra_soat_ma_ef20a44.md`. [MISSING: nhóm ghi rõ phần sửa mã nào từ `ef20a44` đến `c65bc37` do nhóm làm, phần nào có công cụ AI hỗ trợ, và bổ sung các dòng tương ứng vào docs/ai-log.md]

[MISSING: các khó khăn chính nhóm gặp khi cài đặt và cách nhóm giải quyết, theo lời nhóm; có thể dẫn tới các thay đổi ở trên nếu đó là khó khăn thật của nhóm]

## 4.8. Tiểu kết chương 4 {#sec:c4-tieu-ket}

Chương này trình bày cách cài đặt ba dịch vụ ứng dụng của hệ thống tại commit `c65bc37`, và cách đóng gói, triển khai chúng.

- **Dịch vụ AI** dựng kho BM25 và đồ thị tác tử khi khởi động. Dịch vụ chỉ báo sẵn sàng khi mô hình embedding, collection Milvus và kho BM25 đều đã nạp.
- **Máy chủ backend** truy cập MySQL qua một lớp bọc có tham số đặt tên và transaction. Token được trừ có khóa dòng, trong cùng transaction lưu câu trả lời.
- **Ứng dụng web** giữ phiên bằng cookie HttpOnly. Thời gian chờ được đặt giảm dần từ trình duyệt vào trong, để lỗi hết thời gian chờ của máy chủ backend về tới giao diện.
- **Triển khai.** Hệ thống được đóng gói thành ba image và chạy bằng Docker Compose. Lần cài đầu phải nạp dữ liệu trước khi khởi động máy chủ backend.

Bảy điểm mã khác với thiết kế được liệt kê ở @tbl:c4-khac-biet để nhóm quyết định trước khi gắn thẻ. Chương 5 kiểm thử hệ thống theo các yêu cầu đã lập ở Chương 3.
