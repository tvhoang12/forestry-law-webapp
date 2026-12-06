<!--
PHẦN ĐẦU của quyển đồ án, theo thứ tự trong Phụ lục 1, QĐ 4228/QĐ-HV (xem .thesis/profile.md).
Số trang La Mã i, ii, iii từ Lời cảm ơn đến Danh mục hình vẽ.
Ghi chú trong cặp dấu <!- - ... - -> là ghi chú cho nhóm, không in ra.
-->

::: {custom-style="Bia Giua"}
**BỘ KHOA HỌC VÀ CÔNG NGHỆ**

**HỌC VIỆN CÔNG NGHỆ BƯU CHÍNH VIỄN THÔNG**
:::

```{=openxml}
<w:p><w:pPr><w:pBdr><w:bottom w:val="single" w:sz="6" w:space="1" w:color="000000"/></w:pBdr><w:spacing w:before="0" w:after="0"/></w:pPr></w:p>
```

::: {custom-style="Bia Giua"}
![](build/logo_ptit.png){width=7.6cm}

**ĐỒ ÁN TỐT NGHIỆP ĐẠI HỌC**

**ĐỀ TÀI: Xây dựng chatbot tư vấn luật lâm nghiệp Việt Nam**
:::

+----------------------+------------------------------------+
| Giảng viên hướng dẫn | PGS.TS Nguyễn Trọng Khánh          |
+----------------------+------------------------------------+
| Sinh viên thực hiện  | Trần Văn Hoàng – B22DCAT129        |
|                      |                                    |
|                      | Nguyễn Minh Khiêm – B22DCDT170     |
|                      |                                    |
|                      | Nguyễn Hoàng Nguyên – B22DCVT383   |
+----------------------+------------------------------------+
| Lớp                  | E22HTTT                            |
+----------------------+------------------------------------+
| Khóa                 | D22                                |
+----------------------+------------------------------------+
| Hệ đào tạo           | Chính quy                          |
+----------------------+------------------------------------+
| Ngành                | Công Nghệ Thông Tin 1              |
+----------------------+------------------------------------+

::: {custom-style="Bia Cuoi"}
**Hà Nội, 2026**
:::

# PHÂN CÔNG NHIỆM VỤ VÀ TỰ ĐÁNH GIÁ CỦA NHÓM {.unnumbered .unlisted}

