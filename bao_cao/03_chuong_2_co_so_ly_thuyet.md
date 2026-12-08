# CHƯƠNG 2. CƠ SỞ LÝ THUYẾT VÀ CÔNG NGHỆ {#sec:c2}

Chương này trình bày các khái niệm và công nghệ mà hệ thống sử dụng. Với mỗi nội dung, chương nêu khái niệm, vai trò trong hệ thống và lý do lựa chọn.

## 2.1. Sinh câu trả lời tăng cường truy hồi (RAG) {#sec:c2-rag}

Mô hình ngôn ngữ lớn (large language model, LLM) lưu tri thức trong tham số của mô hình, nên khó cập nhật và khó chỉ ra nguồn của một khẳng định [@lewis2020rag]. Lewis và cộng sự đề xuất sinh câu trả lời tăng cường truy hồi (retrieval-augmented generation, RAG): trước khi sinh, hệ thống truy hồi từ một kho văn bản bên ngoài các đoạn liên quan đến câu hỏi, rồi đưa cả câu hỏi và các đoạn đó cho bộ sinh [@lewis2020rag]. Hệ thống của đồ án giữ nguyên nguyên lý hai bước này nhưng không huấn luyện thêm mô hình nào.

@fig:c2-rag mô tả luồng này: câu hỏi được mã hóa để tìm các đoạn gần nhất trong kho đã lập chỉ mục (bước 1 đến 3), các đoạn đó cùng câu hỏi được đưa vào bộ sinh (bước 4), và bộ sinh trả câu trả lời (bước 5). Chất lượng câu trả lời vì vậy phụ thuộc vào việc bộ truy hồi có tìm đúng đoạn và bộ sinh có bám vào các đoạn đó hay không.

