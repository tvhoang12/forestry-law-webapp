# Câu hỏi tự kiểm tra trước bảo vệ: đợt B (Chương 3, Chương 4, Chương 5, Phụ lục A)

Mỗi mục có ba câu mà người ký phần đó cần tự trả lời được mà không nhìn văn bản. Nếu chưa trả lời được câu nào, hãy đọc lại mục đó hoặc mở mã tại commit `c65bc37`. Các câu hỏi do công cụ AI soạn ngày 2026-12-06 (xem `docs/ai-log.md`). Câu nào hỏi "vì sao" thì nhóm phải tự trả lời, vì văn bản đang để `[MISSING]` ở những chỗ đó.

## Chương 3. Phân tích và thiết kế

**3.1. Tác nhân và yêu cầu chức năng**
1. Khách, người dùng, nhà phát triển và quản trị viên khác nhau ở quyền nào? Hệ thống gọi tới bốn hệ thống bên ngoài nào?
2. Yêu cầu R3.2 ("không tìm thấy" khi thiếu căn cứ) được đáp ứng ở đâu trong mã? Ở `c65bc37`, gói `free` có đáp ứng không?
3. Vì sao đặt lịch hẹn (R5.3) nằm ngoài phạm vi, dù mã vẫn còn `AppointmentsModule`?

**3.2. Yêu cầu phi chức năng**
1. "Không có đường trả lời dự phòng" (R3.4) nghĩa là gì? Lỗi mô hình, lỗi truy hồi và quá thời gian chờ trả về mã HTTP nào?
2. Làm sao chứng minh hệ thống không trừ token hai lần, và không mất cập nhật khi nhiều yêu cầu đến cùng lúc (R6.3)?
3. Vì sao R8.2 và R8.3 chưa có ngưỡng? Nhóm sẽ chốt ngưỡng dựa trên cơ sở nào?

**3.3. Đặc tả các ca sử dụng chính**
1. Vì sao nhóm chọn đặc tả bốn ca sử dụng này mà không chọn các ca khác?
2. Trong ca "Mua gói trả phí", đơn chuyển sang đã thanh toán ở bước nào? Nếu SePay gọi lại hai lần thì sao?
3. Trong ca "Đề xuất và duyệt nội dung", nội dung do người dùng đề xuất có đi vào kho RAG không?

**3.4. Kiến trúc tổng thể**
1. Chín dịch vụ trong tệp Compose là gì? Dịch vụ nào được truy cập MySQL, Milvus và Neo4j?
2. Vì sao thời gian chờ được xếp 310 giây ở Nginx, 300 giây ở máy chủ backend và 120 giây cho mỗi lần gọi mô hình? Gói trả phí gọi mô hình tối đa 5 lần thì có vượt 300 giây không?
3. Vì sao trang quản trị chỉ nghe trên 127.0.0.1:8081, và quản trị viên vào trang này bằng cách nào?

**3.5. Thiết kế dữ liệu**
1. Lược đồ khai báo 27 bảng nhưng chỉ dùng 17. Mười bảng còn lại là gì, và vì sao chưa xóa?
2. Vì sao chỉ bảy bảng có khóa ngoại? Thiếu khóa ngoại ở các bảng khác gây rủi ro gì khi xóa người dùng?
3. Collection Milvus có những trường nào? Trường nào dùng để lọc, trường nào dùng để trích dẫn?

**3.6. Kho dữ liệu pháp luật và luồng nạp**
1. Vì sao chọn mỗi đoạn là một Khoản, thay vì một Điều hay một khối cố định số token?
2. Các con số trong bảng kết quả dựng kho lấy từ đâu? Đã đối chiếu với văn bản chính thức chưa?
3. Chạy `npm run seed:rag` với `.env` hiện tại thì điều gì xảy ra với collection Milvus và đồ thị Neo4j?

**3.7. Truy hồi lai và điều phối đa tác tử**
1. Hãy mô tả một lượt hỏi đáp từ trình duyệt tới khi lưu câu trả lời. Token bị trừ ở bước nào?
2. Gói `free` và gói trả phí khác nhau ở những bước nào của đồ thị tác tử? Vì sao gói `free` không có tác tử kiểm duyệt?
3. Khi tác tử kiểm duyệt từ chối bản nháp thì hệ thống làm gì? Vì sao chỉ cho tối đa hai vòng tổng hợp?

**3.8. Xác thực, phân quyền và thu hồi phiên**
1. Cookie `fl_jwt` có những thuộc tính nào, và mỗi thuộc tính chống được kiểu tấn công nào?
2. Vì sao danh sách thu hồi phiên đặt trong MySQL chứ không đặt trong Redis? Khi không đọc được danh sách thì vì sao lại từ chối yêu cầu?
3. Một người dùng đã bị xóa nhưng vẫn giữ JWT còn hạn thì đi qua được những guard nào, và bị chặn ở bước nào?

