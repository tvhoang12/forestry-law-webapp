# CHƯƠNG 2. CƠ SỞ LÝ THUYẾT VÀ CÔNG NGHỆ {#sec:c2}

Chương này trình bày các khái niệm và công nghệ mà hệ thống sử dụng. Với mỗi nội dung, chương nêu khái niệm, vai trò trong hệ thống và lý do lựa chọn.

## 2.1. Sinh câu trả lời tăng cường truy hồi (RAG) {#sec:c2-rag}

Mô hình ngôn ngữ lớn (large language model, LLM) lưu tri thức trong tham số của mô hình. Cách lưu này khó cập nhật và khó chỉ ra nguồn của một khẳng định [@lewis2020rag]. Lewis và cộng sự đề xuất sinh câu trả lời tăng cường truy hồi (retrieval-augmented generation, RAG): trước khi sinh, hệ thống truy hồi từ một kho văn bản bên ngoài các đoạn liên quan đến câu hỏi, rồi đưa cả câu hỏi và các đoạn đó cho bộ sinh [@lewis2020rag]. Hệ thống của đồ án giữ nguyên nguyên lý hai bước này nhưng không huấn luyện thêm mô hình nào.

@fig:c2-rag mô tả luồng RAG tổng quát. Câu hỏi được mã hóa để tìm các đoạn gần nhất trong kho văn bản đã lập chỉ mục (bước 1 đến 3). Các đoạn tìm được làm ngữ cảnh, cùng câu hỏi đưa vào bộ sinh (bước 4), và bộ sinh trả về câu trả lời (bước 5). Chất lượng câu trả lời vì vậy phụ thuộc vào hai khâu liên tiếp: bộ truy hồi có tìm đúng đoạn hay không, và bộ sinh có bám vào các đoạn đó hay không.