![Luồng sinh câu trả lời tăng cường truy hồi (RAG) tổng quát. Phỏng theo [@lewis2020rag]](hinh/out/c2_rag.svg){#fig:c2-rag width=12.7cm}

Trong hệ thống, văn bản pháp luật lâm nghiệp được chia thành các đoạn (chunk), thường là một Khoản hoặc một Điều. Bộ truy hồi kết hợp tìm kiếm vector với BM25, ưu tiên Điều được nêu đích danh và bổ sung ghi chú sửa đổi từ cơ sở dữ liệu đồ thị ([mục 2.2](#sec:c2-vector) và [mục 2.3](#sec:c2-neo4j)). Bộ sinh là mô hình Qwen ([mục 2.4](#sec:c2-llm)), được yêu cầu trích dẫn Điều, Khoản, tên văn bản và chỉ dùng ngữ cảnh đã truy hồi.

Hai phương án khác là dùng LLM không truy hồi hoặc tinh chỉnh LLM trên văn bản pháp luật. Nhóm chọn RAG vì mô hình dựa vào điều khoản đang có trong kho và dẫn được căn cứ thay vì kiến thức trong tham số, nhằm giữ câu trả lời bám văn bản và hạn chế nội dung bịa; kho cũng cập nhật bằng cách nạp lại dữ liệu, không cần huấn luyện lại.

## 2.2. Vector nhúng, tìm kiếm lân cận gần đúng và truy hồi lai {#sec:c2-vector}

**Vector nhúng câu.** Vector nhúng (embedding) biểu diễn một đoạn văn bản bằng một vector số thực sao cho các văn bản có nghĩa gần nhau nằm gần nhau. Sentence-BERT mã hóa mỗi câu độc lập thành một vector để so sánh bằng độ tương đồng cosine [@reimers2019sbert]. Mô hình paraphrase-multilingual-MiniLM-L12-v2 là bản đa ngôn ngữ của paraphrase-MiniLM-L12-v2, huấn luyện bằng chưng cất tri thức trên dữ liệu song song của hơn 50 ngôn ngữ, có tiếng Việt [@reimers2020multilingual; @sbert_pretrained]; mô hình cho vector 384 chiều và đọc tối đa 128 token đầu vào [@hf_minilm]. Dịch vụ AI chạy mô hình trên CPU.

**Độ tương đồng cosine.** Độ tương đồng cosine giữa hai vector $\mathbf{a}$ và $\mathbf{b}$ là cosin của góc giữa chúng:

$$\cos(\mathbf{a},\mathbf{b}) = \frac{\mathbf{a}\cdot\mathbf{b}}{\lVert\mathbf{a}\rVert\,\lVert\mathbf{b}\rVert}$$ {#eq:cosine}

Giá trị của @eq:cosine từ $-1$ đến $1$, càng lớn càng giống nhau [@milvus_metric]; với vector đã chuẩn hóa, cosine trùng với tích vô hướng.

**Tìm kiếm lân cận gần đúng và HNSW.** Tìm chính xác k vector gần nhất đòi hỏi so sánh với mọi vector trong kho, nên thường dùng tìm kiếm lân cận gần đúng (ANN). Hierarchical Navigable Small World (HNSW) xây đồ thị nhiều tầng và truy vấn đi từ tầng trên xuống để thu hẹp dần vùng tìm kiếm, nên độ phức tạp tăng theo hàm logarit của kích thước kho [@malkov2020hnsw]. Chỉ mục HNSW của Milvus có ba tham số: M (số kết nối tối đa mỗi nút), efConstruction (số ứng viên khi dựng) và ef (số ứng viên khi tìm) [@milvus_hnsw].

**Milvus.** Milvus là hệ quản trị dữ liệu vector chuyên dụng [@wang2021milvus]. Hệ thống dùng Milvus ở chế độ standalone, mỗi dòng của collection là một cửa sổ nhúng của một đoạn. Vì mô hình chỉ đọc 128 token, đoạn dài được chia thành các cửa sổ lặp lại tiêu đề và gối nhau 32 token; điểm của đoạn là cosine cao nhất trong các cửa sổ của nó.

**BM25.** Tìm kiếm vector có thể bỏ sót đoạn chứa đúng thuật ngữ hoặc số hiệu mà câu hỏi nêu, nên hệ thống chấm thêm điểm từ khóa bằng BM25, hàm xếp hạng thuộc khung mô hình liên quan xác suất [@robertson2009bm25]:

$$\mathrm{BM25}(q,d) = \sum_{t \in q} \mathrm{IDF}(t)\cdot\frac{f(t,d)\,(k_1+1)}{f(t,d) + k_1\left(1 - b + b\,\frac{\lvert d\rvert}{\overline{\lvert d\rvert}}\right)}, \qquad \mathrm{IDF}(t) = \ln\left(1 + \frac{N - n_t + 0{,}5}{n_t + 0{,}5}\right)$$ {#eq:bm25}

Trong @eq:bm25, $f(t,d)$ là số lần từ $t$ xuất hiện trong đoạn $d$, $\lvert d\rvert$ và $\overline{\lvert d\rvert}$ là độ dài đoạn và độ dài trung bình (tính bằng số từ), $N$ là số đoạn trong kho, $n_t$ là số đoạn chứa $t$; hệ thống dùng $k_1 = 1{,}5$ và $b = 0{,}75$. "Từ" gồm từng âm tiết viết thường và từng cặp âm tiết liền nhau. Chỉ mục BM25 được dựng trong bộ nhớ từ chính các đoạn đọc ra từ Milvus.

**Hợp nhất bằng RRF.** Điểm cosine và điểm BM25 có thang khác nhau nên không cộng trực tiếp được. Reciprocal Rank Fusion (RRF) chỉ dùng thứ hạng: mỗi đoạn nhận tổng nghịch đảo thứ hạng của nó trong từng danh sách kết quả [@cormack2009rrf]:

$$\mathrm{RRF}(d) = \sum_{r \in R} \frac{1}{k + r(d)}$$ {#eq:rrf}

Trong @eq:rrf, $R$ gồm hai danh sách (theo cosine và theo BM25), $r(d)$ là thứ hạng của $d$ trong danh sách $r$, và $k = 60$.

**Ưu tiên Điều được nêu đích danh và ngưỡng bằng chứng.**

- Câu hỏi nêu "Điều N" của một văn bản (mặc định Luật Lâm nghiệp): các đoạn thuộc Điều đó được xếp trước; các đoạn còn lại xếp theo điểm RRF.
- Một đoạn chỉ vào ngữ cảnh khi thuộc Điều được nêu đích danh, hoặc cosine từ 0,45, hoặc độ phủ từ khóa từ 0,5. Độ phủ từ khóa là tỉ lệ tổng IDF của các từ trong câu hỏi có mặt trong đoạn.
- Không đoạn nào đạt thì ngữ cảnh rỗng và hệ thống trả lời không tìm thấy điều khoản liên quan.

@tbl:c2-vector-cfg tóm tắt cấu hình.

| Thành phần | Giá trị |
|---|---|
| Mô hình embedding | paraphrase-multilingual-MiniLM-L12-v2 |
| Số chiều vector; độ dài đầu vào tối đa | 384; 128 token |
| Cửa sổ nhúng của đoạn dài | Lặp lại tiêu đề; hai cửa sổ liền nhau gối 32 token |
| Chỉ mục, độ đo | HNSW, COSINE |
| M, efConstruction (dựng chỉ mục); ef (tìm kiếm) | 8, 64; 64 |
| Số cửa sổ lấy từ Milvus; số đoạn lấy từ BM25 | 40; 40 |
| Tham số BM25 $k_1$, $b$; hằng số RRF $k$ | 1,5; 0,75; 60 |
| Ngưỡng bằng chứng | Điều được nêu đích danh, hoặc cosine $\ge$ 0,45, hoặc độ phủ từ khóa $\ge$ 0,5 |

: Cấu hình vector nhúng và truy hồi lai trong hệ thống {#tbl:c2-vector-cfg}

BM25 được thêm vì tìm kiếm vector bỏ sót thuật ngữ và số hiệu; RRF được chọn vì chỉ cần thứ hạng, không cần chuẩn hóa hai thang điểm, với $k = 60$ theo bài báo đề xuất RRF [@cormack2009rrf]. Mô hình embedding được chọn vì hỗ trợ tiếng Việt và đủ nhỏ để chạy trên CPU [@hf_minilm; @reimers2020multilingual].

## 2.3. Cơ sở dữ liệu đồ thị Neo4j {#sec:c2-neo4j}

Mô hình đồ thị thuộc tính (property graph) biểu diễn dữ liệu bằng các nút và các quan hệ có hướng; cả nút và quan hệ đều có thể mang thuộc tính [@neo4j_concepts]. Neo4j là cơ sở dữ liệu theo mô hình này, và Cypher là ngôn ngữ truy vấn khai báo của nó [@neo4j_cypher; @francis2018cypher]. Mô hình này phù hợp với dữ liệu phân cấp và tham chiếu chéo, như văn bản pháp luật gồm luật, chương, Điều, Khoản và các văn bản sửa đổi.

Trong hệ thống, Neo4j 5 lưu đồ thị gồm:

- bốn loại nút: văn bản, chương, Điều, Khoản;
- sáu loại quan hệ: thuộc văn bản, thuộc chương, thuộc Điều, sửa đổi bởi, sửa đổi văn bản, trích từ;
- ghi chú lịch sử sửa đổi gắn với Điều.

Mỗi câu hỏi chạy một truy vấn Cypher lấy ghi chú sửa đổi của các Điều đã truy hồi; ghi chú được đặt ngay sau nội dung Điều trong ngữ cảnh, để mô hình so sánh quy định trước và sau sửa đổi. Nhóm chọn Neo4j vì dữ liệu pháp luật vốn có cấu trúc đồ thị.

## 2.4. Mô hình ngôn ngữ lớn Qwen và giao diện API tương thích OpenAI {#sec:c2-llm}

**Mô hình Qwen.** Mô hình cho bước sinh là Qwen3.5-4B, khoảng 4 tỷ tham số, cấp phép Apache-2.0, ngữ cảnh gốc 262.144 token [@qwen35_card]; hệ thống chỉ dùng đầu vào văn bản. Mô hình có chế độ suy nghĩ (thinking mode), sinh chuỗi suy luận trước khi trả lời và tắt được bằng tham số [@qwen35_card]. Mô hình được phục vụ bằng vLLM trên GPU của máy chủ.

**Giao diện API tương thích OpenAI.** Dịch vụ AI gọi mô hình qua giao diện chat completions, gửi danh sách tin nhắn, tên mô hình, nhiệt độ và giới hạn token sinh [@openai_chat]; câu trả lời và số token đã dùng được đọc từ phản hồi. Giao diện chung này cho phép đổi phần mềm suy luận mà không đổi mã gọi. Mô hình lỗi hoặc quá thời hạn thì backend nhận mã 502, không có đường trả lời dự phòng.

@tbl:c2-llm-cfg tóm tắt các tham số sinh. Nhiệt độ 0,2 được chọn thấp để câu trả lời bám ngữ cảnh.

| Tham số | Giá trị |
|---|---|
| Mô hình | Qwen3.5-4B |
| Thời gian chờ mỗi lời gọi | 120 giây |
| Nhiệt độ | 0,2 |
| Số token sinh tối đa: bước tổng hợp; các bước phụ | 2.048; 512 |
| Chế độ suy nghĩ | Tắt; bật ở bước tổng hợp khi câu hỏi khớp 1 trong 19 mẫu |

: Tham số gọi mô hình ngôn ngữ trong dịch vụ AI {#tbl:c2-llm-cfg}

Giai đoạn đầu nhóm dùng API Gemini nhưng thấy mô hình dễ sinh nội dung không có trong dữ liệu nạp, nên chuyển sang Qwen3.5-4B phục vụ bằng vLLM trên máy chủ của nhóm: mô hình 4 tỷ tham số vừa với GPU 24 GB của máy chủ và không phụ thuộc dịch vụ bên ngoài.

## 2.5. Điều phối đa tác tử với LangGraph {#sec:c2-langgraph}

LangGraph mô tả quy trình nhiều bước dưới dạng đồ thị có trạng thái: trạng thái dùng chung (state), các nút (node) là hàm thực hiện một bước, và các cạnh (edge), trong đó cạnh có điều kiện chọn nút kế tiếp theo trạng thái hiện tại; đồ thị phải được biên dịch trước khi chạy [@langgraph_graph_api].

Trong hệ thống, điều phối đa tác tử là một đồ thị LangGraph trong dịch vụ AI, có bảy nút: tác tử định tuyến, tác tử viết lại câu hỏi, bước truy hồi lai, bước phân tích ngữ cảnh, tác tử tổng hợp, tác tử kiểm duyệt và tác tử trò chuyện. Hai cạnh có điều kiện chọn giữa nhánh pháp lý và nhánh trò chuyện, và cho phép quay lại tác tử tổng hợp sau bước kiểm duyệt. Lịch sử hội thoại do backend gửi kèm từng yêu cầu. Chi tiết ở [mục 3.4.3](#sec:c3-do-thi-tac-tu).

Nhóm chọn LangGraph vì:

- mỗi bước là một nút riêng, dễ thay thế và kiểm thử;
- cạnh có điều kiện cho phép rẽ nhánh theo ý định câu hỏi và quay lại bước tổng hợp khi bản nháp bị từ chối;
- thư viện tích hợp với LangChain.

## 2.6. Nền tảng phát triển ứng dụng web {#sec:c2-web}

Hệ thống gồm ba thành phần ứng dụng cùng MySQL và Redis:

- **NestJS (backend):** tổ chức ứng dụng thành module gồm controller và provider [@nestjs_modules], có sẵn guard để phân quyền [@nestjs_guards] và pipe để kiểm tra dữ liệu vào [@nestjs_pipes; @nestjs_validation]. Hệ thống có tám module nghiệp vụ.
- **React và Vite (ứng dụng web):** React xây giao diện từ các component [@react_learn]; Vite đóng gói mã cho bản phát hành [@vite_why]. Bản phát hành được phục vụ bằng Nginx.
- **FastAPI (dịch vụ AI):** khung làm việc Python, kiểm tra dữ liệu theo kiểu khai báo [@fastapi_home]. Phần RAG viết bằng Python nên được tách thành dịch vụ riêng.
- **MySQL:** hệ quản trị cơ sở dữ liệu quan hệ [@mysql_intro], có transaction phù hợp với việc trừ token và kích hoạt gói.
- **Redis:** kho dữ liệu trong bộ nhớ, truy cập theo khóa [@redis_store; @redis_expire]; backend dùng để kiểm tra trạng thái kết nối.

## 2.7. Xác thực và bảo mật {#sec:c2-bao-mat}

Mục này nêu các chuẩn mà hệ thống áp dụng cho xác thực người dùng (JWT theo RFC 7519 và RFC 7518, OAuth 2.0 theo RFC 6749), lưu mật khẩu (PBKDF2-HMAC-SHA512 theo RFC 8018), băm (SHA-256 theo FIPS 180-4) và ký dữ liệu gửi cổng thanh toán (HMAC-SHA256 theo RFC 2104).

**JWT.** JSON Web Token (JWT) là cách biểu diễn gọn, an toàn trong URL, cho một tập khẳng định truyền giữa hai bên [@rfc7519]. Thuật toán HS256 ký token bằng HMAC với SHA-256 và một khóa bí mật dùng chung dài ít nhất 256 bit [@rfc7518]. Khi đăng nhập thành công, backend phát hành token HS256 chứa mã người dùng, vai trò và mã phiên đăng nhập ngẫu nhiên, hạn mặc định 1 ngày, đặt trong cookie HttpOnly. Khi đăng xuất, mã phiên đăng nhập được ghi vào danh sách thu hồi trong MySQL và mọi guard từ chối token đã thu hồi. Cookie HttpOnly giúp mã JavaScript trên trình duyệt không đọc được token.

**OAuth 2.0.** OAuth 2.0 là khung ủy quyền cho phép ứng dụng bên thứ ba truy cập hạn chế vào một dịch vụ HTTP [@rfc6749]. Trong luồng mã ủy quyền, người dùng được chuyển tới máy chủ ủy quyền rồi quay về ứng dụng kèm một mã dùng một lần để đổi lấy access token [@rfc6749]. Hệ thống dùng luồng này để đăng nhập bằng Google và GitHub.

**PBKDF2.** PBKDF2 là hàm dẫn xuất khóa từ mật khẩu, nhận mật khẩu, salt, số vòng lặp, độ dài khóa đầu ra và một hàm giả ngẫu nhiên, ví dụ HMAC với một hàm băm thuộc họ SHA-2 [@rfc8018]. Hệ thống băm mật khẩu bằng PBKDF2-HMAC-SHA512 với salt ngẫu nhiên 16 byte, 210.000 vòng lặp và khóa đầu ra 64 byte. Chuỗi lưu ghi cả số vòng lặp, salt và bản băm, nên mật khẩu cũ vẫn kiểm tra được khi đổi số vòng lặp.

**SHA-256.** SHA-256 là hàm băm họ SHA-2 do FIPS 180-4 quy định, tạo bản tóm tắt 256 bit [@fips180]. Hệ thống dùng SHA-256 để so sánh khóa bí mật trong thông báo của SePay ([mục 3.9.3](#sec:c3-hd-webhook)) và tính mã băm của kho dữ liệu pháp luật ([mục 3.11](#sec:c3-kho)).

**HMAC.** HMAC (keyed-hash message authentication code) tạo mã xác thực thông điệp từ một hàm băm và một khóa bí mật chung, $\mathrm{HMAC}(K, m) = H\big((K \oplus \mathrm{opad}) \,\Vert\, H((K \oplus \mathrm{ipad}) \,\Vert\, m)\big)$, với $H$ là hàm băm, $K$ là khóa và $m$ là thông điệp [@rfc2104]. HMAC-SHA256 là thuật toán ký của JWT HS256 và của các trường biểu mẫu thanh toán SePay ([mục 2.8](#sec:c2-sepay)).

## 2.8. Cổng thanh toán SePay và cơ chế webhook {#sec:c2-sepay}

SePay cung cấp cổng thanh toán hỗ trợ chuyển khoản VietQR, VietQRPay của NAPAS và thẻ quốc tế, cùng webhook thông báo giao dịch ngân hàng theo thời gian thực [@sepay_home]. Với thanh toán một lần, website người bán lưu đơn, ký dữ liệu biểu mẫu bằng HMAC-SHA256 và gửi tới SePay; SePay chuyển khách đến trang thanh toán, xử lý giao dịch với ngân hàng, gửi thông báo IPN (Instant Payment Notification) tới máy chủ người bán rồi chuyển khách về website người bán [@sepay_flow].

Webhook là lời gọi HTTP do SePay chủ động gửi tới địa chỉ người bán đăng ký khi có sự kiện. SePay cho chọn kiểu xác thực webhook và khuyến nghị HMAC-SHA256 [@sepay_auth]; danh sách kiểm tra bảo mật của SePay còn nêu dùng HTTPS, loại trùng giao dịch, và kiểm tra số tiền cùng tài khoản nhận [@sepay_security].

Trong hệ thống:

- backend dùng SDK của SePay tạo biểu mẫu thanh toán đã ký cho đơn nâng cấp gói, thanh toán bằng VietQR;
- kết quả thanh toán đến qua webhook, xác thực bằng khóa bí mật dùng chung;
- đơn chỉ được kích hoạt một lần, sau khi đối chiếu số tiền ([mục 3.9](#sec:c3-goi)).

Nhóm chọn SePay vì có chế độ thử nghiệm (sandbox) và cho phép cá nhân chưa có giấy phép kinh doanh tạo trang thanh toán.

## 2.9. Đóng gói và triển khai bằng Docker Compose {#sec:c2-docker}

Docker Compose mô tả ứng dụng nhiều container trong một tệp YAML gồm các dịch vụ, mạng và ổ lưu trữ; một lệnh tạo và khởi động toàn bộ [@docker_compose]. Hệ thống dùng Docker Compose để chạy chín dịch vụ trên một máy chủ; mô hình ngôn ngữ chạy trong container vLLM riêng trên cùng mạng nội bộ; các dịch vụ gọi nhau theo tên. Mỗi thành phần được đóng gói thành image chạy độc lập, nên việc triển khai đồng bộ.

