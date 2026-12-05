# CHƯƠNG 2. CƠ SỞ LÝ THUYẾT VÀ CÔNG NGHỆ {#sec:c2}

Chương này trình bày các khái niệm và công nghệ mà hệ thống thực sự sử dụng. Với mỗi nội dung, chương nêu khái niệm, vai trò trong hệ thống, các phương án thay thế đã được ghi nhận và lý do lựa chọn.

## 2.1. Sinh câu trả lời tăng cường truy hồi (RAG) {#sec:c2-rag}

Mô hình ngôn ngữ lớn (large language model, LLM) lưu tri thức trong tham số của mô hình. Cách lưu này khó cập nhật và khó chỉ ra nguồn của một khẳng định, nên hiệu quả giảm ở các tác vụ đòi hỏi nhiều tri thức [@lewis2020rag]. Lewis và cộng sự đề xuất sinh câu trả lời tăng cường truy hồi (retrieval-augmented generation, RAG): trước khi sinh, hệ thống truy hồi từ một kho văn bản bên ngoài các đoạn liên quan đến câu hỏi, rồi đưa cả câu hỏi và các đoạn đó cho bộ sinh [@lewis2020rag]. Trong bài báo gốc, bộ truy hồi là bộ truy hồi vector dày (dense) trên chỉ mục Wikipedia và bộ sinh là một mô hình seq2seq tiền huấn luyện. Hệ thống của đồ án giữ nguyên nguyên lý hai bước này nhưng dùng các thành phần khác và không huấn luyện thêm mô hình nào.

@fig:c2-rag mô tả luồng RAG tổng quát. Câu hỏi được mã hóa để tìm các đoạn gần nhất trong kho văn bản đã lập chỉ mục (bước 1 đến 3). Các đoạn tìm được làm ngữ cảnh, cùng câu hỏi đưa vào bộ sinh (bước 4), và bộ sinh trả về câu trả lời (bước 5). Chất lượng câu trả lời vì vậy phụ thuộc vào hai khâu liên tiếp: bộ truy hồi có tìm đúng đoạn hay không, và bộ sinh có bám vào các đoạn đó hay không.