: Phân công nhiệm vụ và tự đánh giá của các thành viên {#tbl:phan-cong}

| TT | Công việc / Nhiệm vụ | SV thực hiện | Thời hạn hoàn thành |
|:------:|--------------------------------------------|----------------------|:--------------:|
| 1 | Thiết kế kiến trúc hệ thống và cơ sở dữ liệu, đóng gói bằng Docker | Trần Văn Hoàng | 20/10/2026 |
| 2 | Thiết kế và xử lý backend cho module tin tức | Trần Văn Hoàng | 24/10/2026 |
| 3 | Thiết kế và tạo backend cho trang tài liệu | Trần Văn Hoàng | 08/08/2026 |
| 4 | Tạo bộ dữ liệu RAG, truy hồi lai bằng Milvus và Neo4j | Trần Văn Hoàng | 04/10/2026 |
| 5 | Xây dựng đa tác tử bằng LangChain và LangGraph để chatbot hiểu lịch sử và ngữ cảnh trò chuyện | Trần Văn Hoàng | 17/09/2026 |
| 6 | Cấu hình máy chủ, tên miền, bảo mật IP với Cloudflare và triển khai mã nguồn | Trần Văn Hoàng | 22/10/2026 |
| 7 | Thiết kế và tạo chatbot dùng Qwen3.5-4B làm mô hình lõi | Trần Văn Hoàng | 28/10/2026 |
| 8 | Chức năng tài khoản: đăng ký, đăng nhập, xác thực email, đăng nhập Google và GitHub, hồ sơ cá nhân | Nguyễn Minh Khiêm | 23/10/2026 |
| 9 | Tích hợp cổng thanh toán và kiểm thử | Nguyễn Minh Khiêm | 30/10/2026 |
| 10 | Thiết kế giao diện người dùng (mockup Figma) | Nguyễn Hoàng Nguyên | 24/10/2026 |
| 11 | Kiểm thử hồi quy và viết tài liệu hướng dẫn | Nguyễn Hoàng Nguyên | 02/11/2026 |

# NHÓM THỰC HIỆN TỰ ĐÁNH GIÁ {.unnumbered .unlisted}

::: {custom-style="Table Caption"}
Bảng 1.1: Bảng đánh giá thành viên
:::

| TT | SV thực hiện | Thái độ tham gia | Mức hoàn thành CV | Kỹ năng giao tiếp | Kỹ năng hợp tác | Kỹ năng lãnh đạo |
|:------:|--------------------|:----------------:|:----------------:|:----------------:|:----------------:|:----------------:|
| 1 | Trần Văn Hoàng | [MISSING] | [MISSING] | [MISSING] | [MISSING] | [MISSING] |
| 2 | Nguyễn Hoàng Nguyên | [MISSING] | [MISSING] | [MISSING] | [MISSING] | [MISSING] |
| 3 | Nguyễn Minh Khiêm | [MISSING] | [MISSING] | [MISSING] | [MISSING] | [MISSING] |

Ghi chú:

- Thái độ tham gia: Đánh giá điểm thái độ tham gia công việc chung của nhóm (từ 0: không tham gia, đến 5: chủ động, tích cực).
- Mức hoàn thành CV: Đánh giá điểm mức độ hoàn thành công việc được giao (từ 0: không hoàn thành, đến 5: hoàn thành xuất sắc).
- Kỹ năng giao tiếp: Đánh giá điểm khả năng tương tác, giao tiếp trong nhóm (từ 0: không hoặc giao tiếp rất yếu, đến 5: giao tiếp xuất sắc).
- Kỹ năng hợp tác: Đánh giá điểm khả năng hợp tác, hỗ trợ lẫn nhau, giải quyết mâu thuẫn, xung đột.
- Kỹ năng lãnh đạo: Đánh giá điểm khả năng lãnh đạo (từ 0: không có khả năng lãnh đạo, đến 5: có khả năng lãnh đạo tốt, tổ chức và điều phối công việc trong nhóm hiệu quả).

# LỜI CAM ĐOAN {.unnumbered}

Chúng em xin cam đoan rằng đây là đồ án do nhóm sinh viên thực hiện, có sự hỗ trợ từ tập thể giáo viên hướng dẫn. Các nội dung nghiên cứu và kết quả trong đề tài này là trung thực và do thành viên trong nhóm thực hiện. Những số liệu trong các bảng đều phục vụ cho việc phân tích nhận xét, đánh giá được các thành viên trong nhóm thu thập từ các nguồn khác nhau có ghi trong phần tài liệu tham khảo hoặc lấy từ thực nghiệm.

Nếu bị phát hiện có bất kỳ sự gian lận nào các thành viên trong nhóm xin chịu hoàn toàn trách nhiệm.

# LỜI CẢM ƠN {.unnumbered}

Lời đầu tiên, em xin gửi lời cảm ơn chân thành và sâu sắc đến quý thầy cô trong Khoa Công nghệ thông tin 1, Học viện Công nghệ bưu chính viễn thông. Trong suốt thời gian học tập tại trường, thầy cô đã tận tâm giảng dạy, truyền đạt cho em những kiến thức quý báu và kinh nghiệm thực tiễn, tạo nền tảng vững chắc để em có thể thực hiện đồ án tốt nghiệp này.

Đặc biệt, em xin bày tỏ lòng biết ơn đến thầy  , người đã trực tiếp hướng dẫn em trong quá trình thực hiện đồ án. Thầy/cô đã dành thời gian định hướng đề tài, góp ý chuyên môn, chỉ ra những thiếu sót và động viên em vượt qua khó khăn để hoàn thiện sản phẩm cũng như báo cáo.

Em cũng xin cảm ơn quý thầy cô trong khoa đã luôn quan tâm, hỗ trợ và tạo điều kiện thuận lợi cho em trong quá trình nghiên cứu và thực hiện đồ án. Bên cạnh đó, em xin cảm ơn gia đình và bạn bè đã luôn đồng hành, khích lệ em trong suốt thời gian qua.

Mặc dù đã cố gắng hết sức, nhưng do kiến thức và kinh nghiệm còn hạn chế, đồ án khó tránh khỏi những thiếu sót. Em rất mong nhận được những ý kiến đóng góp của quý thầy cô để đề tài được hoàn thiện hơn, đồng thời giúp em rút ra bài học cho công việc sau này.

Cuối cùng, em xin kính chúc quý thầy cô luôn dồi dào sức khỏe, hạnh phúc và thành công trong sự nghiệp giảng dạy.

Em xin chân thành cảm ơn!

::: {custom-style="Ky Ten"}
Hà Nội, ngày … tháng … năm 2026

**Đại diện nhóm sinh viên thực hiện**

Trưởng nhóm

Trần Văn Hoàng
:::

# MỤC LỤC {.unnumbered}

<!-- Mẫu 7. Sinh tự động khi dựng quyển (pandoc --toc hoặc chức năng mục lục của Word). -->

# DANH MỤC KÝ HIỆU VÀ CHỮ VIẾT TẮT {.unnumbered}

<!-- Mẫu 8. Xếp theo thứ tự chữ cái. Chỉ gồm chữ viết tắt thực sự xuất hiện trong văn bản; cập nhật sau mỗi chương. -->

: Danh mục chữ viết tắt {#tbl:viet-tat}

| Viết tắt | Tiếng Anh | Tiếng Việt |
|---|---|---|
| AI | Artificial Intelligence | Trí tuệ nhân tạo |
| ALQAC | Automated Legal Question Answering Competition | Cuộc thi hỏi đáp pháp luật tự động |
| ANN | Approximate Nearest Neighbor | Tìm kiếm lân cận gần đúng |
| API | Application Programming Interface | Giao diện lập trình ứng dụng |
| BM25 | Best Matching 25 | Hàm xếp hạng theo từ khóa Okapi BM25 |
| BNNMT | | Bộ Nông nghiệp và Môi trường |
| BNNPTNT | | Bộ Nông nghiệp và Phát triển nông thôn |
| CORS | Cross-Origin Resource Sharing | Chia sẻ tài nguyên giữa các nguồn gốc khác nhau |
| CPU | Central Processing Unit | Bộ xử lý trung tâm |
| CUDA | Compute Unified Device Architecture | Nền tảng tính toán song song trên GPU của NVIDIA |
| DTO | Data Transfer Object | Đối tượng truyền dữ liệu |
| ES | ECMAScript | Chuẩn ngôn ngữ kịch bản ECMAScript |
| FIPS | Federal Information Processing Standards | Tiêu chuẩn xử lý thông tin liên bang (Hoa Kỳ) |
| GPU | Graphics Processing Unit | Bộ xử lý đồ họa |
| HMAC | Keyed-Hash Message Authentication Code | Mã xác thực thông điệp dùng hàm băm có khóa |
| HNSW | Hierarchical Navigable Small World | Đồ thị thế giới nhỏ phân tầng, dùng cho tìm kiếm lân cận gần đúng |
| HS256 | HMAC using SHA-256 | Thuật toán ký HMAC dùng SHA-256 |
| HTTP | Hypertext Transfer Protocol | Giao thức truyền siêu văn bản |
| HTTPS | Hypertext Transfer Protocol Secure | Giao thức truyền siêu văn bản bảo mật |
| IDF | Inverse Document Frequency | Tần suất nghịch đảo văn bản |
| IP | Internet Protocol | Giao thức Internet |
| IPN | Instant Payment Notification | Thông báo thanh toán tức thời |
| JSON | JavaScript Object Notation | Định dạng dữ liệu JSON |
| JWT | JSON Web Token | Chuỗi xác thực dạng JSON có chữ ký |
| LLM | Large Language Model | Mô hình ngôn ngữ lớn |
| MKL | Math Kernel Library | Thư viện hàm toán học của Intel |
| MRR | Mean Reciprocal Rank | Trung bình nghịch đảo thứ hạng |
| NAPAS | National Payment Corporation of Vietnam | Công ty Cổ phần Thanh toán Quốc gia Việt Nam |
| NĐ-CP | | Nghị định của Chính phủ |
| NIST | National Institute of Standards and Technology | Viện Tiêu chuẩn và Công nghệ Quốc gia (Hoa Kỳ) |
| OAuth | Open Authorization | Khung ủy quyền mở |
| ORM | Object-Relational Mapping | Ánh xạ đối tượng sang cơ sở dữ liệu quan hệ |
| OWASP | Open Worldwide Application Security Project | Dự án mở về bảo mật ứng dụng |
| PBKDF2 | Password-Based Key Derivation Function 2 | Hàm dẫn xuất khóa từ mật khẩu, phiên bản 2 |
| QĐ | | Quyết định |
| QH | | Quốc hội |
| RAG | Retrieval-Augmented Generation | Sinh câu trả lời tăng cường truy hồi |
| RAM | Random Access Memory | Bộ nhớ truy cập ngẫu nhiên |
| REST | Representational State Transfer | Kiểu kiến trúc truyền trạng thái đại diện |
| RFC | Request for Comments | Tài liệu đặc tả kỹ thuật của IETF |
| RRF | Reciprocal Rank Fusion | Hợp nhất theo nghịch đảo thứ hạng |
| SDK | Software Development Kit | Bộ công cụ phát triển phần mềm |
| SHA | Secure Hash Algorithm | Thuật toán băm an toàn |
| SMTP | Simple Mail Transfer Protocol | Giao thức truyền thư đơn giản |
| SQL | Structured Query Language | Ngôn ngữ truy vấn có cấu trúc |
| SSH | Secure Shell | Giao thức truy cập máy từ xa có mã hóa |
| STT | | Số thứ tự |
| TLS | Transport Layer Security | Giao thức bảo mật tầng giao vận |
| UML | Unified Modeling Language | Ngôn ngữ mô hình hóa thống nhất |
| URL | Uniform Resource Locator | Địa chỉ tài nguyên trên web |
| UTC | Coordinated Universal Time | Giờ phối hợp quốc tế |
| UUID | Universally Unique Identifier | Định danh duy nhất toàn cục |
| VBHN-VPQH | | Văn bản hợp nhất của Văn phòng Quốc hội |
| YAML | YAML Ain't Markup Language | Định dạng tệp cấu hình YAML |

# DANH MỤC CÁC BẢNG {.unnumbered}

<!-- Mẫu 9. Sinh tự động từ chú thích bảng khi dựng quyển. -->

# DANH MỤC CÁC HÌNH VẼ {.unnumbered}

<!-- Mẫu 9. Sinh tự động từ chú thích hình khi dựng quyển. -->
