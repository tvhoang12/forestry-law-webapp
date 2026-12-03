# CHƯƠNG 2. CƠ SỞ LÝ THUYẾT VÀ CÔNG NGHỆ {#sec:c2}

Chương này trình bày các khái niệm và công nghệ mà hệ thống thực sự sử dụng, để người đọc theo dõi được phần thiết kế ở Chương 3. Với mỗi nội dung, chương nêu khái niệm, vai trò của nó trong hệ thống, các phương án thay thế mà nhóm đã ghi nhận và lý do lựa chọn. Chương không tóm tắt lại tài liệu của từng công nghệ. Mọi mô tả về hệ thống ở đây chỉ áp dụng cho nhánh `main` của mã nguồn, trong đó mô hình ngôn ngữ lớn chạy trên máy chủ riêng của nhóm và cổng thanh toán là SePay.

## 2.1. Sinh câu trả lời tăng cường truy hồi (RAG) {#sec:c2-rag}

Mô hình ngôn ngữ lớn (large language model, LLM) lưu tri thức trong tham số của mô hình. Cách lưu này khó cập nhật và khó chỉ ra nguồn của một khẳng định, nên hiệu quả giảm ở các tác vụ đòi hỏi nhiều tri thức [@lewis2020rag]. Lewis và cộng sự đề xuất sinh câu trả lời tăng cường truy hồi (retrieval-augmented generation, RAG): trước khi sinh, hệ thống truy hồi từ một kho văn bản bên ngoài các đoạn liên quan đến câu hỏi, rồi đưa cả câu hỏi và các đoạn đó cho bộ sinh [@lewis2020rag]. Trong bài báo gốc, bộ truy hồi là một bộ truy hồi vector dày (dense) trên chỉ mục Wikipedia và bộ sinh là một mô hình seq2seq tiền huấn luyện. Hệ thống của đồ án giữ nguyên nguyên lý hai bước này nhưng dùng các thành phần khác, và không huấn luyện thêm mô hình nào.

@fig:c2-rag mô tả luồng RAG tổng quát. Câu hỏi được mã hóa để tìm các đoạn gần nhất trong kho văn bản đã lập chỉ mục (bước 1 đến 3). Các đoạn tìm được làm ngữ cảnh, cùng câu hỏi đưa vào bộ sinh (bước 4), và bộ sinh trả về câu trả lời (bước 5). Chất lượng câu trả lời vì vậy phụ thuộc vào hai khâu liên tiếp: bộ truy hồi có tìm đúng đoạn hay không, và bộ sinh có bám vào các đoạn đó hay không.