**3.9. Gói dịch vụ, hạn mức token và thanh toán**
1. Hạn mức được đặt lại lúc nào, theo múi giờ nào? `minTokenAsk` có tác dụng gì?
2. Máy chủ backend kiểm tra những gì khi nhận thông báo thanh toán từ SePay? Số tiền không khớp thì xử lý ra sao?
3. Có hai đường kích hoạt gói. Đường nào không kiểm tra thứ hạng gói, và hệ quả là gì?

**3.10. Thiết kế API**
1. Máy chủ backend có bao nhiêu endpoint? Endpoint nào không cần đăng nhập, và vì sao?
2. Lỗi được trả về theo định dạng nào? Ứng dụng web phân biệt lỗi hết hạn mức với các lỗi khác như thế nào?
3. Thân yêu cầu của `POST /api/v1/rag/chat` gồm những trường nào? Giới hạn độ dài được kiểm tra ở đâu?

**3.11. Tiểu kết chương 3**
1. Ba điểm mã khác thiết kế nêu trong tiểu kết là gì?
2. Nhóm sửa điểm nào trước khi gắn thẻ, và giữ điểm nào để ghi vào phần Hạn chế?
3. Phần thiết kế nào nhóm thấy là đóng góp chính, và phần nào chỉ là cách làm thông thường?

**Phụ lục A. Danh sách endpoint**
1. Danh sách này được lập từ đâu, và làm sao biết nó khớp với mã?
2. Endpoint nào dành riêng cho quản trị viên? Guard nào bảo vệ chúng?
3. Endpoint `/hooks/sepay-payment` được xác thực bằng cách nào khi không có JWT?

## Chương 4. Cài đặt hệ thống

**4.1. Môi trường cài đặt**
1. Ba thành phần dùng phiên bản chính nào của NestJS, React và FastAPI? Vì sao ghim phiên bản cụ thể?
2. Image nào còn dùng thẻ trôi (như `alpine` hay `5-community`)? Điều đó ảnh hưởng gì tới việc dựng lại đúng bản được đánh giá?
3. Vì sao cài torch bản CPU? Muốn chạy trên GPU thì phải sửa gì?

**4.2. Dịch vụ AI**
1. Tên nút trong đồ thị LangGraph tương ứng với tác tử nào ở Chương 3?
2. Năm script trong luồng nạp làm gì? Mười bốn script còn lại có cần giữ trong kho mã không?
3. Vì sao `/health` của dịch vụ AI yêu cầu Milvus và chỉ mục BM25, mà không yêu cầu Neo4j?

**4.3. Máy chủ backend**
1. Vì sao máy chủ backend không dùng ORM? Lớp bọc quanh `mysql2` chống SQL injection bằng cách nào?
2. Trong `recordTokenUsage`, câu `SELECT ... FOR UPDATE` khóa dòng nào? Nếu bỏ khóa này thì hai yêu cầu đồng thời gây lỗi gì?
3. Mã xác minh qua email và bộ đếm đăng nhập sai đang lưu ở đâu? Khi khởi động lại container thì chúng ra sao?

**4.4. Ứng dụng web**
1. Ứng dụng web gọi API bằng cách nào, và đặt thời gian chờ ở phía trình duyệt là bao nhiêu?
2. Các trang `/quiz`, `/guide` và `/library` hiện làm gì?
3. Trình soạn thảo TipTap được dùng ở đâu? Nội dung nhập vào có được làm sạch trước khi hiển thị không, và ở phía nào?

**4.5. Đóng gói và triển khai**
1. Tổng giới hạn CPU và bộ nhớ của chín dịch vụ là bao nhiêu? Khi chạy thêm `rag-ingest` thì là bao nhiêu?
2. `deploy.sh` và `build-images.sh` khác nhau thế nào? Nhóm đã dùng cách nào để triển khai bản thật?
3. Vì sao dịch vụ AI nhận toàn bộ `backend/.env`? Nên tách biến môi trường như thế nào?

**4.6. Những điểm khác so với thiết kế**
1. Hãy kể bảy điểm khác. Điểm nào ảnh hưởng trực tiếp tới người dùng cuối?
2. Vì sao gói `free` trả 502 thay vì câu "không tìm thấy"? Sửa ở đâu trong mã?
3. Máy chủ thư không kiểm tra chứng chỉ TLS thì kẻ tấn công làm được gì? Rủi ro đó có liên quan tới mã xác minh không?

**4.7. Khó khăn khi cài đặt**
1. Những khó khăn nào là của chính nhóm, và nhóm đã giải quyết thế nào?
2. Mười sáu lỗi B1 đến B16 được phát hiện như thế nào? Phần nào có công cụ AI hỗ trợ?
3. Cơ chế thu hồi phiên được thêm vào vì lý do gì?