![Luồng sinh câu trả lời tăng cường truy hồi (RAG) tổng quát. Phỏng theo [@lewis2020rag]](hinh/out/c2_rag.svg){#fig:c2-rag width=11.6cm}

Trong hệ thống, văn bản pháp luật lâm nghiệp được chia thành các đoạn văn bản (chunk), thường là một Khoản hoặc một Điều, và lưu trong cơ sở dữ liệu vector. Bộ truy hồi kết hợp tìm kiếm vector với tìm kiếm từ khóa BM25, ưu tiên Điều được nêu đích danh, rồi bổ sung ghi chú lịch sử sửa đổi từ cơ sở dữ liệu đồ thị ([mục 2.2](#sec:c2-vector) và [mục 2.3](#sec:c2-neo4j)). Bộ sinh là mô hình ngôn ngữ Qwen ([mục 2.4](#sec:c2-llm)), được yêu cầu trích dẫn Điều, Khoản và tên văn bản, và chỉ dùng ngữ cảnh đã truy hồi.

Hai phương án khác là dùng trực tiếp LLM không truy hồi, hoặc tinh chỉnh LLM trên văn bản pháp luật. Nhóm chọn RAG vì truy hồi cho phép mô hình dựa vào nội dung các điều khoản đang có hiệu lực trong kho văn bản và dẫn được căn cứ, thay vì dựa vào kiến thức có sẵn trong tham số của mô hình. Cách này cũng giúp câu trả lời bám sát văn bản và giảm khả năng mô hình bịa thông tin. Kho văn bản cập nhật bằng cách nạp lại dữ liệu, không cần huấn luyện lại mô hình.

## 2.2. Vector nhúng, tìm kiếm lân cận gần đúng và truy hồi lai {#sec:c2-vector}

**Vector nhúng câu.** Vector nhúng (embedding) biểu diễn một đoạn văn bản bằng một vector số thực sao cho các văn bản có nghĩa gần nhau nằm gần nhau. Sentence-BERT mã hóa mỗi câu độc lập thành một vector, và các vector so sánh được bằng độ tương đồng cosine [@reimers2019sbert]. Mô hình `paraphrase-multilingual-MiniLM-L12-v2` là phiên bản đa ngôn ngữ của `paraphrase-MiniLM-L12-v2`, được huấn luyện bằng chưng cất tri thức trên dữ liệu song song của hơn 50 ngôn ngữ, trong đó có tiếng Việt [@reimers2020multilingual; @sbert_pretrained]. Mô hình ánh xạ câu và đoạn văn vào không gian 384 chiều và đọc tối đa 128 token đầu vào [@hf_minilm]. Dịch vụ AI nạp mô hình này, chạy trên CPU và chuẩn hóa mọi vector đầu ra về độ dài 1.

**Độ tương đồng cosine.** Độ tương đồng cosine giữa hai vector $\mathbf{a}$ và $\mathbf{b}$ là cosin của góc giữa chúng:

$$\cos(\mathbf{a},\mathbf{b}) = \frac{\mathbf{a}\cdot\mathbf{b}}{\lVert\mathbf{a}\rVert\,\lVert\mathbf{b}\rVert}$$

Giá trị nằm trong khoảng từ $-1$ đến $1$ và càng lớn thì hai vector càng giống nhau [@milvus_metric]. Khi cả hai vector đã chuẩn hóa, cosine trùng với tích vô hướng.

**Tìm kiếm lân cận gần đúng và HNSW.** Tìm chính xác k vector gần nhất đòi hỏi so sánh với mọi vector trong kho, nên các hệ thống thường dùng tìm kiếm lân cận gần đúng (ANN). Hierarchical Navigable Small World (HNSW) xây đồ thị nhiều tầng và truy vấn đi từ tầng trên xuống để thu hẹp dần vùng tìm kiếm, nên độ phức tạp tìm kiếm tăng theo hàm logarit của kích thước kho [@malkov2020hnsw]. Chỉ mục HNSW của Milvus có ba tham số: `M` (số kết nối tối đa của mỗi nút), `efConstruction` (số ứng viên khi dựng chỉ mục) và `ef` (số ứng viên khi tìm kiếm) [@milvus_hnsw].

**Milvus.** Milvus là hệ quản trị dữ liệu vector chuyên dụng [@wang2021milvus]. Hệ thống dùng Milvus 2.4.1 ở chế độ standalone, với một collection mà mỗi dòng là một cửa sổ nhúng của một đoạn văn bản, kèm các trường của đoạn đó. Vì mô hình embedding chỉ đọc 128 token đầu vào, đoạn dài hơn được chia thành nhiều cửa sổ lặp lại tiêu đề (tên văn bản, Điều, Khoản) và gối nhau 32 token. Khi tìm kiếm, các cửa sổ cùng một đoạn được gộp lại và lấy cosine cao nhất làm điểm của đoạn.

**BM25.** Tìm kiếm vector có thể bỏ sót đoạn chứa đúng thuật ngữ hoặc số hiệu mà câu hỏi nêu. Vì vậy hệ thống chấm thêm điểm từ khóa bằng BM25, hàm xếp hạng thuộc khung mô hình liên quan xác suất [@robertson2009bm25]:

$$\mathrm{BM25}(q,d) = \sum_{t \in q} \mathrm{IDF}(t)\cdot\frac{f(t,d)\,(k_1+1)}{f(t,d) + k_1\left(1 - b + b\,\frac{\lvert d\rvert}{\overline{\lvert d\rvert}}\right)}, \qquad \mathrm{IDF}(t) = \ln\left(1 + \frac{N - n_t + 0{,}5}{n_t + 0{,}5}\right)$$

Trong đó $f(t,d)$ là số lần từ $t$ xuất hiện trong đoạn $d$, $\lvert d\rvert$ là độ dài đoạn tính bằng số từ, $\overline{\lvert d\rvert}$ là độ dài trung bình của các đoạn, $N$ là số đoạn trong kho và $n_t$ là số đoạn chứa $t$. Hệ thống dùng $k_1 = 1{,}5$ và $b = 0{,}75$. Từ ở đây gồm từng âm tiết viết thường và từng cặp âm tiết liền nhau, để BM25 phân biệt được cụm từ như "giao rừng". Chỉ mục BM25 được dựng trong bộ nhớ của dịch vụ AI từ chính các đoạn đọc ra từ collection Milvus, nên hai cách tìm kiếm luôn dùng cùng một kho.

**Hợp nhất bằng RRF.** Điểm cosine và điểm BM25 có thang khác nhau nên không cộng trực tiếp được. Reciprocal Rank Fusion (RRF) chỉ dùng thứ hạng: mỗi đoạn nhận tổng nghịch đảo thứ hạng của nó trong từng danh sách kết quả [@cormack2009rrf]:

$$\mathrm{RRF}(d) = \sum_{r \in R} \frac{1}{k + r(d)}$$

Trong đó $R$ là tập các danh sách xếp hạng, ở đây gồm danh sách theo cosine và danh sách theo BM25; $r(d)$ là thứ hạng của đoạn $d$ trong danh sách $r$; $k$ là hằng số, hệ thống dùng $k = 60$.

**Ưu tiên Điều được nêu đích danh và ngưỡng bằng chứng.** Khi câu hỏi nêu "Điều N", có thể kèm "khoản K", các đoạn thuộc Điều đó được xếp trước mọi đoạn khác. Điều được nêu chỉ được tính khi văn bản cũng khớp: văn bản được nhắc trong câu hỏi qua số hiệu hoặc tên luật; nếu câu hỏi không nhắc văn bản nào thì văn bản mặc định là Luật Lâm nghiệp. Các đoạn còn lại xếp theo điểm RRF. Sau khi xếp hạng, một đoạn chỉ được đưa vào ngữ cảnh khi có ít nhất một bằng chứng: thuộc Điều được nêu đích danh; hoặc có cosine với câu hỏi từ 0,45 trở lên; hoặc có độ phủ từ khóa từ 0,5 trở lên. Độ phủ từ khóa là tỉ lệ giữa tổng IDF của các từ trong câu hỏi có mặt trong đoạn và tổng IDF của mọi từ trong câu hỏi. Hệ thống lấy tối đa 5 đoạn đạt ngưỡng cho gói `free` và 8 đoạn cho gói trả phí. Nếu không đoạn nào đạt, ngữ cảnh rỗng và hệ thống trả lời rằng không tìm thấy điều khoản liên quan. Cấu hình được tóm tắt trong @tbl:c2-vector-cfg.

| Thành phần | Giá trị |
|---|---|
| Mô hình embedding | `paraphrase-multilingual-MiniLM-L12-v2` |
| Số chiều vector; độ dài đầu vào tối đa | 384; 128 token |
| Cửa sổ nhúng của đoạn dài | Lặp lại tiêu đề; hai cửa sổ liền nhau gối 32 token |
| Chỉ mục, độ đo | HNSW, COSINE |
| `M`, `efConstruction` (dựng chỉ mục); `ef` (tìm kiếm) | 8, 64; 64 |
| Số cửa sổ lấy từ Milvus; số đoạn lấy từ BM25 | 40; 40 |
| Tham số BM25 $k_1$, $b$; hằng số RRF $k$ | 1,5; 0,75; 60 |
| Ngưỡng bằng chứng | Điều được nêu đích danh, hoặc cosine $\ge$ 0,45, hoặc độ phủ từ khóa $\ge$ 0,5 |
| Số đoạn đưa vào ngữ cảnh | 5 (gói `free`); 8 (gói trả phí) |

: Cấu hình vector nhúng và truy hồi lai trong hệ thống {#tbl:c2-vector-cfg}

Các tham số truy hồi là giá trị mặc định trong mã và đổi được bằng biến môi trường. BM25 được thêm vào vì tìm kiếm vector bỏ sót thuật ngữ và số hiệu; RRF được chọn vì chỉ cần thứ hạng, không cần chuẩn hóa hai thang điểm. Ngưỡng độ phủ từ khóa 0,5 được hiệu chỉnh bằng chế độ `lexical` của script đánh giá, trên bộ câu hỏi đánh giá ([mục 5.5](#sec:c5-truy-hoi)). [MISSING: lý do nhóm chọn mô hình embedding này và cơ sở của ngưỡng cosine 0,45, hằng số k = 60 và số đoạn 5, 8]

## 2.3. Cơ sở dữ liệu đồ thị Neo4j {#sec:c2-neo4j}

Mô hình đồ thị thuộc tính (property graph) biểu diễn dữ liệu bằng các nút và các quan hệ có hướng; cả nút và quan hệ đều có thể mang thuộc tính [@neo4j_concepts]. Neo4j là cơ sở dữ liệu theo mô hình này, và Cypher là ngôn ngữ truy vấn khai báo của nó [@neo4j_cypher; @francis2018cypher]. Mô hình này phù hợp với dữ liệu phân cấp và tham chiếu chéo, như văn bản pháp luật gồm luật, chương, Điều, Khoản và các văn bản sửa đổi.

Hệ thống dùng Neo4j bản 5 (community) chạy trong Docker. Lược đồ đồ thị gồm bốn nhãn nút (`VanBan`, `Chuong`, `Dieu`, `Khoan`) và sáu kiểu quan hệ (`THUOC_VAN_BAN`, `THUOC_CHUONG`, `THUOC_DIEU`, `SUA_DOI_BOI`, `SUA_DOI_VAN_BAN`, `TRICH_TU`). Định danh của nút `Dieu` gồm mã văn bản và số Điều, nên Điều 5 của Luật Lâm nghiệp và Điều 5 của một nghị định là hai nút khác nhau. Thuộc tính cần cho truy hồi là `historical_note`, tức ghi chú lịch sử sửa đổi của Điều.

Khi truy hồi, hệ thống thực hiện đúng một truy vấn Cypher cho mỗi câu hỏi. Truy vấn nhận danh sách định danh Điều của các đoạn đã được chọn làm ngữ cảnh, rồi trả về `historical_note` của những Điều đã được đánh dấu là có sửa đổi. Ghi chú tìm được được đính kèm vào ngữ cảnh gửi cho mô hình ngôn ngữ, ngay sau nội dung của Điều tương ứng, để tác tử tổng hợp so sánh được quy định trước và sau sửa đổi. Neo4j là thành phần bắt buộc của bước truy hồi: nếu không truy vấn được, yêu cầu thất bại với mã HTTP 503.

Nhóm dùng Neo4j vì dữ liệu pháp luật vốn có cấu trúc đồ thị (văn bản, chương, Điều, Khoản, quan hệ sửa đổi), nên lưu thành đồ thị cho phép mở rộng sang các câu hỏi cần nối nhiều thực thể. Cái giá là thêm một hệ thống phải nạp, đồng bộ và vận hành, và độ trễ cùng độ phức tạp tăng theo. Ở phiên bản hiện tại, hệ thống mới dùng Neo4j để tra ghi chú sửa đổi, chưa duyệt các quan hệ giữa các nút khi trả lời.

## 2.4. Mô hình ngôn ngữ lớn Qwen và giao diện API tương thích OpenAI {#sec:c2-llm}

**Mô hình Qwen.** Mô hình cho bước sinh là `Qwen/Qwen3.5-4B`, khoảng 4 tỷ tham số, cấp phép Apache-2.0, ngữ cảnh gốc 262.144 token [@qwen35_card]. Hệ thống chỉ dùng đầu vào văn bản. Mô hình có chế độ suy nghĩ (thinking mode): mặc định sinh chuỗi suy luận trong cặp thẻ `<think>` trước khi trả lời, và tắt được bằng tham số `enable_thinking` [@qwen35_card]. Mô hình được phục vụ bằng vLLM trên GPU của máy chủ triển khai.

**Giao diện API tương thích OpenAI.** Dịch vụ AI gọi mô hình qua giao diện chat completions: `POST /v1/chat/completions` mang danh sách `messages`, tên `model`, `temperature` và giới hạn token sinh [@openai_chat]. Giao diện chung này cho phép đổi máy chủ suy luận mà không đổi mã gọi. Dịch vụ lấy câu trả lời từ `choices[0].message.content`, bỏ phần suy luận trong thẻ `<think>` và đọc số token từ trường `usage`. Khi máy chủ lỗi hoặc quá thời hạn, máy chủ backend nhận mã 502 và không có đường trả lời dự phòng.

Các tham số sinh được tóm tắt trong @tbl:c2-llm-cfg. Mọi lời gọi dùng `temperature` 0,2, thấp hơn mức 0,7 mà trang mô tả mô hình khuyến nghị cho chế độ không suy nghĩ [@qwen35_card]. Chế độ suy nghĩ chỉ bật ở bước tổng hợp khi câu hỏi khớp một trong 19 mẫu về mức xử phạt, khối lượng gỗ và tranh chấp.

| Tham số | Giá trị |
|---|---|
| Mô hình cấu hình mặc định | `Qwen/Qwen3.5-4B` |
| Điểm cuối; thời gian chờ mỗi lời gọi | `POST /v1/chat/completions`; 120 giây |
| `temperature` | 0,2 |
| `max_tokens` của bước tổng hợp; của các bước phụ | 2.048; 512 |
| Chế độ suy nghĩ | Tắt; bật ở bước tổng hợp khi câu hỏi khớp 1 trong 19 mẫu |

: Tham số gọi mô hình ngôn ngữ trong dịch vụ AI {#tbl:c2-llm-cfg}

Giai đoạn đầu, nhóm dùng API Gemini nhưng thấy mô hình này dễ sinh nội dung không có trong dữ liệu được nạp, nên chuyển sang Qwen ở mức tham số thấp (4 tỷ): mô hình này bám dữ liệu nạp tốt hơn trong thử nghiệm của nhóm và phù hợp với tài nguyên máy chủ triển khai.

## 2.5. Điều phối đa tác tử với LangGraph {#sec:c2-langgraph}

LangGraph là thư viện mô tả quy trình nhiều bước dưới dạng đồ thị có trạng thái gồm trạng thái dùng chung (state), các nút (node) là hàm thực hiện một bước, và các cạnh (edge), trong đó cạnh có điều kiện chọn nút kế tiếp theo trạng thái hiện tại; đồ thị phải được biên dịch trước khi chạy [@langgraph_graph_api].

Trong hệ thống, điều phối đa tác tử là một đồ thị LangGraph chạy trong dịch vụ AI, có bảy nút: tác tử định tuyến, tác tử viết lại câu hỏi, bước truy hồi lai, bước phân tích ngữ cảnh, tác tử tổng hợp, tác tử kiểm duyệt và tác tử trò chuyện. Hai cạnh có điều kiện chọn giữa nhánh pháp lý và nhánh trò chuyện, và cho phép quay lại tác tử tổng hợp sau bước kiểm duyệt. Đồ thị không kèm bộ lưu trạng thái; lịch sử hội thoại do máy chủ backend gửi kèm từng yêu cầu. Chi tiết ở Chương 3.

Nhóm chọn LangGraph vì các ưu điểm sau:

- mô tả quy trình dưới dạng đồ thị có trạng thái, nên mỗi bước (định tuyến, viết lại, truy hồi, tổng hợp, kiểm duyệt) là một nút riêng, dễ đọc, dễ thay thế và dễ kiểm thử từng nút;
- cạnh có điều kiện cho phép rẽ nhánh theo ý định câu hỏi và quay lại bước tổng hợp khi bản nháp bị kiểm duyệt từ chối, điều mà chuỗi gọi tuyến tính khó diễn đạt;
- tích hợp với hệ sinh thái LangChain, và có bản cho cả Python lẫn JavaScript, nên không buộc nhóm vào một ngôn ngữ;
- dễ mở rộng: thêm tác tử mới chỉ cần thêm nút và cạnh.

Nhóm chưa cân nhắc thư viện điều phối khác.

## 2.6. Nền tảng phát triển ứng dụng web {#sec:c2-web}

Hệ thống gồm ba thành phần ứng dụng viết bằng ba khung làm việc khác nhau, cùng cơ sở dữ liệu quan hệ MySQL và kho khóa-giá trị Redis. Phiên bản các thư viện chính nêu ở [mục 4.1](#sec:c4-moi-truong).


**NestJS.** NestJS tổ chức ứng dụng thành các module; mỗi module khai báo các controller tiếp nhận yêu cầu và các provider chứa logic [@nestjs_modules]. Guard quyết định một yêu cầu có được chuyển tới hàm xử lý hay không [@nestjs_guards]; pipe biến đổi hoặc kiểm tra tham số và chặn dữ liệu không hợp lệ [@nestjs_pipes]. Máy chủ backend có chín module nghiệp vụ (auth, user, user-info, news, documents, chatbot, api-key, subscription, payment) và sáu guard, trong đó chỉ hai guard của chatbot chấp nhận khóa API ([mục 3.6](#sec:c3-xac-thuc)). `ValidationPipe` được bật toàn cục với tùy chọn `whitelist`, loại các thuộc tính không khai báo trong DTO [@nestjs_validation].

**React và Vite.** React xây giao diện từ các component và cập nhật khi trạng thái thay đổi [@react_learn]; Vite phục vụ mã theo mô-đun ES khi phát triển và đóng gói cho môi trường chạy thật [@vite_why]. Ứng dụng web còn dùng react-router, thư viện TipTap cho trình soạn thảo của quản trị viên, và được phục vụ bằng Nginx.

**FastAPI.** FastAPI là khung làm việc Python xây trên Starlette và Pydantic, tự động kiểm tra dữ liệu theo kiểu khai báo và sinh tài liệu OpenAPI [@fastapi_home].

**MySQL.** MySQL là hệ quản trị cơ sở dữ liệu quan hệ dùng SQL [@mysql_intro]. Hệ thống chạy MySQL 8.0, truy cập bằng thư viện `mysql2` qua một lớp bọc của nhóm. Lớp này nhận câu SQL có tham số đặt tên và chuyển thành truy vấn tham số của `mysql2` ([mục 4.3](#sec:c4-backend)).

**Redis.** Redis là kho dữ liệu cấu trúc lưu trong bộ nhớ, truy cập theo khóa [@redis_store], mỗi khóa có thể đặt thời gian sống [@redis_expire]. Máy chủ backend chỉ dùng Redis để kiểm tra trạng thái kết nối; mã xác minh và bộ đếm đăng nhập sai nằm trong bộ nhớ tiến trình backend.

Hệ thống dùng MySQL vì MySQL thuận tiện khi dựng và triển khai trên Linux. Phần RAG viết bằng Python và tách thành dịch vụ riêng để tương thích với các tác tử trong dịch vụ AI. [MISSING: lý do nhóm chọn NestJS, React và Redis]

## 2.7. Xác thực và bảo mật {#sec:c2-bao-mat}

Mục này nêu các chuẩn mà hệ thống áp dụng cho xác thực người dùng (JWT theo RFC 7519 và RFC 7518, OAuth 2.0 theo RFC 6749), lưu mật khẩu (PBKDF2-HMAC-SHA512 theo RFC 8018), lưu khóa API (SHA-256 theo FIPS 180-4) và ký dữ liệu gửi cổng thanh toán (HMAC-SHA256 theo RFC 2104).



**JWT.** JSON Web Token (JWT) là cách biểu diễn gọn, an toàn trong URL, cho một tập khẳng định truyền giữa hai bên [@rfc7519]. Thuật toán HS256 ký token bằng HMAC với SHA-256 và một khóa bí mật dùng chung dài ít nhất 256 bit [@rfc7518]. Khi đăng nhập thành công, máy chủ backend phát hành token HS256 chứa mã người dùng, tên đăng nhập, vai trò và một mã phiên `jti` ngẫu nhiên dạng UUID. Thời hạn của token đặt bằng biến `JWT_EXPIRES_IN`, mặc định 1 ngày. Token được đặt vào cookie `fl_jwt` có thuộc tính HttpOnly và mọi guard nhận JWT đều xác minh token này. JWT vẫn hợp lệ tới khi hết hạn, kể cả sau khi đăng xuất, nên máy chủ backend ghi `jti` của token vào bảng `RevokedSessions` khi đăng xuất; mọi guard từ chối token có `jti` nằm trong bảng này, và khi không đọc được bảng thì yêu cầu thất bại chứ không được cho qua. Nhóm chọn JWT trong cookie HttpOnly vì phiên không cần lưu trạng thái ở máy chủ và mã JavaScript trên trình duyệt không đọc được cookie này.

**OAuth 2.0.** OAuth 2.0 là khung ủy quyền cho phép ứng dụng bên thứ ba truy cập hạn chế vào một dịch vụ HTTP [@rfc6749]. Trong luồng mã ủy quyền, người dùng được chuyển tới máy chủ ủy quyền, rồi quay về ứng dụng kèm một mã dùng một lần để đổi lấy access token [@rfc6749]. Hệ thống dùng luồng này để đăng nhập bằng Google và GitHub, giúp người dùng không phải tạo thêm mật khẩu; phần gọi hai nhà cung cấp do nhóm tự viết bằng lời gọi HTTP vì luồng chỉ cần vài lời gọi.

**PBKDF2.** PBKDF2 là hàm dẫn xuất khóa từ mật khẩu, nhận mật khẩu, salt, số vòng lặp, độ dài khóa đầu ra và một hàm giả ngẫu nhiên, ví dụ HMAC với một hàm băm thuộc họ SHA-2 [@rfc8018]. Hệ thống băm mật khẩu bằng PBKDF2-HMAC-SHA512 với salt ngẫu nhiên 16 byte, 210.000 vòng lặp và khóa đầu ra 64 byte. Chuỗi lưu ghi cả số vòng lặp, salt và bản băm, nên có thể tăng số vòng lặp về sau mà mật khẩu cũ vẫn kiểm tra được. Mật khẩu băm theo định dạng cũ, với 1.000 vòng lặp, vẫn đăng nhập được và được băm lại theo số vòng lặp mới ngay khi người dùng đăng nhập đúng. RFC 8018 nêu số vòng lặp tối thiểu là 1.000 [@rfc8018]. OWASP Password Storage Cheat Sheet hiện nêu 220.000 vòng lặp cho PBKDF2-HMAC-SHA512 và 600.000 cho PBKDF2-HMAC-SHA256, xếp Argon2id ở vị trí ưu tiên hàng đầu và khuyến nghị PBKDF2 khi cần tuân thủ FIPS-140 [@owasp_password]. Nhóm quyết định nâng số vòng lặp lên 220.000 theo khuyến nghị này. [MISSING: sửa hằng số số vòng lặp trong mã từ 210.000 lên 220.000, rồi sửa bảng trên và Chương 4 cho khớp]

**SHA-256 và khóa API.** SHA-256 là hàm băm họ SHA-2 do FIPS 180-4 quy định, tạo bản tóm tắt 256 bit [@fips180]. Khóa API gồm tiền tố `flapikey-` và 24 byte ngẫu nhiên (48 ký tự hex); cơ sở dữ liệu chỉ lưu bản băm SHA-256 và 16 ký tự đầu để nhận diện. Vì khóa là chuỗi ngẫu nhiên dài nên không cần băm chậm như mật khẩu. Khóa có hiệu lực tối đa 90 ngày và chỉ dùng cho các endpoint của chatbot.

**HMAC.** HMAC (keyed-hash message authentication code) tạo mã xác thực thông điệp từ một hàm băm và một khóa bí mật chung, $\mathrm{HMAC}(K, m) = H\big((K \oplus \mathrm{opad}) \,\Vert\, H((K \oplus \mathrm{ipad}) \,\Vert\, m)\big)$, với $H$ là hàm băm, $K$ là khóa và $m$ là thông điệp [@rfc2104]. HMAC-SHA256 là thuật toán ký của JWT HS256 và của các trường biểu mẫu thanh toán SePay ([mục 2.8](#sec:c2-sepay)).

## 2.8. Cổng thanh toán SePay và cơ chế webhook {#sec:c2-sepay}

SePay cung cấp cổng thanh toán hỗ trợ chuyển khoản VietQR, VietQRPay của NAPAS và thẻ quốc tế, cùng các webhook thông báo giao dịch ngân hàng theo thời gian thực [@sepay_home]; tài liệu có tại https://docs.sepay.vn/. Với thanh toán một lần, website người bán lưu đơn hàng, ký dữ liệu biểu mẫu bằng HMAC-SHA256 và gửi `POST` tới `/v1/checkout/init`; SePay chuyển hướng khách đến trang thanh toán, xử lý giao dịch với ngân hàng, rồi gửi thông báo IPN (Instant Payment Notification) tới máy chủ người bán và chuyển khách về website người bán [@sepay_flow].

Webhook là lời gọi HTTP do SePay chủ động gửi tới địa chỉ do người bán đăng ký khi có sự kiện. SePay cho phép chọn một trong bốn kiểu xác thực webhook: không xác thực, khóa API, OAuth 2.0 và HMAC-SHA256, trong đó HMAC-SHA256 được tài liệu khuyến nghị [@sepay_auth]. Với kiểu này, mỗi yêu cầu mang tiêu đề `X-SePay-Signature` và `X-SePay-Timestamp`; chữ ký là HMAC-SHA256 của chuỗi gồm dấu thời gian, một dấu chấm và nội dung thô của yêu cầu, và yêu cầu có dấu thời gian lệch quá 5 phút phải bị từ chối để chống phát lại [@sepay_auth]. Danh sách kiểm tra bảo mật của SePay còn nêu việc dùng HTTPS, loại trùng giao dịch, và kiểm tra số tiền cùng tài khoản nhận [@sepay_security].

Trong hệ thống, máy chủ backend dùng SDK `sepay-pg-node` để tạo biểu mẫu thanh toán đã ký cho đơn nâng cấp gói, với phương thức chuyển khoản quét VietQR; đơn được tạo trước ở trạng thái `pending`. Kết quả thanh toán đến qua webhook `POST /hooks/sepay-payment`, xác thực bằng khóa bí mật dùng chung trong tiêu đề `X-Secret-Key` (băm SHA-256 cả hai khóa rồi so sánh bằng hàm so sánh thời gian không đổi), không dùng chữ ký HMAC. Hệ thống chỉ xử lý `ORDER_PAID` để kích hoạt đơn và `TRANSACTION_VOID` để ghi nhận giao dịch bị hủy. Khi kích hoạt, máy chủ khóa dòng đơn trong một transaction, đối chiếu số tiền và loại tiền, và chỉ kích hoạt khi đơn còn `pending`; thông báo lặp lại không cộng token lần hai.

Nhóm chọn SePay vì SePay có chế độ thử nghiệm (sandbox), giúp nhóm kiểm thử luồng thanh toán độc lập mà không tốn chi phí giao dịch thật. SePay cũng cho phép nhà nghiên cứu độc lập, chưa có giấy phép kinh doanh, tạo trang thanh toán.

## 2.9. Đóng gói và triển khai bằng Docker Compose {#sec:c2-docker}

Docker Compose mô tả ứng dụng nhiều container trong một tệp YAML gồm các dịch vụ, mạng và ổ lưu trữ; lệnh `docker compose up` tạo và khởi động toàn bộ [@docker_compose]. Tệp Compose của hệ thống khai báo chín dịch vụ: MySQL 8.0, Redis 7, etcd, MinIO, Milvus 2.4.1, Neo4j 5, dịch vụ AI, máy chủ backend và ứng dụng web, mỗi dịch vụ có giới hạn bộ nhớ riêng (tổng 10.912 MB, trong đó dịch vụ AI 8.192 MB). Các dịch vụ dùng chung một mạng cầu nối và gọi nhau theo tên; dịch vụ AI chỉ chạy khi Milvus và Neo4j khỏe, và máy chủ backend chờ MySQL, Redis và dịch vụ AI.

Nhóm chọn Docker vì Docker đóng gói hệ thống thành các image chạy độc lập, nên môi trường trên máy phát triển và trên máy chủ giống nhau và việc triển khai đồng bộ hơn.

## 2.10. Tiểu kết chương 2 {#sec:c2-tieu-ket}

Chương này đã trình bày các khái niệm và công nghệ nền của hệ thống. RAG là nguyên lý chung: truy hồi các đoạn văn bản liên quan rồi mới sinh câu trả lời. Khâu truy hồi dùng vector nhúng 384 chiều với chỉ mục HNSW trên Milvus, kết hợp với BM25 bằng RRF, giữ lại các đoạn có bằng chứng, rồi dùng một truy vấn Cypher trên Neo4j để lấy ghi chú lịch sử sửa đổi. Khâu sinh dùng mô hình Qwen chạy bằng vLLM, gọi qua giao diện tương thích OpenAI, và được điều phối bởi một đồ thị LangGraph. Phần ứng dụng gồm máy chủ NestJS, ứng dụng React, dịch vụ FastAPI, MySQL và Redis, bảo mật bằng JWT có thu hồi khi đăng xuất, OAuth 2.0, PBKDF2, SHA-256 và HMAC, nhận thanh toán qua SePay và triển khai bằng Docker Compose. Chương 3 trình bày cách các thành phần này được tổ chức thành kiến trúc và luồng xử lý của hệ thống.