![Luồng sinh câu trả lời tăng cường truy hồi (RAG) tổng quát. Phỏng theo [@lewis2020rag]](hinh/out/c2_rag.svg){#fig:c2-rag width=11.6cm}

Trong hệ thống, văn bản pháp luật lâm nghiệp được chia thành các đoạn văn bản (chunk), thường là một Khoản hoặc một Điều, và lưu trong cơ sở dữ liệu vector. Bộ truy hồi là bước truy hồi lai, kết hợp tìm kiếm vector với điểm theo số Điều và từ khóa, rồi bổ sung ghi chú lịch sử sửa đổi từ cơ sở dữ liệu đồ thị (mục @sec:c2-vector và @sec:c2-neo4j). Bộ sinh là mô hình ngôn ngữ Qwen (mục @sec:c2-llm), được yêu cầu trích dẫn Điều, Khoản và tên văn bản, và chỉ dùng ngữ cảnh đã truy hồi. Luồng cụ thể giữa các bước được trình bày ở Chương 3.

Các phương án khác cho cùng bài toán là dùng trực tiếp LLM mà không truy hồi, hoặc tinh chỉnh LLM trên văn bản pháp luật. Hệ thống không có thành phần huấn luyện hay tinh chỉnh mô hình, nên cả hai phương án đều không được hiện thực. [MISSING: lý do nhóm chọn RAG thay vì dùng LLM trực tiếp hoặc tinh chỉnh, xem câu hỏi cuối]

## 2.2. Vector nhúng, độ tương đồng cosine và tìm kiếm lân cận gần đúng {#sec:c2-vector}

**Vector nhúng câu.** Vector nhúng (embedding) biểu diễn một đoạn văn bản bằng một vector số thực sao cho các văn bản có nghĩa gần nhau nằm gần nhau trong không gian vector. Sentence-BERT điều chỉnh mạng BERT theo cấu trúc siamese để mỗi câu được mã hóa độc lập thành một vector, và các vector này so sánh được bằng độ tương đồng cosine [@reimers2019sbert]. Với văn bản tiếng Việt, mô hình cần hỗ trợ nhiều ngôn ngữ. Reimers và Gurevych mở rộng một mô hình đơn ngữ sang nhiều ngôn ngữ bằng chưng cất tri thức: mô hình học sinh được huấn luyện trên dữ liệu song ngữ để tái tạo vector của mô hình giáo viên [@reimers2020multilingual]. Mô hình `paraphrase-multilingual-MiniLM-L12-v2` là phiên bản đa ngôn ngữ của `paraphrase-MiniLM-L12-v2`, huấn luyện trên dữ liệu song song của hơn 50 ngôn ngữ, trong đó có tiếng Việt [@sbert_pretrained]. Mô hình này ánh xạ câu và đoạn văn vào không gian 384 chiều và đọc tối đa 128 token đầu vào [@hf_minilm]. Dịch vụ AI nạp mô hình này, chạy trên CPU và chuẩn hóa mọi vector đầu ra về độ dài 1.

**Độ tương đồng cosine.** Độ tương đồng cosine giữa hai vector $\mathbf{a}$ và $\mathbf{b}$ là cosin của góc giữa chúng:

$$\cos(\mathbf{a},\mathbf{b}) = \frac{\mathbf{a}\cdot\mathbf{b}}{\lVert\mathbf{a}\rVert\,\lVert\mathbf{b}\rVert}$$

Giá trị nằm trong khoảng từ $-1$ đến $1$ và càng lớn thì hai vector càng giống nhau [@milvus_metric]. Khi cả hai vector đã chuẩn hóa, mẫu số bằng 1 và cosine trùng với tích vô hướng.

**Tìm kiếm lân cận gần đúng và HNSW.** Tìm chính xác k vector gần nhất đòi hỏi so sánh với mọi vector trong kho, nên các hệ thống thường dùng tìm kiếm lân cận gần đúng (approximate nearest neighbor, ANN). Hierarchical Navigable Small World (HNSW) xây một đồ thị nhiều tầng: tầng dưới cùng chứa mọi phần tử, các tầng trên chứa tập con được chọn ngẫu nhiên, và truy vấn đi từ tầng trên xuống để thu hẹp dần vùng tìm kiếm, nhờ đó độ phức tạp tìm kiếm tăng theo hàm logarit của kích thước kho [@malkov2020hnsw]. Trong Milvus, chỉ mục HNSW có ba tham số: `M` là số kết nối tối đa của mỗi nút, `efConstruction` là số ứng viên xét khi dựng chỉ mục và `ef` là số ứng viên xét khi tìm kiếm; giá trị lớn hơn làm tăng độ chính xác nhưng tăng thời gian và bộ nhớ [@milvus_hnsw].

**Milvus.** Milvus là hệ quản trị dữ liệu vector chuyên dụng [@wang2021milvus]. Hệ thống dùng Milvus bản 2.4.1 ở chế độ standalone, đi kèm etcd và MinIO, trong một collection chứa vector nhúng 384 chiều của các đoạn văn bản cùng các trường văn bản đi kèm (nội dung, chương, Điều, mã và tên văn bản). Chỉ mục là HNSW với độ đo COSINE; các tham số được tóm tắt trong @tbl:c2-vector-cfg. Giá trị `M` và `efConstruction` của hệ thống thấp hơn giá trị mặc định của Milvus, lần lượt là 30 và 360 [@milvus_hnsw].

| Thành phần | Giá trị |
|---|---|
| Mô hình embedding | `paraphrase-multilingual-MiniLM-L12-v2` |
| Số chiều vector | 384 |
| Độ dài đầu vào tối đa của mô hình | 128 token |
| Chỉ mục, độ đo | HNSW, COSINE |
| `M`, `efConstruction` (dựng chỉ mục) | 8, 64 |
| `ef` (tìm kiếm) | 64 |
| Số ứng viên lấy từ Milvus | $\max(12,\ 3k)$, với $k$ là `top_k` |
| Số đoạn giữ lại sau xếp hạng | $\min(k,\ 5)$ |

: Cấu hình vector nhúng và tìm kiếm trong hệ thống {#tbl:c2-vector-cfg}

**Điểm truy hồi lai.** Milvus chỉ trả về độ tương đồng cosine. Dịch vụ AI lấy $\max(12, 3k)$ đoạn ứng viên, tính lại điểm cho từng đoạn $d$ theo câu hỏi $q$, sắp xếp giảm dần và giữ các đoạn có tên Điều khác nhau, tối đa $\min(k, 5)$ đoạn. Điểm được tính như sau:

$$s(q,d) = \cos(\mathbf{v}_q,\mathbf{v}_d) + 3{,}0\cdot\mathbb{1}\left[n_d \in N_q\right] + 0{,}4\cdot\lvert K_q \cap K_d\rvert$$

Trong đó $\mathbf{v}_q$ và $\mathbf{v}_d$ là vector nhúng của câu hỏi và của đoạn; $N_q$ là tập số Điều được nêu đích danh trong câu hỏi (cụm "Điều" kèm số), $n_d$ là số Điều của đoạn và $\mathbb{1}[\cdot]$ bằng 1 nếu điều kiện đúng, bằng 0 nếu sai; $K_q$ là tập từ khóa pháp lý, lấy từ danh sách cố định gồm 19 từ khóa, xuất hiện trong câu hỏi và $K_d$ là tập từ khóa xuất hiện trong văn bản của đoạn. Vì cosine nằm trong khoảng từ $-1$ đến $1$, chênh lệch cosine giữa hai đoạn không vượt quá 2, nhỏ hơn mức cộng 3,0 cho số Điều. Do đó, giữa hai đoạn khớp cùng số từ khóa, đoạn có đúng số Điều được hỏi luôn xếp trên. Hệ thống không dùng mô hình xếp hạng lại, thuật toán BM25 hay ngưỡng độ tương đồng.

Các phương án thay thế mà nhóm đã có hoặc ghi nhận gồm: mô hình embedding khác, chỉ truy hồi vector không cộng điểm, và truy hồi từ khóa trên MySQL, vốn đã có sẵn trong mã của máy chủ backend. [MISSING: lý do nhóm chọn mô hình embedding này, kiến trúc truy hồi lai, và cơ sở của các trọng số 3,0, 0,4 cùng danh sách 19 từ khóa, xem câu hỏi cuối]

## 2.3. Cơ sở dữ liệu đồ thị Neo4j {#sec:c2-neo4j}

Mô hình đồ thị thuộc tính (property graph) biểu diễn dữ liệu bằng các nút và các quan hệ. Nút đại diện cho một thực thể và có thể mang nhãn để phân loại; quan hệ nối một nút nguồn với một nút đích, có hướng và đúng một kiểu; cả nút và quan hệ đều có thể mang các thuộc tính dạng khóa và giá trị [@neo4j_concepts]. Neo4j là cơ sở dữ liệu theo mô hình này, và Cypher là ngôn ngữ truy vấn khai báo của nó [@neo4j_cypher; @francis2018cypher]. Cơ sở dữ liệu đồ thị phù hợp khi dữ liệu có cấu trúc phân cấp hoặc tham chiếu chéo, như văn bản pháp luật gồm luật, chương, Điều, Khoản và các văn bản sửa đổi.

Hệ thống dùng Neo4j bản 5 (community) chạy trong Docker. Lược đồ đồ thị gồm sáu nhãn nút (`Luat`, `Chuong`, `Dieu`, `Khoan`, `VanBanSuaDoi`, `CoQuan`) và sáu kiểu quan hệ (`THUOC_LUAT`, `THUOC_CHUONG`, `THUOC_DIEU`, `SUA_DOI_BOI`, `LIEN_QUAN_THAM_QUYEN`, `THAY_THE_THAM_QUYEN`). Định danh của nút `Dieu` có dạng `D_<số Điều>` nên chỉ gồm số Điều, không gồm văn bản chứa Điều đó. Thuộc tính cần cho truy hồi là tên Điều (`ten_dieu`) và `historical_note`, tức ghi chú lịch sử sửa đổi của Điều.

Trong khi truy hồi, hệ thống chỉ thực hiện một truy vấn Cypher cho mỗi câu hỏi. Truy vấn khớp các nút `Dieu` có định danh nằm trong tập số Điều được nêu trong câu hỏi, hoặc có tên Điều chứa tên của một đoạn đã được xếp hạng, rồi trả về tên Điều và `historical_note` của tối đa 10 nút. Hệ thống không duyệt các quan hệ giữa các nút. Ghi chú tìm được được đính kèm vào ngữ cảnh gửi cho mô hình ngôn ngữ, để tác tử tổng hợp có thể so sánh quy định trước và sau sửa đổi. Neo4j là thành phần bắt buộc của bước truy hồi: nếu không truy vấn được, yêu cầu thất bại với mã HTTP 503 và hệ thống không bỏ qua ghi chú lịch sử.

Một phương án thay thế là đưa ghi chú sửa đổi vào chính các trường của đoạn văn bản trong Milvus. Cách này vẫn được áp dụng một phần: khi dữ liệu nguồn có ghi chú sửa đổi, script nạp Milvus ghép ghi chú đó vào ngữ cảnh của đoạn văn bản. [MISSING: lý do nhóm dùng thêm Neo4j thay vì chỉ lưu ghi chú trong Milvus hoặc MySQL, xem câu hỏi cuối]

## 2.4. Mô hình ngôn ngữ lớn Qwen và giao diện API tương thích OpenAI {#sec:c2-llm}

**Mô hình Qwen.** Mô hình được cấu hình cho bước sinh là `Qwen/Qwen3.5-4B`. Theo trang mô tả mô hình, đây là mô hình ngôn ngữ nhân quả có bộ mã hóa hình ảnh, khoảng 4 tỷ tham số, cấp phép Apache-2.0 và hỗ trợ ngữ cảnh gốc 262.144 token [@qwen35_card]. Hệ thống chỉ dùng đầu vào văn bản. Mô hình có chế độ suy nghĩ (thinking mode): theo mặc định mô hình sinh chuỗi suy luận trong cặp thẻ `<think>` trước khi trả lời, và chế độ này tắt được bằng tham số `enable_thinking` truyền qua `chat_template_kwargs` [@qwen35_card]. Tên mô hình trên là giá trị mặc định trong cấu hình của dịch vụ AI và có thể bị biến môi trường ghi đè khi triển khai. [MISSING: xác nhận phiên bản mô hình đang chạy trên máy chủ của nhóm, giá trị TUNNEL_MODEL_NAME trong môi trường triển khai]

**Giao diện API tương thích OpenAI.** Mô hình chạy trên máy chủ riêng của nhóm và được dịch vụ AI gọi qua giao diện chat completions của OpenAI: một yêu cầu `POST` tới điểm cuối chat completions (đường dẫn `/v1/chat/completions` trong cấu hình của hệ thống), mang danh sách `messages`, tên `model`, `temperature` và giới hạn số token sinh [@openai_chat]. Dùng chung giao diện này cho phép đổi máy chủ suy luận mà không đổi mã gọi. Ngoài các trường chuẩn, dịch vụ AI gửi thêm `chat_template_kwargs.enable_thinking` để bật hoặc tắt chế độ suy nghĩ cho từng lời gọi. Phản hồi được lấy từ `choices[0].message.content`, sau đó dịch vụ loại phần suy luận trong thẻ `<think>` và đọc số token từ trường `usage` nếu có. Khi máy chủ lỗi hoặc không đạt thời hạn, dịch vụ AI báo lỗi và hệ thống không có đường trả lời dự phòng; mã lỗi HTTP 502 được trả về cho máy chủ backend.

Các tham số sinh được tóm tắt trong @tbl:c2-llm-cfg. Mọi lời gọi dùng `temperature` 0,2. Trang mô tả mô hình khuyến nghị nhiệt độ 0,7 cho chế độ không suy nghĩ và 1,0 cho chế độ suy nghĩ với tác vụ thông thường [@qwen35_card]. Bước tổng hợp dùng giới hạn 2.048 token, các bước phụ (định tuyến, viết lại câu hỏi, kiểm duyệt và trò chuyện) dùng 512 token. Chế độ suy nghĩ tắt ở mọi bước, trừ bước tổng hợp khi câu hỏi khớp ít nhất một trong 19 mẫu biểu thức chính quy, nhắm tới câu hỏi về mức xử phạt, khối lượng gỗ tính theo mét khối và tranh chấp.

| Tham số | Giá trị |
|---|---|
| Mô hình cấu hình mặc định | `Qwen/Qwen3.5-4B` |
| Điểm cuối | `POST /v1/chat/completions` |
| Thời gian chờ mỗi lời gọi | 120 giây |
| `temperature` | 0,2 |
| `max_tokens` của bước tổng hợp | 2.048 |
| `max_tokens` của các bước phụ | 512 |
| Chế độ suy nghĩ | Tắt; bật ở bước tổng hợp khi câu hỏi khớp 1 trong 19 mẫu |

: Tham số gọi mô hình ngôn ngữ trong dịch vụ AI {#tbl:c2-llm-cfg}

Các phương án đã được ghi nhận là: dùng API Gemini, mà hệ thống đã dùng ở giai đoạn đầu và hiện không còn dùng; chạy mô hình dạng GGUF ngay trong tiến trình của dịch vụ AI bằng llama.cpp, phần mã này vẫn còn nhưng bị vô hiệu vì thư viện không được cài; và chạy Qwen trên máy chủ riêng như hiện nay. [MISSING: lý do nhóm chọn Qwen 4B thay cho Gemini hoặc mô hình khác, và lý do chọn nhiệt độ 0,2 cùng giới hạn token, xem câu hỏi cuối]

## 2.5. Điều phối đa tác tử với LangGraph {#sec:c2-langgraph}

LangGraph là thư viện Python mô tả một quy trình xử lý nhiều bước dưới dạng đồ thị có trạng thái. Theo tài liệu của thư viện, đồ thị gồm bốn thành phần [@langgraph_graph_api]:

- trạng thái (state), là dữ liệu dùng chung mà các bước cùng đọc và cập nhật;
- nút (node), là một hàm thực hiện một bước và trả về phần cập nhật cho trạng thái;
- cạnh (edge), cho biết bước nào chạy tiếp theo; cạnh cố định luôn dẫn tới cùng một nút, còn cạnh có điều kiện (conditional edge) gọi một hàm định tuyến trên trạng thái hiện tại để chọn nút kế tiếp hoặc kết thúc;
- điểm bắt đầu `START` và điểm kết thúc `END`, hai nút ảo đánh dấu lối vào và lối ra của đồ thị.

Đồ thị phải được biên dịch (compile) trước khi chạy; bước này kiểm tra cấu trúc, và là nơi gắn thêm bộ lưu trạng thái (checkpointer) nếu cần [@langgraph_graph_api].

Trong hệ thống, điều phối đa tác tử là một đồ thị LangGraph chạy trong dịch vụ AI. Trạng thái là một kiểu từ điển có kiểu (`TypedDict`) chứa câu hỏi, lịch sử hội thoại, ý định, câu hỏi đã viết lại, ngữ cảnh truy hồi, bản nháp, góp ý kiểm duyệt và số vòng lặp. Đồ thị có bảy nút: tác tử định tuyến, tác tử viết lại câu hỏi, bước truy hồi lai, bước phân tích ngữ cảnh, tác tử tổng hợp, tác tử kiểm duyệt và tác tử trò chuyện. Trong đó chỉ các tác tử gọi mô hình ngôn ngữ; bước truy hồi lai và bước phân tích ngữ cảnh không gọi. Đồ thị có hai cạnh có điều kiện: một cạnh chọn giữa nhánh câu hỏi pháp lý và nhánh trò chuyện, một cạnh cho phép quay lại tác tử tổng hợp sau bước kiểm duyệt. Đồ thị được biên dịch không kèm bộ lưu trạng thái; lịch sử hội thoại do máy chủ backend gửi kèm từng yêu cầu. Thứ tự các nút, điều kiện của hai cạnh và khác biệt giữa gói `free` và gói trả phí được trình bày ở Chương 3.

Phương án thay thế là gọi tuần tự các hàm Python thông thường trong một hàm xử lý duy nhất, hoặc dùng một thư viện điều phối khác. [MISSING: lý do nhóm chọn kiến trúc đa tác tử và chọn LangGraph, xem câu hỏi cuối]

## 2.6. Nền tảng phát triển ứng dụng web {#sec:c2-web}

Hệ thống gồm ba thành phần ứng dụng viết bằng ba khung làm việc khác nhau, cùng cơ sở dữ liệu quan hệ MySQL và kho khóa-giá trị Redis, tóm tắt trong @tbl:c2-web.

| Thành phần | Công nghệ | Phiên bản | Vai trò |
|---|---|---|---|
| Máy chủ backend | NestJS, TypeScript, Node.js | NestJS 11, Node.js 20 | API nghiệp vụ, xác thực, gói dịch vụ, thanh toán, gọi dịch vụ AI |
| Ứng dụng web | React, Vite, react-router | React 18, Vite 5 | Giao diện cho khách, người dùng và quản trị viên |
| Dịch vụ AI | FastAPI, Python | FastAPI 0.115, Python 3.11 | Embedding, truy hồi lai, điều phối đa tác tử |
| Cơ sở dữ liệu chính | MySQL | 8.0 | Tài khoản, hội thoại, gói dịch vụ, đơn thanh toán |
| Bộ nhớ khóa-giá trị | Redis | 7 | Mã xác minh đổi email, kiểm tra sức khỏe |

: Nền tảng phát triển ứng dụng của hệ thống {#tbl:c2-web}

**NestJS.** NestJS tổ chức ứng dụng Node.js thành các module, mỗi module khai báo các controller tiếp nhận yêu cầu và các provider chứa logic mà controller cùng các provider khác phụ thuộc vào [@nestjs_modules]. Guard là lớp cài đặt giao diện `CanActivate`, quyết định một yêu cầu có được chuyển tới hàm xử lý hay không và chạy sau middleware, trước pipe [@nestjs_guards]. Pipe biến đổi hoặc kiểm tra tham số của hàm xử lý và chặn yêu cầu bằng ngoại lệ khi dữ liệu không hợp lệ [@nestjs_pipes]. Máy chủ backend có chín module nghiệp vụ gồm auth, user, user-info, news, documents, chatbot, api-key, subscription và payment, cùng một controller gốc. Bốn guard được áp dụng cho các controller: `JwtAuthGuard`, `UserAuthGuard` (chấp nhận khóa API hoặc JWT), `OptionalUserAuthGuard` và `AdminAuthGuard`, guard này chỉ cho qua người dùng có mã bằng `ADMIN_USER_ID` và vai trò quản trị, nên hệ thống có một tài khoản quản trị duy nhất. `ValidationPipe` được bật toàn cục với tùy chọn `whitelist`, loại bỏ các thuộc tính không khai báo trong DTO [@nestjs_validation]. Tài liệu API do Swagger sinh ra tại đường dẫn `/api-docs`.

**React và Vite.** React xây giao diện từ các component, mỗi component có logic và hình thức riêng, và cập nhật giao diện khi trạng thái thay đổi [@react_learn]. Vite phục vụ mã nguồn theo mô-đun ES gốc khi phát triển và đóng gói mã cho môi trường chạy thật [@vite_why]. Ứng dụng web dùng react-router để định tuyến phía trình duyệt và thư viện TipTap cho trình soạn thảo nội dung của quản trị viên, rồi được đóng gói và phục vụ bằng Nginx.

**FastAPI.** FastAPI là khung làm việc Python xây trên Starlette và Pydantic, tự động kiểm tra dữ liệu theo kiểu khai báo và sinh tài liệu OpenAPI [@fastapi_home]. Dịch vụ AI dùng FastAPI cho các endpoint `/health`, `/api/v1/embeddings`, `/api/v1/rag/search`, `/api/v1/rag/ask` và `/api/v1/rag/chat`.

**MySQL.** MySQL là hệ quản trị cơ sở dữ liệu quan hệ dùng SQL [@mysql_intro]. Hệ thống chạy MySQL 8.0, truy cập bằng thư viện `mysql2`. Mã còn giữ nhánh kết nối SQL Server và một lớp dịch cú pháp từ SQL Server sang MySQL, nhưng cấu hình mẫu đặt `DB_TYPE=mysql` và Docker Compose chỉ chạy MySQL, nên nhánh SQL Server không được dùng.

**Redis.** Redis là kho dữ liệu cấu trúc lưu trong bộ nhớ, truy cập theo khóa [@redis_store]; mỗi khóa có thể được đặt thời gian sống và tự bị xóa khi hết hạn [@redis_expire]. Hệ thống dùng Redis cho mã xác minh khi đổi email, với thời gian sống 600 giây, và cho việc kiểm tra sức khỏe của máy chủ backend. Redis không được dùng làm bộ nhớ đệm câu trả lời hay bộ giới hạn tốc độ. Mã xác minh khi đăng ký được giữ trong bộ nhớ tiến trình của máy chủ backend, không lưu ở Redis.

Các phương án đã được ghi nhận gồm: dùng SQL Server làm cơ sở dữ liệu chính, như giai đoạn đầu của dự án; và viết phần RAG bằng Node.js trong máy chủ backend thay vì tách thành dịch vụ Python riêng, phương án từng được hiện thực rồi thay bằng dịch vụ FastAPI. [MISSING: lý do nhóm chọn MySQL thay cho SQL Server, tách dịch vụ AI bằng Python thay vì giữ RAG trong Node.js, và chọn NestJS, React, Redis, xem câu hỏi cuối]

## 2.7. Xác thực và bảo mật {#sec:c2-bao-mat}

Mục này nêu các chuẩn mà hệ thống áp dụng cho xác thực người dùng, lưu mật khẩu, lưu khóa API và kiểm tra thông báo từ cổng thanh toán. @tbl:c2-bao-mat tóm tắt vị trí sử dụng và tham số của từng cơ chế; các đoạn sau giải thích khái niệm.

| Cơ chế | Chuẩn | Nơi dùng trong hệ thống | Tham số |
|---|---|---|---|
| JWT, ký HS256 | RFC 7519, RFC 7518 | Phiên đăng nhập của người dùng | Nội dung gồm `id`, `username`, `role`; hết hạn sau 1 ngày |
| OAuth 2.0 | RFC 6749 | Đăng nhập bằng Google và GitHub | Luồng mã ủy quyền (authorization code) |
| PBKDF2-HMAC-SHA512 | RFC 8018 | Băm mật khẩu | 1.000 vòng lặp, salt 16 byte, đầu ra 64 byte |
| SHA-256 | FIPS 180-4 | Lưu khóa API | Khóa dạng `flapikey-` cộng 48 ký tự hex |
| HMAC-SHA256 | RFC 2104 | Kiểm tra webhook của SePay | Sai lệch thời gian tối đa 300 giây |

: Các cơ chế xác thực và bảo mật được hệ thống sử dụng {#tbl:c2-bao-mat}

**JWT.** JSON Web Token (JWT) là cách biểu diễn gọn, an toàn trong URL, cho một tập khẳng định (claim) truyền giữa hai bên [@rfc7519]. Thuật toán HS256 ký token bằng HMAC với SHA-256 và một khóa bí mật dùng chung; khóa phải dài ít nhất 256 bit [@rfc7518]. Khi đăng nhập thành công, máy chủ backend phát hành token ký HS256 chứa mã người dùng, tên đăng nhập và vai trò, hết hạn sau 1 ngày. Token được trả trong nội dung phản hồi và đồng thời đặt vào cookie `fl_jwt` có thuộc tính HttpOnly. Các guard `JwtAuthGuard`, `UserAuthGuard` và `AdminAuthGuard` xác minh token này.

**OAuth 2.0.** OAuth 2.0 là khung ủy quyền cho phép một ứng dụng bên thứ ba truy cập hạn chế vào một dịch vụ HTTP [@rfc6749]. Trong luồng mã ủy quyền, ứng dụng chuyển người dùng đến máy chủ ủy quyền; sau khi xác thực người dùng, máy chủ này chuyển hướng về ứng dụng kèm một mã dùng một lần, và ứng dụng đổi mã đó lấy access token [@rfc6749]. Hệ thống dùng luồng này để cho phép đăng nhập bằng Google và GitHub; phần gọi hai nhà cung cấp do nhóm tự viết bằng lời gọi HTTP, không dùng thư viện OAuth.

**PBKDF2.** PBKDF2 là hàm dẫn xuất khóa từ mật khẩu, nhận mật khẩu, salt, số vòng lặp, độ dài khóa đầu ra và một hàm giả ngẫu nhiên, ví dụ HMAC với một hàm băm thuộc họ SHA-2 [@rfc8018]. Hệ thống băm mật khẩu bằng PBKDF2-HMAC-SHA512 với salt ngẫu nhiên 16 byte, **1.000** vòng lặp và khóa đầu ra 64 byte, rồi lưu cặp salt và băm. RFC 8018 theo khuyến nghị NIST SP 800-132 là số vòng lặp tối thiểu 1.000 [@rfc8018]. Bảng khuyến nghị hiện hành của OWASP Password Storage Cheat Sheet cho PBKDF2-HMAC-SHA512 là 220.000 vòng lặp, cho PBKDF2-HMAC-SHA256 là 600.000 vòng lặp, và xếp Argon2id ở vị trí ưu tiên hàng đầu, còn PBKDF2 được khuyến nghị khi cần tuân thủ FIPS-140 [@owasp_password]. [MISSING: lý do nhóm chọn PBKDF2 với 1.000 vòng lặp, xem câu hỏi cuối]

**SHA-256 và khóa API.** SHA-256 là một hàm băm thuộc họ SHA-2 do FIPS 180-4 quy định, tạo bản tóm tắt cố định 256 bit từ thông điệp có độ dài bất kỳ [@fips180]. Khóa API của hệ thống gồm tiền tố `flapikey-` và 24 byte ngẫu nhiên viết dạng 48 ký tự hex. Cơ sở dữ liệu chỉ lưu bản băm SHA-256 của khóa và 16 ký tự đầu để nhận diện, không lưu khóa ở dạng đọc được. Một khóa có hiệu lực tối đa 90 ngày. Bản băm cho phép đối chiếu khóa khách gửi lên mà không phải giữ khóa gốc.

**HMAC.** HMAC (keyed-hash message authentication code) tạo mã xác thực thông điệp từ một hàm băm và một khóa bí mật chung, theo công thức $\mathrm{HMAC}(K, m) = H\big((K \oplus \mathrm{opad}) \,\Vert\, H((K \oplus \mathrm{ipad}) \,\Vert\, m)\big)$, trong đó $H$ là hàm băm, $K$ là khóa và $m$ là thông điệp [@rfc2104]. Bên nhận tính lại mã từ thông điệp và khóa của mình rồi so sánh với mã nhận được để kiểm tra nguồn gốc và tính toàn vẹn. Hệ thống dùng HMAC-SHA256, tức $H$ là SHA-256, để kiểm tra webhook của SePay (mục @sec:c2-sepay).

[MISSING: các phương án nhóm đã cân nhắc và lý do nhóm chọn JWT, OAuth viết tay, khóa API lưu băm SHA-256, xem câu hỏi cuối]

## 2.8. Cổng thanh toán SePay và cơ chế webhook {#sec:c2-sepay}

SePay cung cấp cổng thanh toán (payment gateway) hỗ trợ chuyển khoản VietQR, VietQRPay của NAPAS và thẻ quốc tế có xác thực 3-D Secure, cùng các webhook thông báo giao dịch ngân hàng theo thời gian thực [@sepay_home]. Với thanh toán một lần, luồng của cổng thanh toán gồm các bước sau [@sepay_flow]:

1. Website của người bán lưu đơn hàng.
2. Website chuẩn bị dữ liệu biểu mẫu thanh toán, ký bằng HMAC-SHA256 và gửi `POST` tới endpoint `/v1/checkout/init` của SePay.
3. SePay kiểm tra chữ ký rồi chuyển hướng khách đến trang thanh toán.
4. SePay xử lý giao dịch với ngân hàng hoặc tổ chức thẻ.
5. SePay gọi các địa chỉ callback và gửi thông báo IPN (Instant Payment Notification) chứa kết quả thanh toán đến máy chủ của người bán.
6. Khách được chuyển về website của người bán để xem kết quả.

Webhook là lời gọi HTTP do SePay chủ động gửi tới địa chỉ do người bán đăng ký khi có sự kiện. SePay cho phép chọn một trong bốn kiểu xác thực webhook: không xác thực, khóa API, OAuth 2.0 và HMAC-SHA256; kiểu HMAC-SHA256 được tài liệu khuyến nghị [@sepay_auth]. Với kiểu này, mỗi yêu cầu mang hai tiêu đề: `X-SePay-Signature` có dạng `sha256=<giá trị hex>` và `X-SePay-Timestamp` là thời điểm ký theo giờ Unix tính bằng giây. Chữ ký là HMAC-SHA256, bằng khóa bí mật của người bán, của chuỗi gồm dấu thời gian, một dấu chấm và nội dung thô của yêu cầu. Bên nhận phải đọc nội dung thô chưa phân tích, kiểm tra dấu thời gian còn mới, tính lại chữ ký và so sánh bằng phép so sánh thời gian không đổi. Yêu cầu có dấu thời gian lệch quá 5 phút so với giờ hiện tại phải bị từ chối để chống phát lại (replay) [@sepay_auth]. Danh sách kiểm tra bảo mật của SePay còn nêu việc dùng HTTPS, loại trùng giao dịch và kiểm tra số tiền cùng tài khoản nhận [@sepay_security].

Trong hệ thống, máy chủ backend dùng SDK `sepay-pg-node` để tạo địa chỉ thanh toán và các trường biểu mẫu cho một đơn nâng cấp gói, kèm ảnh mã QR sinh từ `qr.sepay.vn`; trình duyệt của người dùng được chuyển sang trang của SePay. Đơn hàng được tạo trước ở trạng thái `pending`. Kết quả thanh toán đến máy chủ backend qua webhook `POST /hooks/sepay-payment`, một đường dẫn nằm ngoài tiền tố `api`. Xử lý webhook gồm các bước: từ chối yêu cầu thiếu hai tiêu đề trên; từ chối nếu dấu thời gian lệch quá 300 giây; tính lại HMAC-SHA256 trên chuỗi `${timestamp}.${rawBody}`; so sánh chữ ký bằng hàm so sánh thời gian không đổi; rồi lấy mã đơn hàng từ nội dung thông báo, chấp nhận cả định dạng thông báo của cổng thanh toán lẫn định dạng thông báo giao dịch ngân hàng. Để tránh cộng token hai lần cho cùng một đơn, việc cập nhật chỉ thực hiện khi đơn còn ở trạng thái `pending`.

[MISSING: lý do nhóm chọn SePay thay cho các cổng thanh toán khác, và loại webhook SePay đang được cấu hình (webhook giao dịch ngân hàng hay IPN của cổng thanh toán), xem câu hỏi cuối]

## 2.9. Đóng gói và triển khai bằng Docker Compose {#sec:c2-docker}

Docker Compose mô tả một ứng dụng nhiều container trong một tệp YAML, gồm các dịch vụ (service), mạng (network) và ổ lưu trữ (volume); lệnh `docker compose up` tạo và khởi động toàn bộ [@docker_compose]. Với hệ thống gồm nhiều thành phần như ở các mục trên, Compose cho phép dựng lại cùng một môi trường bằng một lệnh và cấu hình thứ tự khởi động giữa các dịch vụ.

Tệp Compose của hệ thống khai báo chín dịch vụ, liệt kê trong @tbl:c2-compose. Mỗi dịch vụ có giới hạn bộ nhớ riêng; tổng các giới hạn là 10.912 MB, tức khoảng 10,9 GB, trong đó dịch vụ AI chiếm 8.192 MB. Các dịch vụ dùng chung một mạng cầu nối (bridge) nên gọi nhau theo tên dịch vụ. Dữ liệu của MySQL, Redis, etcd, MinIO, Milvus và Neo4j nằm trong các volume có tên. Các dịch vụ có kiểm tra sức khỏe (healthcheck) và điều kiện khởi động: dịch vụ AI chỉ chạy khi Milvus và Neo4j đã khỏe, máy chủ backend chờ MySQL, Redis và dịch vụ AI, và ứng dụng web khởi động sau máy chủ backend.

| Dịch vụ | Phiên bản hoặc cổng | Giới hạn bộ nhớ (MB) |
|---|---|---|
| mysql | MySQL 8.0 | 384 |
| redis | Redis 7 | 64 |
| etcd | etcd 3.5.5 | 96 |
| minio | MinIO | 192 |
| milvus | Milvus 2.4.1 | 896 |
| neo4j | Neo4j 5 | 640 |
| ai-service | cổng 8001 | 8.192 |
| backend | cổng 3001 | 384 |
| frontend | cổng 8080 | 64 |

: Các dịch vụ trong tệp Docker Compose {#tbl:c2-compose}

Ba dịch vụ ứng dụng được dựng từ Dockerfile riêng: máy chủ backend trên Node.js 20, ứng dụng web được build bằng Vite rồi phục vụ qua Nginx, và dịch vụ AI trên Python 3.11. Etcd và MinIO là hai thành phần phụ của Milvus ở chế độ standalone.

[MISSING: các phương án triển khai nhóm đã cân nhắc, lý do chọn Docker Compose và cấu hình máy chủ đích, xem câu hỏi cuối]

## 2.10. Tiểu kết chương 2 {#sec:c2-tieu-ket}

Chương này đã trình bày các khái niệm và công nghệ nền của hệ thống. RAG là nguyên lý chung: truy hồi các đoạn văn bản liên quan rồi mới sinh câu trả lời. Khâu truy hồi dùng vector nhúng 384 chiều, chỉ mục HNSW trên Milvus và điểm cộng theo số Điều và từ khóa, kết hợp một truy vấn Cypher trên Neo4j để lấy ghi chú lịch sử sửa đổi. Khâu sinh dùng mô hình Qwen chạy trên máy chủ riêng, gọi qua giao diện tương thích OpenAI, và được điều phối bởi một đồ thị LangGraph. Phần ứng dụng gồm máy chủ NestJS, ứng dụng React, dịch vụ FastAPI, MySQL và Redis, bảo mật bằng JWT, OAuth 2.0, PBKDF2, SHA-256 và HMAC, nhận thanh toán qua SePay và triển khai bằng Docker Compose. Chương 3 trình bày cách các thành phần này được tổ chức thành kiến trúc và luồng xử lý của hệ thống.