**4.8. Tiểu kết chương 4**
1. Điểm khác nào trong mục 4.6 sẽ được sửa trước khi gắn thẻ?
2. Phần nào của hệ thống nhóm tự tin nhất là đúng như thiết kế, và căn cứ là gì?
3. Nếu có thêm một tháng, nhóm sẽ cài đặt lại phần nào?

## Chương 5. Kiểm thử và đánh giá

**5.1. Kế hoạch kiểm thử**
1. Năm mức kiểm thử là gì? Mức nào kiểm tra tính đúng, mức nào đo chất lượng?
2. Ai viết các bộ kiểm thử và bộ câu hỏi? Phần nào có công cụ AI hỗ trợ?
3. Vì sao phải chạy kiểm thử trên bản đã gắn thẻ, và lưu nguyên đầu ra của mỗi lần chạy?

**5.2. Truy vết yêu cầu và ca kiểm thử**
1. Chín yêu cầu nào chưa có ca kiểm thử? Vì sao lại là những yêu cầu này?
2. R6.1 (đặt lại hạn mức lúc 00:00 UTC) có thể kiểm thử bằng cách nào mà không phải chờ qua ngày?
3. Một yêu cầu có ca kiểm thử nhưng ca đó không đạt thì ghi vào đồ án như thế nào?

**5.3. Môi trường kiểm thử**
1. Máy chủ triển khai và máy chủ mô hình ngôn ngữ có cấu hình gì?
2. Vì sao kiểm thử đơn vị dùng Milvus, Neo4j và mô hình giả? Bộ này không phát hiện được loại lỗi nào?
3. Cơ sở dữ liệu dùng cho kiểm thử tích hợp được tạo và xóa thế nào? Có lẫn với dữ liệu thật không?

**5.4. Kiểm thử tự động**
1. 94 ca kiểm thử đơn vị phân bố vào những tệp nào? Tệp nào kiểm tra phần dễ sai nhất?
2. Chín ca kiểm thử tích hợp kiểm tra những tình huống đồng thời và bảo mật nào?
3. Kiểm thử API đầu cuối giả lập dịch vụ AI và máy chủ thư. Vì vậy nó không chứng minh được điều gì?

**5.5. Đánh giá truy hồi**
1. Định nghĩa hit@k và MRR. Vì sao báo cáo cả hai mà không chỉ một?
2. Bộ 42 câu hỏi do ai soạn, nhãn do ai kiểm tra? Ngưỡng `RAG_MIN_LEXICAL_COVERAGE` 0,5 được hiệu chỉnh trên chính bộ này thì kết quả bị ảnh hưởng thế nào?
3. Sáu câu ngoài phạm vi dùng để đo gì? Chỉ có sáu câu thì kết luận về tỉ lệ từ chối có đủ tin cậy không?

**5.6. Đánh giá câu trả lời**
1. Tiêu chí chấm được chốt khi nào và do ai chốt? Vì sao phải chốt trước khi chấm?
2. Người chấm là ai, và có hiểu biết pháp luật ở mức nào? Khi hai người chấm khác nhau thì xử lý thế nào?
3. `test_multi_agent_chat.py` kiểm tra được gì và không kiểm tra được gì về chất lượng câu trả lời?

**5.7. Triển khai và hiệu năng**
1. Nhóm đo thời gian phản hồi trên tập câu hỏi nào, ở gói nào, và với cấu hình máy chủ mô hình nào?
2. Dịch vụ nào dùng gần sát giới hạn bộ nhớ nhất khi đang trả lời câu hỏi?
3. Có lượt nào trả lỗi 504 không? Nếu có thì nguyên nhân là gì?

**5.8. Các yếu tố ảnh hưởng tới độ tin cậy của kết quả**
1. Yếu tố nào làm kết quả truy hồi có thể cao hơn thực tế?
2. Kết quả trên máy chủ của nhóm có áp dụng được cho máy chủ mô hình hay kho dữ liệu khác không?
3. Nhóm đã làm gì để giảm từng yếu tố, và yếu tố nào chưa giảm được?

**5.9. Đánh giá so với mục tiêu**
1. Mục tiêu nào đạt, mục tiêu nào đạt một phần? Căn cứ là số liệu nào?
2. Điểm khác nào trong mục 4.6 làm một mục tiêu chưa đạt?
3. Nếu hội đồng hỏi "hệ thống trả lời đúng bao nhiêu phần trăm", nhóm trả lời thế nào?

**5.10. Tiểu kết chương 5**
1. Chín yêu cầu chưa có ca kiểm thử sẽ được bổ sung ca nào trước khi bảo vệ?
2. Kết quả nào nhóm sẽ đưa lên slide bảo vệ, và kèm giới hạn gì?
3. Kết quả nào làm nhóm bất ngờ nhất khi chạy?