![Luồng sinh câu trả lời tăng cường truy hồi (RAG) tổng quát. Phỏng theo [@lewis2020rag]](hinh/out/c2_rag.svg){#fig:c2-rag width=11.6cm}

Trong hệ thống, văn bản pháp luật lâm nghiệp được chia thành các đoạn văn bản (chunk), thường là một Khoản hoặc một Điều, và lưu trong cơ sở dữ liệu vector. Bộ truy hồi là bước truy hồi lai, kết hợp tìm kiếm vector với tìm kiếm từ khóa BM25 và ưu tiên Điều được nêu đích danh, rồi bổ sung ghi chú lịch sử sửa đổi từ cơ sở dữ liệu đồ thị ([mục 2.2](#sec:c2-vector) và [mục 2.3](#sec:c2-neo4j)). Bộ sinh là mô hình ngôn ngữ Qwen ([mục 2.4](#sec:c2-llm)), được yêu cầu trích dẫn Điều, Khoản và tên văn bản, và chỉ dùng ngữ cảnh đã truy hồi. Luồng cụ thể giữa các bước được trình bày ở Chương 3.

Các phương án khác cho cùng bài toán là dùng trực tiếp LLM mà không truy hồi, hoặc tinh chỉnh LLM trên văn bản pháp luật. Hệ thống không có thành phần huấn luyện hay tinh chỉnh mô hình, nên cả hai phương án đều không được hiện thực. [MISSING: lý do nhóm chọn RAG thay vì dùng LLM trực tiếp hoặc tinh chỉnh, xem câu hỏi cuối]

## 2.2. Vector nhúng, tìm kiếm lân cận gần đúng và truy hồi lai {#sec:c2-vector}

**Vector nhúng câu.** Vector nhúng (embedding) biểu diễn một đoạn văn bản bằng một vector số thực sao cho các văn bản có nghĩa gần nhau nằm gần nhau. Sentence-BERT mã hóa mỗi câu độc lập thành một vector bằng mạng BERT cấu trúc siamese, và các vector so sánh được bằng độ tương đồng cosine [@reimers2019sbert]. Để dùng được với tiếng Việt, mô hình cần hỗ trợ nhiều ngôn ngữ. Reimers và Gurevych mở rộng một mô hình đơn ngữ sang nhiều ngôn ngữ bằng chưng cất tri thức: mô hình học sinh được huấn luyện trên dữ liệu song ngữ để tái tạo vector của mô hình giáo viên [@reimers2020multilingual]. Mô hình `paraphrase-multilingual-MiniLM-L12-v2` là phiên bản đa ngôn ngữ của `paraphrase-MiniLM-L12-v2`, huấn luyện trên dữ liệu song song của hơn 50 ngôn ngữ, trong đó có tiếng Việt [@sbert_pretrained]. Mô hình ánh xạ câu và đoạn văn vào không gian 384 chiều và đọc tối đa 128 token đầu vào [@hf_minilm]. Dịch vụ AI nạp mô hình này, chạy trên CPU và chuẩn hóa mọi vector đầu ra về độ dài 1.

**Độ tương đồng cosine.** Độ tương đồng cosine giữa hai vector $\mathbf{a}$ và $\mathbf{b}$ là cosin của góc giữa chúng:

$$\cos(\mathbf{a},\mathbf{b}) = \frac{\mathbf{a}\cdot\mathbf{b}}{\lVert\mathbf{a}\rVert\,\lVert\mathbf{b}\rVert}$$

Giá trị nằm trong khoảng từ $-1$ đến $1$ và càng lớn thì hai vector càng giống nhau [@milvus_metric]. Khi cả hai vector đã chuẩn hóa, cosine trùng với tích vô hướng.

**Tìm kiếm lân cận gần đúng và HNSW.** Tìm chính xác k vector gần nhất đòi hỏi so sánh với mọi vector trong kho, nên các hệ thống thường dùng tìm kiếm lân cận gần đúng (approximate nearest neighbor, ANN). Hierarchical Navigable Small World (HNSW) xây đồ thị nhiều tầng: tầng dưới cùng chứa mọi phần tử, các tầng trên chứa tập con chọn ngẫu nhiên, và truy vấn đi từ tầng trên xuống để thu hẹp dần vùng tìm kiếm, nhờ đó độ phức tạp tìm kiếm tăng theo hàm logarit của kích thước kho [@malkov2020hnsw]. Trong Milvus, chỉ mục HNSW có ba tham số: `M` là số kết nối tối đa của mỗi nút, `efConstruction` là số ứng viên xét khi dựng chỉ mục, `ef` là số ứng viên xét khi tìm kiếm; giá trị lớn hơn làm tăng độ chính xác nhưng tăng thời gian và bộ nhớ [@milvus_hnsw].

**Milvus.** Milvus là hệ quản trị dữ liệu vector chuyên dụng [@wang2021milvus]. Hệ thống dùng Milvus 2.4.1 ở chế độ standalone, với một collection mà mỗi dòng là một cửa sổ nhúng của một đoạn văn bản, kèm các trường của đoạn đó (nội dung, chương, Điều, Khoản, mã và tên văn bản). Vì mô hình embedding chỉ đọc 128 token đầu vào và bỏ qua phần còn lại, đoạn dài hơn giới hạn này được chia thành nhiều cửa sổ: mỗi cửa sổ lặp lại tiêu đề gồm tên văn bản, Điều và Khoản, hai cửa sổ liền nhau gối lên nhau 32 token, và mọi cửa sổ mang mã của đoạn gốc. Khi tìm kiếm, các cửa sổ cùng một đoạn được gộp lại, lấy độ tương đồng cosine cao nhất làm điểm của đoạn. Giá trị `M` và `efConstruction` của hệ thống thấp hơn giá trị mặc định của Milvus, lần lượt là 30 và 360 [@milvus_hnsw].

**BM25.** Tìm kiếm vector có thể bỏ sót đoạn chứa đúng thuật ngữ hoặc số hiệu mà câu hỏi nêu. Vì vậy hệ thống chấm thêm điểm từ khóa bằng BM25, hàm xếp hạng thuộc khung mô hình liên quan xác suất [@robertson2009bm25]:

$$\mathrm{BM25}(q,d) = \sum_{t \in q} \mathrm{IDF}(t)\cdot\frac{f(t,d)\,(k_1+1)}{f(t,d) + k_1\left(1 - b + b\,\frac{\lvert d\rvert}{\overline{\lvert d\rvert}}\right)}, \qquad \mathrm{IDF}(t) = \ln\left(1 + \frac{N - n_t + 0{,}5}{n_t + 0{,}5}\right)$$

Trong đó $f(t,d)$ là số lần từ $t$ xuất hiện trong đoạn $d$, $\lvert d\rvert$ là độ dài đoạn tính bằng số từ, $\overline{\lvert d\rvert}$ là độ dài trung bình của các đoạn, $N$ là số đoạn trong kho và $n_t$ là số đoạn chứa $t$. Dạng IDF này luôn dương. Hệ thống dùng $k_1 = 1{,}5$ và $b = 0{,}75$. Từ ở đây gồm từng âm tiết viết thường và từng cặp âm tiết liền nhau, để BM25 phân biệt được cụm từ như "giao rừng". Với câu hỏi, các từ để hỏi như "gì", "nào", "bao nhiêu" và các cặp âm tiết chứa chúng bị bỏ. Chỉ mục BM25 được dựng trong bộ nhớ của dịch vụ AI từ chính các đoạn đọc ra từ collection Milvus, nên hai cách tìm kiếm luôn dùng cùng một kho.

**Hợp nhất bằng RRF.** Điểm cosine và điểm BM25 có thang khác nhau nên không cộng trực tiếp được. Reciprocal Rank Fusion (RRF) chỉ dùng thứ hạng: mỗi đoạn nhận tổng nghịch đảo thứ hạng của nó trong từng danh sách kết quả [@cormack2009rrf]:

$$\mathrm{RRF}(d) = \sum_{r \in R} \frac{1}{k + r(d)}$$

Trong đó $R$ là tập các danh sách xếp hạng, ở đây gồm danh sách theo cosine và danh sách theo BM25; $r(d)$ là thứ hạng của đoạn $d$ trong danh sách $r$, và đoạn không có trong một danh sách thì không nhận điểm từ danh sách đó; $k$ là hằng số, hệ thống dùng $k = 60$.

**Ưu tiên Điều được nêu đích danh và ngưỡng bằng chứng.** Khi câu hỏi nêu "Điều N", có thể kèm "khoản K", các đoạn thuộc Điều đó được xếp trước mọi đoạn khác, và đoạn khớp cả Khoản xếp trước đoạn chỉ khớp Điều. Điều được nêu chỉ được tính khi văn bản cũng khớp: văn bản được nhắc trong câu hỏi qua số hiệu, loại và số, hoặc tên luật; nếu câu hỏi không nhắc văn bản nào thì văn bản mặc định là Luật Lâm nghiệp. Các đoạn còn lại xếp theo điểm RRF. Sau khi xếp hạng, một đoạn chỉ được đưa vào ngữ cảnh khi có ít nhất một bằng chứng: thuộc Điều được nêu đích danh; hoặc có cosine với câu hỏi từ 0,45 trở lên; hoặc có độ phủ từ khóa từ 0,5 trở lên. Độ phủ từ khóa là tỉ lệ giữa tổng IDF của các từ trong câu hỏi có mặt trong đoạn và tổng IDF của mọi từ trong câu hỏi. Hệ thống lấy tối đa 5 đoạn đạt ngưỡng cho gói `free` và 8 đoạn cho gói trả phí. Nếu không đoạn nào đạt, ngữ cảnh rỗng và hệ thống trả lời rằng không tìm thấy điều khoản liên quan. Hệ thống không dùng mô hình xếp hạng lại. Cấu hình được tóm tắt trong @tbl:c2-vector-cfg; các tham số truy hồi là giá trị mặc định trong mã và đổi được bằng biến môi trường.

| Thành phần | Giá trị |
|---|---|
| Mô hình embedding | `paraphrase-multilingual-MiniLM-L12-v2` |
| Số chiều vector; độ dài đầu vào tối đa | 384; 128 token |
| Cửa sổ nhúng của đoạn dài | Lặp lại tiêu đề; hai cửa sổ liền nhau gối 32 token |
| Chỉ mục, độ đo | HNSW, COSINE |
| `M`, `efConstruction` (dựng chỉ mục) | 8, 64 |
| `ef` (tìm kiếm) | 64 |
| Số cửa sổ lấy từ Milvus; số đoạn lấy từ BM25 | 40; 40 |
| Tham số BM25 $k_1$, $b$ | 1,5; 0,75 |
| Hằng số RRF $k$ | 60 |
| Ngưỡng bằng chứng | Điều được nêu đích danh, hoặc cosine $\ge$ 0,45, hoặc độ phủ từ khóa $\ge$ 0,5 |
| Số đoạn đưa vào ngữ cảnh | 5 (gói `free`); 8 (gói trả phí) |

: Cấu hình vector nhúng và truy hồi lai trong hệ thống {#tbl:c2-vector-cfg}

Các phương án nhóm đã có hoặc ghi nhận gồm: mô hình embedding khác; chỉ truy hồi vector; cách tính điểm cũ của hệ thống, cộng thêm điểm cố định vào cosine khi khớp số Điều và khi khớp từ khóa trong một danh sách cố định; và truy hồi từ khóa trên MySQL. [MISSING: lý do nhóm chọn mô hình embedding này, chọn BM25 hợp nhất bằng RRF, và cơ sở của các ngưỡng 0,45, 0,5, hằng số k = 60 và số đoạn 5, 8; ngưỡng nào chọn sau khi đo thì ghi rõ là chọn sau khi đo, xem câu hỏi cuối]

## 2.3. Cơ sở dữ liệu đồ thị Neo4j {#sec:c2-neo4j}

Mô hình đồ thị thuộc tính (property graph) biểu diễn dữ liệu bằng các nút và các quan hệ. Nút đại diện cho một thực thể và có thể mang nhãn; quan hệ nối một nút nguồn với một nút đích, có hướng và đúng một kiểu; cả nút và quan hệ đều có thể mang các thuộc tính dạng khóa và giá trị [@neo4j_concepts]. Neo4j là cơ sở dữ liệu theo mô hình này, và Cypher là ngôn ngữ truy vấn khai báo của nó [@neo4j_cypher; @francis2018cypher]. Mô hình này phù hợp với dữ liệu phân cấp và tham chiếu chéo, như văn bản pháp luật gồm luật, chương, Điều, Khoản và các văn bản sửa đổi.

Hệ thống dùng Neo4j bản 5 (community) chạy trong Docker. Lược đồ đồ thị gồm bốn nhãn nút (`VanBan`, `Chuong`, `Dieu`, `Khoan`) và sáu kiểu quan hệ (`THUOC_VAN_BAN`, `THUOC_CHUONG`, `THUOC_DIEU`, `SUA_DOI_BOI`, `SUA_DOI_VAN_BAN`, `TRICH_TU`). Định danh của nút `Dieu` gồm mã văn bản và số Điều, nên Điều 5 của Luật Lâm nghiệp và Điều 5 của một nghị định là hai nút khác nhau. Thuộc tính cần cho truy hồi là `historical_note`, tức ghi chú lịch sử sửa đổi của Điều, gộp từ ghi chú sửa đổi của các Khoản và chú thích của văn bản hợp nhất.

Khi truy hồi, hệ thống thực hiện đúng một truy vấn Cypher cho mỗi câu hỏi. Truy vấn nhận danh sách định danh Điều của các đoạn đã được chọn làm ngữ cảnh, rồi trả về `historical_note` của những Điều trong danh sách đã được đánh dấu là có sửa đổi. Hệ thống không duyệt các quan hệ giữa các nút khi trả lời. Ghi chú tìm được được đính kèm vào ngữ cảnh gửi cho mô hình ngôn ngữ, ngay sau nội dung của Điều tương ứng, để tác tử tổng hợp so sánh được quy định trước và sau sửa đổi. Neo4j là thành phần bắt buộc của bước truy hồi: nếu không truy vấn được, yêu cầu thất bại với mã HTTP 503 và hệ thống không bỏ qua ghi chú lịch sử.

Một phương án thay thế là đặt ghi chú sửa đổi vào các trường của đoạn văn bản trong Milvus. Hệ thống không làm vậy: ghi chú sửa đổi nằm trong kho dữ liệu pháp luật và chỉ được nạp vào Neo4j. [MISSING: lý do nhóm dùng thêm Neo4j thay vì chỉ lưu ghi chú trong Milvus hoặc MySQL, xem câu hỏi cuối]

## 2.4. Mô hình ngôn ngữ lớn Qwen và giao diện API tương thích OpenAI {#sec:c2-llm}

**Mô hình Qwen.** Mô hình được cấu hình cho bước sinh là `Qwen/Qwen3.5-4B`. Theo trang mô tả mô hình, đây là mô hình ngôn ngữ nhân quả có bộ mã hóa hình ảnh, khoảng 4 tỷ tham số, cấp phép Apache-2.0, hỗ trợ ngữ cảnh gốc 262.144 token [@qwen35_card]. Hệ thống chỉ dùng đầu vào văn bản. Mô hình có chế độ suy nghĩ (thinking mode): theo mặc định mô hình sinh chuỗi suy luận trong cặp thẻ `<think>` trước khi trả lời, và chế độ này tắt được bằng tham số `enable_thinking` truyền qua `chat_template_kwargs` [@qwen35_card]. Tên mô hình trên là giá trị mặc định trong cấu hình của dịch vụ AI và có thể bị biến môi trường ghi đè khi triển khai. [MISSING: xác nhận phiên bản mô hình đang chạy trên máy chủ của nhóm, giá trị TUNNEL_MODEL_NAME trong môi trường triển khai]

**Giao diện API tương thích OpenAI.** Mô hình chạy trên máy chủ riêng của nhóm và được dịch vụ AI gọi qua giao diện chat completions của OpenAI: một yêu cầu `POST` tới điểm cuối chat completions (đường dẫn `/v1/chat/completions` trong cấu hình của hệ thống), mang danh sách `messages`, tên `model`, `temperature` và giới hạn số token sinh [@openai_chat]. Dùng chung giao diện này cho phép đổi máy chủ suy luận mà không đổi mã gọi. Ngoài các trường chuẩn, dịch vụ AI gửi thêm `chat_template_kwargs.enable_thinking` để bật hoặc tắt chế độ suy nghĩ cho từng lời gọi. Dịch vụ lấy câu trả lời từ `choices[0].message.content`, loại phần suy luận trong thẻ `<think>` và đọc số token từ trường `usage` nếu có. Khi máy chủ lỗi hoặc quá thời hạn, dịch vụ AI báo lỗi, hệ thống không có đường trả lời dự phòng, và máy chủ backend nhận mã HTTP 502.

Các tham số sinh được tóm tắt trong @tbl:c2-llm-cfg. Mọi lời gọi dùng `temperature` 0,2, trong khi trang mô tả mô hình khuyến nghị 0,7 cho chế độ không suy nghĩ và 1,0 cho chế độ suy nghĩ với tác vụ thông thường [@qwen35_card]. Chế độ suy nghĩ tắt ở mọi bước, trừ bước tổng hợp khi câu hỏi khớp ít nhất một trong 19 mẫu biểu thức chính quy, nhắm tới câu hỏi về mức xử phạt, khối lượng gỗ theo mét khối và tranh chấp.

| Tham số | Giá trị |
|---|---|
| Mô hình cấu hình mặc định | `Qwen/Qwen3.5-4B` |
| Điểm cuối | `POST /v1/chat/completions` |
| Thời gian chờ mỗi lời gọi | 120 giây |
| `temperature` | 0,2 |
| `max_tokens` của bước tổng hợp | 2.048 |
| `max_tokens` của các bước phụ (định tuyến, viết lại, kiểm duyệt, trò chuyện) | 512 |
| Chế độ suy nghĩ | Tắt; bật ở bước tổng hợp khi câu hỏi khớp 1 trong 19 mẫu |

: Tham số gọi mô hình ngôn ngữ trong dịch vụ AI {#tbl:c2-llm-cfg}

Các phương án đã được ghi nhận là: dùng API Gemini, mà hệ thống đã dùng ở giai đoạn đầu và hiện không còn dùng; chạy mô hình dạng GGUF ngay trong tiến trình của dịch vụ AI bằng llama.cpp, phần mã này vẫn còn nhưng bị vô hiệu vì thư viện không được cài; và chạy Qwen trên máy chủ riêng như hiện nay. [MISSING: lý do nhóm chọn Qwen 4B thay cho Gemini hoặc mô hình khác, và lý do chọn nhiệt độ 0,2 cùng giới hạn token, xem câu hỏi cuối]

## 2.5. Điều phối đa tác tử với LangGraph {#sec:c2-langgraph}

LangGraph là thư viện Python mô tả quy trình xử lý nhiều bước dưới dạng đồ thị có trạng thái. Theo tài liệu của thư viện, đồ thị gồm các thành phần sau [@langgraph_graph_api]:

- trạng thái (state), là dữ liệu dùng chung mà các bước cùng đọc và cập nhật;
- nút (node), là một hàm thực hiện một bước và trả về phần cập nhật cho trạng thái;
- cạnh (edge), cho biết bước nào chạy tiếp theo; cạnh cố định luôn dẫn tới cùng một nút, còn cạnh có điều kiện (conditional edge) gọi một hàm định tuyến trên trạng thái hiện tại để chọn nút kế tiếp hoặc kết thúc;
- `START` và `END`, hai nút ảo đánh dấu lối vào và lối ra của đồ thị.

Đồ thị phải được biên dịch (compile) trước khi chạy; bước này kiểm tra cấu trúc và là nơi gắn bộ lưu trạng thái (checkpointer) nếu cần [@langgraph_graph_api].

Trong hệ thống, điều phối đa tác tử là một đồ thị LangGraph chạy trong dịch vụ AI. Trạng thái là một kiểu từ điển có kiểu (`TypedDict`) chứa câu hỏi, lịch sử hội thoại, ý định, câu hỏi đã viết lại, ngữ cảnh truy hồi, bản nháp, góp ý kiểm duyệt và số vòng lặp. Đồ thị có bảy nút: tác tử định tuyến, tác tử viết lại câu hỏi, bước truy hồi lai, bước phân tích ngữ cảnh, tác tử tổng hợp, tác tử kiểm duyệt và tác tử trò chuyện; chỉ các tác tử gọi mô hình ngôn ngữ, còn bước truy hồi lai và bước phân tích ngữ cảnh thì không. Đồ thị có hai cạnh có điều kiện: một cạnh chọn giữa nhánh câu hỏi pháp lý và nhánh trò chuyện, một cạnh cho phép quay lại tác tử tổng hợp sau bước kiểm duyệt. Đồ thị được biên dịch không kèm bộ lưu trạng thái; lịch sử hội thoại do máy chủ backend gửi kèm từng yêu cầu. Thứ tự các nút, điều kiện của hai cạnh và khác biệt giữa gói `free` và gói trả phí được trình bày ở Chương 3.

[MISSING: các phương án nhóm đã cân nhắc, lý do nhóm chọn kiến trúc đa tác tử và chọn LangGraph, xem câu hỏi cuối]

## 2.6. Nền tảng phát triển ứng dụng web {#sec:c2-web}

Hệ thống gồm ba thành phần ứng dụng viết bằng ba khung làm việc khác nhau, cùng cơ sở dữ liệu quan hệ MySQL và kho khóa-giá trị Redis, tóm tắt trong @tbl:c2-web.

| Thành phần | Công nghệ | Phiên bản | Vai trò |
|---|---|---|---|
| Máy chủ backend | NestJS, TypeScript, Node.js | NestJS 11, Node.js 20 | API nghiệp vụ, xác thực, gói dịch vụ, thanh toán, gọi dịch vụ AI |
| Ứng dụng web | React, Vite | React 18, Vite 5 | Giao diện cho khách, người dùng, quản trị viên |
| Dịch vụ AI | FastAPI, Python | FastAPI 0.115, Python 3.11 | Embedding, truy hồi lai, điều phối đa tác tử |
| Cơ sở dữ liệu chính | MySQL | 8.0 | Tài khoản, hội thoại, gói dịch vụ, đơn thanh toán |
| Kho khóa-giá trị | Redis | 7 | Kiểm tra trạng thái kết nối |

: Nền tảng phát triển ứng dụng của hệ thống {#tbl:c2-web}

**NestJS.** NestJS tổ chức ứng dụng thành các module; mỗi module khai báo các controller tiếp nhận yêu cầu và các provider chứa logic mà controller cùng các provider khác phụ thuộc vào [@nestjs_modules]. Guard là lớp cài đặt giao diện `CanActivate`, quyết định một yêu cầu có được chuyển tới hàm xử lý hay không, chạy sau middleware và trước pipe [@nestjs_guards]. Pipe biến đổi hoặc kiểm tra tham số của hàm xử lý và chặn yêu cầu bằng ngoại lệ khi dữ liệu không hợp lệ [@nestjs_pipes]. Máy chủ backend có chín module nghiệp vụ (auth, user, user-info, news, documents, chatbot, api-key, subscription, payment) và một controller gốc. Sáu guard được áp dụng cho các controller: `JwtAuthGuard`, `UserAuthGuard`, `OptionalUserAuthGuard`, `AdminAuthGuard`, `ChatbotAuthGuard` và `OptionalChatbotAuthGuard`. Chỉ hai guard của chatbot chấp nhận khóa API; các guard còn lại chỉ nhận JWT. `AdminAuthGuard` chỉ cho qua người dùng có mã bằng `ADMIN_USER_ID` và vai trò quản trị, nên hệ thống có một tài khoản quản trị duy nhất. `ValidationPipe` được bật toàn cục với tùy chọn `whitelist`, loại các thuộc tính không khai báo trong DTO [@nestjs_validation]. Tài liệu API do Swagger sinh ra tại `/api-docs`, chỉ bật ngoài môi trường production hoặc khi đặt `SWAGGER_ENABLED=true`.

**React và Vite.** React xây giao diện từ các component, mỗi component có logic và hình thức riêng, và cập nhật giao diện khi trạng thái thay đổi [@react_learn]. Vite phục vụ mã theo mô-đun ES gốc khi phát triển và đóng gói mã cho môi trường chạy thật [@vite_why]. Ứng dụng web dùng react-router để định tuyến phía trình duyệt, thư viện TipTap cho trình soạn thảo nội dung của quản trị viên, và được phục vụ bằng Nginx.

**FastAPI.** FastAPI là khung làm việc Python xây trên Starlette và Pydantic, tự động kiểm tra dữ liệu theo kiểu khai báo và sinh tài liệu OpenAPI [@fastapi_home]. Dịch vụ AI dùng FastAPI cho các endpoint `/health`, `/api/v1/embeddings`, `/api/v1/rag/search`, `/api/v1/rag/ask` và `/api/v1/rag/chat`.

**MySQL.** MySQL là hệ quản trị cơ sở dữ liệu quan hệ dùng SQL [@mysql_intro]. Hệ thống chạy MySQL 8.0, truy cập bằng thư viện `mysql2` qua một lớp bọc của nhóm. Lớp này nhận câu SQL có tham số đặt tên dạng `@ten` rồi chuyển thành truy vấn tham số của `mysql2`, hỗ trợ transaction, từ chối câu lệnh còn cú pháp SQL Server và từ chối tham số kiểu object hoặc mảng.

**Redis.** Redis là kho dữ liệu cấu trúc lưu trong bộ nhớ, truy cập theo khóa [@redis_store]; mỗi khóa có thể được đặt thời gian sống và tự bị xóa khi hết hạn [@redis_expire]. Trong hệ thống, máy chủ backend kết nối Redis và chỉ dùng nó để kiểm tra trạng thái kết nối. Redis không được dùng làm bộ nhớ đệm câu trả lời. Mã xác minh gửi qua email và bộ đếm số lần đăng nhập sai được giữ trong bộ nhớ của tiến trình backend, vì Docker Compose chỉ chạy một bản backend.

Các phương án đã được ghi nhận gồm: dùng SQL Server làm cơ sở dữ liệu chính, như giai đoạn đầu của dự án; và viết phần RAG bằng Node.js trong máy chủ backend thay vì tách thành dịch vụ Python riêng, phương án từng được hiện thực rồi thay bằng dịch vụ FastAPI. [MISSING: lý do nhóm chọn MySQL thay cho SQL Server, tách dịch vụ AI bằng Python thay vì giữ RAG trong Node.js, và chọn NestJS, React, Redis, xem câu hỏi cuối]

## 2.7. Xác thực và bảo mật {#sec:c2-bao-mat}

Mục này nêu các chuẩn mà hệ thống áp dụng cho xác thực người dùng, lưu mật khẩu, lưu khóa API và ký dữ liệu gửi cổng thanh toán. @tbl:c2-bao-mat tóm tắt vị trí sử dụng và tham số của từng cơ chế.

| Cơ chế | Chuẩn | Nơi dùng trong hệ thống | Tham số |
|---|---|---|---|
| JWT, ký HS256 | RFC 7519, RFC 7518 | Phiên đăng nhập | Nội dung `id`, `username`, `role` và mã phiên `jti`; mặc định hết hạn sau 1 ngày |
| OAuth 2.0 | RFC 6749 | Đăng nhập bằng Google, GitHub | Luồng mã ủy quyền |
| PBKDF2-HMAC-SHA512 | RFC 8018 | Băm mật khẩu | 210.000 vòng lặp, salt 16 byte, đầu ra 64 byte |
| SHA-256 | FIPS 180-4 | Lưu khóa API | Khóa `flapikey-` cộng 48 ký tự hex |
| HMAC-SHA256 | RFC 2104 | Chữ ký JWT; chữ ký biểu mẫu thanh toán gửi SePay | Khóa bí mật của hệ thống; khóa bí mật của người bán do SePay cấp |

: Các cơ chế xác thực và bảo mật được hệ thống sử dụng {#tbl:c2-bao-mat}

**JWT.** JSON Web Token (JWT) là cách biểu diễn gọn, an toàn trong URL, cho một tập khẳng định (claim) truyền giữa hai bên [@rfc7519]. Thuật toán HS256 ký token bằng HMAC với SHA-256 và một khóa bí mật dùng chung dài ít nhất 256 bit [@rfc7518]. Khi đăng nhập thành công, máy chủ backend phát hành token HS256 chứa mã người dùng, tên đăng nhập, vai trò và một mã phiên `jti` ngẫu nhiên dạng UUID. Thời hạn của token đặt bằng biến môi trường `JWT_EXPIRES_IN`, mặc định 1 ngày, và phải nằm trong khoảng từ 60 giây đến 30 ngày. Token được trả trong nội dung phản hồi và đặt vào cookie `fl_jwt` có thuộc tính HttpOnly; mọi guard nhận JWT đều xác minh token này. JWT tự mang thông tin xác thực nên vẫn hợp lệ tới khi hết hạn, kể cả sau khi người dùng đăng xuất. Để đăng xuất có hiệu lực ngay, máy chủ backend ghi `jti` của token vào bảng `RevokedSessions` và giữ tới khi token hết hạn; mọi guard từ chối token có `jti` nằm trong bảng này, và khi không đọc được bảng thì yêu cầu thất bại chứ không được cho qua.

**OAuth 2.0.** OAuth 2.0 là khung ủy quyền cho phép một ứng dụng bên thứ ba truy cập hạn chế vào một dịch vụ HTTP [@rfc6749]. Trong luồng mã ủy quyền, ứng dụng chuyển người dùng đến máy chủ ủy quyền; sau khi xác thực người dùng, máy chủ này chuyển hướng về ứng dụng kèm một mã dùng một lần, và ứng dụng đổi mã đó lấy access token [@rfc6749]. Hệ thống dùng luồng này để đăng nhập bằng Google và GitHub; phần gọi hai nhà cung cấp do nhóm tự viết bằng lời gọi HTTP, không dùng thư viện OAuth.

**PBKDF2.** PBKDF2 là hàm dẫn xuất khóa từ mật khẩu, nhận mật khẩu, salt, số vòng lặp, độ dài khóa đầu ra và một hàm giả ngẫu nhiên, ví dụ HMAC với một hàm băm thuộc họ SHA-2 [@rfc8018]. Hệ thống băm mật khẩu bằng PBKDF2-HMAC-SHA512 với salt ngẫu nhiên 16 byte, 210.000 vòng lặp và khóa đầu ra 64 byte. Chuỗi lưu trong cơ sở dữ liệu ghi cả số vòng lặp, salt và bản băm, nên có thể tăng số vòng lặp về sau mà mật khẩu cũ vẫn kiểm tra được. Mật khẩu băm theo định dạng cũ của hệ thống, với 1.000 vòng lặp, vẫn đăng nhập được và được băm lại theo số vòng lặp mới ngay khi người dùng đăng nhập đúng. RFC 8018, theo khuyến nghị NIST SP 800-132, nêu số vòng lặp tối thiểu là 1.000 [@rfc8018]. OWASP Password Storage Cheat Sheet hiện nêu 220.000 vòng lặp cho PBKDF2-HMAC-SHA512 và 600.000 cho PBKDF2-HMAC-SHA256, xếp Argon2id ở vị trí ưu tiên hàng đầu và khuyến nghị PBKDF2 khi cần tuân thủ FIPS-140 [@owasp_password]. Số vòng lặp của hệ thống thấp hơn mức 220.000 này. [MISSING: lý do nhóm chọn PBKDF2 và số vòng lặp 210.000, xem câu hỏi cuối]

**SHA-256 và khóa API.** SHA-256 là hàm băm thuộc họ SHA-2 do FIPS 180-4 quy định, tạo bản tóm tắt 256 bit từ thông điệp có độ dài bất kỳ [@fips180]. Khóa API gồm tiền tố `flapikey-` và 24 byte ngẫu nhiên viết dạng 48 ký tự hex. Cơ sở dữ liệu chỉ lưu bản băm SHA-256 của khóa và 16 ký tự đầu để nhận diện, không lưu khóa ở dạng đọc được; bản băm cho phép đối chiếu khóa khách gửi lên mà không giữ khóa gốc. Một khóa có hiệu lực tối đa 90 ngày và chỉ dùng được cho các endpoint của chatbot; gửi khóa API tới endpoint khác nhận mã lỗi 403.

**HMAC.** HMAC (keyed-hash message authentication code) tạo mã xác thực thông điệp từ một hàm băm và một khóa bí mật chung, theo công thức $\mathrm{HMAC}(K, m) = H\big((K \oplus \mathrm{opad}) \,\Vert\, H((K \oplus \mathrm{ipad}) \,\Vert\, m)\big)$, trong đó $H$ là hàm băm, $K$ là khóa và $m$ là thông điệp [@rfc2104]. Bên nhận tính lại mã từ thông điệp và khóa của mình rồi so sánh với mã nhận được để kiểm tra nguồn gốc và tính toàn vẹn. Trong hệ thống, HMAC-SHA256, tức $H$ là SHA-256, là thuật toán ký của JWT HS256, và cũng là cách thư viện của SePay ký các trường biểu mẫu thanh toán ([mục 2.8](#sec:c2-sepay)).

[MISSING: các phương án nhóm đã cân nhắc và lý do nhóm chọn JWT, OAuth viết tay, khóa API lưu băm SHA-256, xem câu hỏi cuối]

## 2.8. Cổng thanh toán SePay và cơ chế webhook {#sec:c2-sepay}

SePay cung cấp cổng thanh toán hỗ trợ chuyển khoản VietQR, VietQRPay của NAPAS và thẻ quốc tế có xác thực 3-D Secure, cùng các webhook thông báo giao dịch ngân hàng theo thời gian thực [@sepay_home]. Với thanh toán một lần, luồng của cổng thanh toán gồm sáu bước: website người bán lưu đơn hàng; ký dữ liệu biểu mẫu bằng HMAC-SHA256 và gửi `POST` tới endpoint `/v1/checkout/init` của SePay; SePay kiểm tra chữ ký rồi chuyển hướng khách đến trang thanh toán; SePay xử lý giao dịch với ngân hàng hoặc tổ chức thẻ; SePay gọi các địa chỉ callback và gửi thông báo IPN (Instant Payment Notification) chứa kết quả đến máy chủ người bán; cuối cùng khách được chuyển về website người bán để xem kết quả [@sepay_flow].

Webhook là lời gọi HTTP do SePay chủ động gửi tới địa chỉ do người bán đăng ký khi có sự kiện. SePay cho phép chọn một trong bốn kiểu xác thực webhook: không xác thực, khóa API, OAuth 2.0 và HMAC-SHA256, trong đó HMAC-SHA256 được tài liệu khuyến nghị [@sepay_auth]. Với kiểu này, mỗi yêu cầu mang hai tiêu đề: `X-SePay-Signature` có dạng `sha256=<giá trị hex>` và `X-SePay-Timestamp` là thời điểm ký theo giờ Unix, tính bằng giây. Chữ ký là HMAC-SHA256, bằng khóa bí mật của người bán, của chuỗi gồm dấu thời gian, một dấu chấm và nội dung thô của yêu cầu. Bên nhận đọc nội dung thô chưa phân tích, kiểm tra dấu thời gian còn mới, tính lại chữ ký và so sánh bằng phép so sánh thời gian không đổi; yêu cầu có dấu thời gian lệch quá 5 phút phải bị từ chối để chống phát lại (replay) [@sepay_auth]. Danh sách kiểm tra bảo mật của SePay còn nêu việc dùng HTTPS, loại trùng giao dịch, và kiểm tra số tiền cùng tài khoản nhận [@sepay_security].

Trong hệ thống, máy chủ backend dùng SDK `sepay-pg-node` để tạo địa chỉ thanh toán và các trường biểu mẫu đã ký cho một đơn nâng cấp gói, với phương thức chuyển khoản quét VietQR trên trang của SePay. Đơn hàng được tạo trước ở trạng thái `pending`, rồi trình duyệt gửi biểu mẫu sang trang của SePay. Kết quả thanh toán đến máy chủ backend qua webhook `POST /hooks/sepay-payment`, nằm ngoài tiền tố `api`. Webhook này được xác thực bằng một khóa bí mật dùng chung gửi trong tiêu đề `X-Secret-Key`, không dùng chữ ký HMAC: máy chủ băm SHA-256 cả khóa nhận được lẫn khóa cấu hình rồi so sánh bằng hàm so sánh thời gian không đổi, để độ dài khóa gửi lên không làm lộ độ dài khóa thật. Hệ thống chỉ xử lý hai loại thông báo của cổng thanh toán: `ORDER_PAID` để kích hoạt đơn và `TRANSACTION_VOID` để ghi nhận giao dịch bị hủy; thông báo giao dịch ngân hàng không được dùng. Khi kích hoạt, máy chủ khóa dòng đơn hàng trong một transaction, đối chiếu số tiền và loại tiền với đơn, và chỉ kích hoạt khi đơn còn ở trạng thái `pending`. Thông báo lặp lại của cùng một giao dịch không cộng token lần thứ hai; thông báo của một giao dịch khác cho đơn đã kích hoạt được ghi vào đơn để đối soát.

[MISSING: lý do nhóm chọn SePay thay cho các cổng thanh toán khác; trang tài liệu SePay mô tả kiểu xác thực bằng khóa bí mật (`X-Secret-Key`) cho thông báo của cổng thanh toán, nhóm đọc rồi bổ sung trích dẫn; xem câu hỏi cuối]

## 2.9. Đóng gói và triển khai bằng Docker Compose {#sec:c2-docker}

Docker Compose mô tả một ứng dụng nhiều container trong một tệp YAML, gồm các dịch vụ (service), mạng (network) và ổ lưu trữ (volume); lệnh `docker compose up` tạo và khởi động toàn bộ [@docker_compose]. Với hệ thống nhiều thành phần như ở các mục trên, Compose dựng lại cùng một môi trường bằng một lệnh và cấu hình thứ tự khởi động giữa các dịch vụ.

Tệp Compose của hệ thống khai báo chín dịch vụ: MySQL 8.0, Redis 7, etcd, MinIO, Milvus 2.4.1, Neo4j 5, dịch vụ AI, máy chủ backend và ứng dụng web. Mỗi dịch vụ có giới hạn bộ nhớ riêng; tổng là 10.912 MB, tức khoảng 10,9 GB, trong đó dịch vụ AI chiếm 8.192 MB. Các dịch vụ dùng chung một mạng cầu nối (bridge) nên gọi nhau theo tên dịch vụ, và dữ liệu của MySQL, Redis, etcd, MinIO, Milvus và Neo4j nằm trong các volume có tên. Dịch vụ AI chỉ chạy khi Milvus và Neo4j đã khỏe, máy chủ backend chờ MySQL, Redis và dịch vụ AI, còn ứng dụng web khởi động sau máy chủ backend.

Ba dịch vụ ứng dụng được dựng từ Dockerfile riêng: máy chủ backend trên Node.js 20, ứng dụng web được build bằng Vite rồi phục vụ qua Nginx, và dịch vụ AI trên Python 3.11. Etcd và MinIO là hai thành phần phụ của Milvus ở chế độ standalone.

[MISSING: các phương án triển khai nhóm đã cân nhắc, lý do chọn Docker Compose và cấu hình máy chủ đích, xem câu hỏi cuối]

## 2.10. Tiểu kết chương 2 {#sec:c2-tieu-ket}

Chương này đã trình bày các khái niệm và công nghệ nền của hệ thống. RAG là nguyên lý chung: truy hồi các đoạn văn bản liên quan rồi mới sinh câu trả lời. Khâu truy hồi dùng vector nhúng 384 chiều với chỉ mục HNSW trên Milvus, kết hợp với BM25 bằng RRF, giữ lại các đoạn có bằng chứng, rồi dùng một truy vấn Cypher trên Neo4j để lấy ghi chú lịch sử sửa đổi. Khâu sinh dùng mô hình Qwen chạy trên máy chủ riêng, gọi qua giao diện tương thích OpenAI, và được điều phối bởi một đồ thị LangGraph. Phần ứng dụng gồm máy chủ NestJS, ứng dụng React, dịch vụ FastAPI, MySQL và Redis, bảo mật bằng JWT có thu hồi khi đăng xuất, OAuth 2.0, PBKDF2, SHA-256 và HMAC, nhận thanh toán qua SePay và triển khai bằng Docker Compose. Chương 3 trình bày cách các thành phần này được tổ chức thành kiến trúc và luồng xử lý của hệ thống.
