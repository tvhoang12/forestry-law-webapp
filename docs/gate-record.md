# Biên bản rà đồ án / Thesis review record

Biên bản ghi cảnh báo và quyết định của sinh viên. Đây không phải xác nhận đạt; quyền quyết định thuộc giảng viên và hội đồng.
This record lists warnings and the student's decisions. It is not an approval; decisions belong to the advisor and committee.

Mỗi lần rà thêm một mục "Lần rà" mới ở dưới, giữ các lần trước. / Each review adds a new "Review run" section below, keeping the earlier ones.

## Lần rà / Review run

- Ngày / Date: 2026-12-09
- Commit: e6ef92e (nhánh bao-cao). Mã nguồn được đối chiếu tại ca7a60e (nhánh main), là commit chạy kiểm thử ở mục 5.3.
- Phạm vi / Scope: toàn văn / full ☒ — một phần / partial ☐: `bao_cao/00_phan_dau.md` đến `bao_cao/09_phu_luc.md`, cùng bản dựng `bao_cao/do_an.docx` (dựng lúc 02:47 ngày 09/12, sau lần sửa nguồn cuối lúc 02:46).
- Phép kiểm toàn văn không chạy vì phạm vi / Whole-thesis checks not run because of the scope: không có (đã rà toàn văn). Đồ án không có phần Tóm tắt, nên bảng đối chiếu câu chỉ chạy trên Kết luận.
- Thay đổi từ lần rà trước / Changes since the previous review: biên bản chưa có lần rà nào trước đó; chưa có phiên bản nào được ký trong `docs/sign-off.md`.
- Trường và căn cứ trình bày / School and format basis: Học viện Công nghệ Bưu chính Viễn thông (PTIT). Hồ sơ `.thesis/profile.md`, trạng thái `student-summary`: bản tóm tắt của nhóm về Phụ lục 1, QĐ 4228/QĐ-HV (văn bản gốc chưa có trong repo), cộng hồ sơ cộng đồng PTIT (không phải quy định của Học viện). Giới hạn độ dài: tối đa 95 trang cho cả quyển, theo quyết định mới của sinh viên; `.thesis/config.json` vẫn ghi 90, cần sửa. Biên bản này không xác nhận đồ án đúng quy định; việc đó thuộc giảng viên hoặc khoa.
- Loại đồ án, ngôn ngữ / Thesis type, language: xây dựng hệ thống (build), tiếng Việt, đồ án nhóm ba người.
- Phiên rà / Review session: phiên mới / new session ☒ — cùng phiên với lúc viết, chỉ là tự kiểm / same session as drafting, a self-check only ☐. Ghi chú: người rà là cùng họ mô hình với công cụ đã viết nháp (theo `docs/ai-log.md`), nên có thể có chung điểm mù; nên có thêm một người đọc.

Quyết định đã có của sinh viên (không tính là lỗi; chỉ báo khi văn bản tự mâu thuẫn hoặc gây hiểu nhầm): một máy chủ AWS EC2 duy nhất; không có lịch hẹn và khóa API; chỉ trình bày phần đã làm được, không có mục Hạn chế, không có tiểu kết; đặc tả và ô bảng viết gạch đầu dòng ngắn; hình chỉ đặt dọc; giới hạn của gói free so với pro, max nêu đúng một lần; hạn chế tên định danh trong mã; không nhắc máy phát triển. Đã dò toàn văn và nhãn các hình được chèn: không còn "lịch hẹn", "đặt lịch", "khóa API", "API key"; không có câu nhắc máy phát triển hoặc máy cục bộ.

## Cảnh báo / Warnings

Thứ tự: mức cao trước. Câu thay đề xuất cho từng mục ở phần "Gợi ý câu thay" bên dưới.

| # | Gate | Mức / Severity | Vị trí / Location | Nội dung / Finding | Nguồn / Source | Quyết định của sinh viên / Student's decision |
|---|---|---|---|---|---|---|
| H1 | 1 Trung thực | high | `04_chuong_3_phan_tich_thiet_ke.md:82`, `:74`; `01_mo_dau.md:25`; `03_chuong_2_co_so_ly_thuyet.md:150`; `06_chuong_5_kiem_thu_danh_gia.md:108`; `07_ket_luan_kien_nghi.md:10`; Hình 3.2 | Văn bản và Hình 3.2 nói toàn bộ hệ thống, kể cả vLLM, chạy bằng Docker Compose ("Các dịch vụ khai báo trong một tệp Compose"). `docker-compose.yml` tại ca7a60e có 9 dịch vụ, không có vLLM; vLLM chạy bằng `docker run` (`docs/huong_dan_deploy_aws.md:113`); `ket_qua_may_chu.txt` liệt kê vllm ngoài danh sách Compose; chính `06:93` viết "9 dịch vụ trong tệp Compose ..., cùng container vLLM". Hình 3.2 vẽ vLLM trong khung "Máy chủ AWS EC2 (Docker Compose)". | [Agent] | |
| H2 | 1 Trung thực | high | `04_chuong_3_phan_tich_thiet_ke.md:155`–`156`, `:190`, `:216` | Luồng thay thế "Không đoạn nào đạt ngưỡng bằng chứng: trả câu "không tìm thấy"" không đúng với gói free trong mã tại ca7a60e: tác tử định tuyến không gọi mô hình với gói free (`multi_agent_graph.py`, `_node_supervisor_router`), bước viết lại và kiểm duyệt bị bỏ qua, tác tử tổng hợp trả câu "không tìm thấy" mà không gọi mô hình, nên số token = 0; backend từ chối phản hồi có số token ≤ 0 bằng mã 502 (`chatbot.service.ts:146`–`149`). Người dùng gói free hỏi câu ngoài kho nhận 502, trái với R3.2. Chưa có lần chạy nào kiểm tra trường hợp này (5.4.5 còn trống). | [Agent] | |
| H3 | 3 Bố cục | high | `05_chuong_4_cai_dat.md:42`, `:46`–`:80` | Chín ảnh chụp màn hình (Hình 4.1 đến 4.9) không có tệp trong `bao_cao/hinh/man_hinh/`; trong `do_an.docx` mỗi hình chỉ in ra chú thích hai lần, không có ảnh, trong khi câu `:42` nói "Các hình dưới đây chụp trên bản triển khai". Còn 9 dấu `[MISSING]`. Không nằm trong danh sách việc đang chờ chạy lại. | [Script] [Agent] | |
| H4 | 1 Trung thực | high | `00_phan_dau.md:73`–`75` | Bảng tự đánh giá thành viên còn toàn `[MISSING]`. | [Script] | |
| H5 | 5 Văn phong | high | `00_phan_dau.md:95` | Lời cảm ơn còn chỗ trống tên giảng viên ("đến thầy  , người đã...") và chữ giữ chỗ "Thầy/cô". | [Agent] | |
| H6 | 2 Logic | high | `07_ket_luan_kien_nghi.md:7` | "trả lời chỉ từ ngữ cảnh truy hồi và trích dẫn Điều, Khoản": chưa có kết quả nào ở Chương 5 cho thấy điều này (5.4.5 và O3 còn `[MISSING]`); "chỉ từ ngữ cảnh" mạnh hơn cả phép đo dự kiến của phần 5 (đếm trích dẫn, không kiểm nội dung ngoài ngữ cảnh). | [Agent] | |
| K | 1 Trung thực | high (đã biết) | `06_chuong_5_kiem_thu_danh_gia.md:69`, `:73`, `:77`, `:95`, `:103`–`:107` | `[MISSING]` của 5.4.3, 5.4.4, 5.4.5, RAM lớn nhất và O3 đến O7, chờ chạy lại trên máy chủ. Lần chạy 08/12: phần 3 "cancelled 9", phần 5 "khong dang nhap duoc". Khi chạy lại bằng commit sau ca7a60e (2d6cf8e sửa script), sửa cả dòng phiên bản ở `06:35`. | [Script] | |
| M1 | 4 Trình bày | medium | `04_chuong_3_phan_tich_thiet_ke.md:131`, `:439`, `:267`, `:188`, `:391`, `:318`, `:265`, `:360`, `:477`, `:324`, `:515`, `:322`, `:524` | Chữ trong hình khi in nhỏ hơn nhiều so với mức 8 pt mà `docs/figures.md` đặt ra (ước tính từ cỡ chữ trong SVG và độ rộng chèn): Hình 3.3 khoảng 1,9 pt; 3.23 khoảng 2,1 pt; 3.9 và 3.5 khoảng 3,0 pt; 3.20 và 3.12 khoảng 3,2 pt; 3.8 và 3.17 khoảng 3,4 pt; 3.26, 3.14, 3.29, 3.13 từ 5,1 đến 5,6 pt; 3.31 khoảng 7,8 pt. Nguyên nhân: hình lớn bị thu cho vừa trang dọc (ví dụ Hình 3.23 rộng 1.779 đơn vị in ở 10,3 cm). Không đọc được trên giấy. | [Script] [Agent] | |
| M2 | 3 Bố cục | medium | Chương 3, 4, 5 (danh sách ở phần gợi ý) | 46 hình và bảng không được văn bản dẫn tới hay bàn luận. Nhiều mục con chỉ có hình, không có câu nào: 3.5.2, 3.7.3, 3.8.2, 3.8.3, 3.9.2, 3.10.2, 3.11.2, 3.11.4, 4.4; các bảng 3.3 đến 3.7, 3.9 đến 3.11, 3.13, 3.14, 3.16 đến 3.18, 5.1 đến 5.4 không được nhắc. | [Agent] | |
| M3 | 2 Logic | medium | `06_chuong_5_kiem_thu_danh_gia.md:62`–`63`, `:102` | O2 ghi "Đạt" mà không có mức mục tiêu. Phần nhận xét chỉ nêu chỉ số truy hồi lai thắng (hit@1, từ chối nhầm), bỏ qua chỉ số thua: hit@3 0,750 so với 0,812, hit@5 0,812 so với 0,875, từ chối đúng câu ngoài phạm vi 1/6 so với 6/6. Đây là câu hỏi mạnh nhất hội đồng có thể đặt: vì sao chọn truy hồi lai; văn bản chưa trả lời. | [Agent] | |
| M4 | 2 Logic | medium | `06_chuong_5_kiem_thu_danh_gia.md:59` | Chú thích "Kết quả truy hồi trên 32 câu hỏi theo nội dung" không khớp bảng: hai cột cuối tính trên 6 câu ngoài phạm vi và 36 câu trong phạm vi. | [Agent] | |
| M5 | 2 Logic | medium | `01_mo_dau.md:18`; `04_chuong_3_phan_tich_thiet_ke.md:28`–`30`, `:520` | O1 hứa "thông tin hiệu lực" nhưng không có yêu cầu R1.x, không có câu mô tả, không có kết quả nào cho phần này; chỉ thấy trường `ngay_hieu_luc`, `tinh_trang`, `effective_from` trong Hình 3.31. Chưa kiểm dữ liệu đã nạp có giá trị cho các trường này. | [Agent] | |
| M6 | 2 Logic | medium | `03_chuong_2_co_so_ly_thuyet.md:96` | "mô hình này bám dữ liệu nạp tốt hơn trong thử nghiệm của nhóm": so sánh với Gemini không có phép đo, không có số liệu; `docs/proposal/decisions.md` (D-09) còn ghi lý do là `[MISSING]`. | [Agent] | |
| M7 | 2 Logic | medium | `06_chuong_5_kiem_thu_danh_gia.md:107` | "Không có bí mật trong git" mạnh hơn phép kiểm (phần 6 chỉ đếm tệp `.env` trong git, `06:14`, `06:94`). | [Agent] | |
| M8 | 5 Văn phong | medium | `05_chuong_4_cai_dat.md:29`; `06_chuong_5_kiem_thu_danh_gia.md:101` | Cùng con số 4.787 được gọi là "Khoản" ở đây và "đoạn" ở `01_mo_dau.md:53`, `04:505`, `07:5`; `04:511` cho biết đoạn không trùng với Khoản (phần trước Khoản 1, phần tách của Khoản dài). | [Agent] | |
| M9 | 3 Bố cục | medium | `05_chuong_4_cai_dat.md` (cả chương, khoảng 2 trang) | Chương 4 chỉ liệt kê máy chủ, phiên bản, công cụ và ảnh màn hình (ảnh còn thiếu); không có nội dung cài đặt các thành phần chính. Chương 3 khoảng 40 trang. Nhóm đã chủ động rút gọn (`docs/ai-log.md`, 08/12); hội đồng có thể hỏi. | [Agent] | |
| M10 | 3 Bố cục | medium | `00_phan_dau.md:7`–`47` | Theo thứ tự trong hồ sơ, sau bìa ngoài còn trang lót, bìa phụ (Mẫu 2) và trang phê duyệt, giao nhiệm vụ; quyển chưa có. Có thể nhóm định chèn bản giấy có chữ ký: cần xác nhận. | [Agent] | |
| M11 | 4 Trình bày | medium | `do_an.docx` (header, footer; `bao_cao/build/postprocess.py:41`–`63`) | Header chỉ có "Đồ án tốt nghiệp Đại học" bên trái, thiếu số và tên chương bên phải; phần đầu dùng chữ khác "Báo cáo đồ án tốt nghiệp Đại học". Footer chỉ có số trang, thiếu họ tên sinh viên và lớp bên trái. Hồ sơ ghi các mục này là `required`, nhưng cũng ghi footer là điểm chưa thống nhất: hỏi giảng viên. | [Agent] | |
| M12 | 4 Trình bày | medium | `do_an.docx` (section đầu, `pgNumType lowerRoman start=1` từ bìa) | Số trang La Mã bắt đầu từ bìa (bìa in "i"); hồ sơ: đánh i, ii, iii từ Lời cảm ơn. | [Agent] | |
| M13 | 4 Trình bày | medium | `00_phan_dau.md:49`, `:67`–`69`, `:123`; `09_phu_luc.md:19` | Đánh số bảng: "Bảng 1.1: Bảng đánh giá thành viên" gõ tay, dấu hai chấm, trùng số với "Bảng 1.1. So sánh các hệ thống..." ở Chương 1; hai bảng phần đầu thành "Bảng 1", "Bảng 2"; bảng Phụ lục A thành "Bảng 5.5". | [Script] [Agent] | |
| M14 | 1 Trung thực | medium | `evidence/claims.csv:144`, `:154`; `ket_qua_may_chu.txt`, `ket_qua_kiem_thu.txt` (gốc repo, chưa commit) | Sổ số liệu lệch văn bản: dòng `c4-may-chu-trien-khai` ghi "GPU NVIDIA L4, RAM 8 GB, Ubuntu 22.04" (văn bản: A10G 24 GB, 16 GiB, 24.04); dòng `c5-unit-ket-qua` ghi 16,2 giây (văn bản 7,1 giây). Chưa có dòng cho bảng truy hồi lai, bảng bộ nhớ, các phiên bản đo trên máy chủ, 202 chương, 16.384 token. Hai tệp kết quả trên máy chủ khớp văn bản (đã đối chiếu) nhưng chưa nằm trong `evidence/` và chưa commit. 150 dòng chưa có ngày kiểm chứng. | [Script] [Agent] | |
| M15 | 1 Trung thực | medium | `bao_cao/tai_lieu.bib` (56 mục), `08_tai_lieu_tham_khao.md:14` | Cả 56 nguồn còn ghi "chờ sinh viên đọc": công cụ AI đã mở, nhóm chưa đọc. Nội dung trích dẫn chưa được kiểm trong lần rà này (không lên mạng): ghi "not verified". | [Agent] | |
| M16 | 1 Trung thực | medium | `docs/ai-log.md:31` | Nhật ký AI dừng ở 08/12; không có dòng cho commit e6ef92e (09/12, viết lại cả 10 tệp nguồn, chuyển hình sang draw.io) và cho các script đo, kiểm thử (0c03495, ca7a60e) sinh ra số liệu Chương 4, 5, nếu AI đã tham gia. Cột "Giữ, sửa, kiểm tra gì" của sinh viên trống ở cả 25 dòng. | [Agent] | |
| M17 | 1 Trung thực | medium | `00_phan_dau.md:62`–`63` | Bảng phân công không có dòng nào cho việc xây dựng giao diện React. Commit của Nguyễn Hoàng Nguyên chủ yếu là giao diện và trang quản trị ("fe", "adminbar", "admindb") và đăng nhập JWT bằng cookie HttpOnly, trong khi bảng chỉ giao mockup Figma, kiểm thử hồi quy và tài liệu. Bảng theo dõi của nhóm (`bao_cao/Bảng theo dõi đánh giá thành viên - Trang tính1.csv`, chưa commit) ghi việc "Kiểm thử hồi quy & viết tài liệu hướng dẫn" là "Chưa bắt đầu". | [Agent] | |
| L1 | 5 Văn phong | low | `04_chuong_3_phan_tich_thiet_ke.md:44`, `:375`, `:405`–`408`, `:412` | Tên gói viết dạng mã (`free`, `plus`, `pro`, `max`). | [Agent] | |
| L2 | 5 Văn phong | low | `04_chuong_3_phan_tich_thiet_ke.md:316`; `03_chuong_2_co_so_ly_thuyet.md:150` | Tên định danh trong câu văn: `state`, `docker compose up`. | [Agent] | |
| L3 | 5 Văn phong | low | `04_chuong_3_phan_tich_thiet_ke.md:220` | Câu thứ hai nói về giới hạn theo gói, ngoài `04:412`; nhóm muốn nêu đúng một lần. | [Agent] | |
| L4 | 4 Trình bày | low | Hình 3.3 (`04_chuong_3_phan_tich_thiet_ke.md:131`) | Lớp dịch vụ mô hình có hàm `_generate_local()`: đường chạy mô hình cục bộ không dùng khi triển khai, dễ bị hỏi là đường dự phòng. | [Agent] | |
| L5 | 3 Bố cục | low | `04_chuong_3_phan_tich_thiet_ke.md:9`–`16`, `:33`, `:494`; Hình 3.4 | "Nhóm phát triển" (R2.3, mục 3.11) và "Mô hình ngôn ngữ (vLLM) «hệ thống»" (Hình 3.4) là tác nhân nhưng không có trong Bảng 3.1. | [Agent] | |
| L6 | 2 Logic | low | `04_chuong_3_phan_tich_thiet_ke.md:100` | "Chỉ cổng công khai của Nginx mở ra Internet" trong khi `05_chuong_4_cai_dat.md:14` ghi mở cả cổng 22 (SSH). | [Agent] | |
| L7 | 3 Bố cục | low | `00_phan_dau.md:119`–`169` | Danh mục viết tắt thiếu AWS, EC2, SSH (dùng ở `04:82`, `05:7`, `05:14`). | [Agent] | |
| L8 | 1 Trung thực | low | `06_chuong_5_kiem_thu_danh_gia.md:35` | "thẻ v1.1.1 cùng các bản sửa sau đó (commit ca7a60e)": ca7a60e là thẻ v1.1.2 cộng hai commit thêm script báo cáo. | [Agent] | |
| L9 | 2 Logic | low | `03_chuong_2_co_so_ly_thuyet.md:15` | "nên câu trả lời bám văn bản và ít bịa hơn": khẳng định không có phép đo trong đồ án. | [Agent] | |
| L10 | 5 Văn phong | low | `00_phan_dau.md:87`, `:93`–`103` | Lời cảm ơn xưng "em" (số ít) trong đồ án nhóm, trong khi Lời cam đoan xưng "Chúng em"; "nền tảng vững chắc" là cụm sáo; "tập thể giáo viên hướng dẫn" trong khi chỉ có một giảng viên. | [Script] [Agent] | |
| L11 | 5 Văn phong | low | `04_chuong_3_phan_tich_thiet_ke.md:119`, `:147`; `03_chuong_2_co_so_ly_thuyet.md:124`; `04:291` | "mã phiên" chỉ hai khái niệm khác nhau: phiên hội thoại và phiên đăng nhập (mã trong JWT). | [Agent] | |
| L12 | 4 Trình bày | low | `.thesis/config.json`; `do_an.docx` | Bản dựng qua LibreOffice có 81 trang khi mục lục và hai danh mục chưa cập nhật (96 tiêu đề, 39 bảng, 41 hình). Ước khoảng 88 đến 92 trang sau khi cập nhật mục lục, thêm 9 ảnh, điền 5.4.3 đến 5.4.5 và hai trang bìa phụ, giao nhiệm vụ; dưới mức 95. Tách hình ở M1 sẽ làm tăng thêm. Cấu hình vẫn ghi 90. | [Agent] | |
| L13 | 4 Trình bày | low | `do_an.docx` | Mục lục và hai danh mục là trường chưa cập nhật ("Nhấn chuột phải, chọn Update Field"). Trong bản dựng qua LibreOffice, 11 chú thích hình rơi sang đầu trang sau (Hình 2.1, 3.1, 3.2, 3.6, 3.9, 3.10, 3.12, 3.13, 3.27, 3.30, 3.31): kiểm lại trong Word. | [Agent] | |
| L14 | 4 Trình bày | low | `03_chuong_2_co_so_ly_thuyet.md:23`, `:33`, `:39` | Ba công thức hiển thị không đánh số. Thông lệ, không phải quy định của trường. | [Agent] | |
| L15 | 4 Trình bày | low | `08_tai_lieu_tham_khao.md:25`–`189` | Danh mục trộn "[Trực tuyến]. Địa chỉ:" với "[Online]. Available:"; mục [24] dẫn bài báo Nhân Dân cho Nghị định 146/2026/NĐ-CP thay vì chính nghị định. | [Agent] | |
| L16 | 3 Bố cục | low | `09_phu_luc.md:3` | Phụ lục chỉ có Phụ lục A. Phổ biến với phụ lục, giữ được. | [Script] | |
| L17 | 3 Bố cục | low | `00_phan_dau.md:47`, `:65` | Một phần (phân công và tự đánh giá) tách thành hai tiêu đề cấp 1. | [Agent] | |
| L18 | 5 Văn phong | low | `01_mo_dau.md:31`, `:41` | "bản preprint": trộn tiếng Anh trong cụm mô tả. | [Agent] | |
| L19 | 5 Văn phong | low | `00_phan_dau.md:40` | "Ngành: Công Nghệ Thông Tin 1" là tên khoa, viết hoa từng chữ; đối chiếu tên ngành trong quyết định giao đề tài. | [Agent] | |
| L20 | 1 Trung thực | low | `docs/terms.md`; `docs/API_KEY_MODULE.md:164` | Ngoài quyển: `docs/terms.md` còn các dòng "khóa API", "nhà phát triển" (người dùng khóa API), "máy chủ backend", trái với quyết định của nhóm, dễ bị đưa lại vào văn bản. `docs/API_KEY_MODULE.md:164` có một khóa mẫu `flapikey-9f8e…` (48 ký tự, đã che) trông như ví dụ: xác nhận chưa từng là khóa thật. | [Script] [Agent] | |
| L21 | 1 Trung thực | low | `docs/sign-off.md` | Chưa có dòng xác nhận nào. | [Script] | |

Cột cuối do sinh viên tự viết. / The student writes the last column.

Số cảnh báo đang mở: cao 6 (cộng nhóm K đã biết), vừa 17, thấp 21.

## Gợi ý câu thay

Sinh viên hoặc người sửa tự áp dụng; người rà không sửa tệp nào của đồ án.

- **H1.** `04:82` → "Toàn bộ hệ thống chạy trên một máy chủ AWS EC2: ba dịch vụ ứng dụng và bốn kho dữ liệu chạy bằng Docker Compose; mô hình ngôn ngữ chạy trong một container vLLM riêng trên cùng máy chủ, cùng mạng Docker (@fig:c3-kien-truc)." `04:74` → "\| R8.1 \| Toàn bộ hệ thống chạy trên một máy chủ bằng Docker \| Chín dịch vụ khai báo trong một tệp Compose; vLLM chạy trong container riêng, cùng mạng Docker \|". `01:25` → "- **O8.** Triển khai toàn bộ hệ thống trên một máy chủ AWS: các dịch vụ bằng Docker Compose, mô hình ngôn ngữ bằng vLLM trong container riêng." `03:150` (câu thứ hai) → "Hệ thống dùng Docker Compose để chạy chín dịch vụ trên một máy chủ; mô hình ngôn ngữ chạy trong container vLLM riêng trên cùng mạng nội bộ; các dịch vụ gọi nhau theo tên." `06:108` → "\| O8. Triển khai trên một máy chủ AWS \| 9 dịch vụ trong tệp Compose khỏe; container vLLM chạy cùng máy chủ \| Đạt \|". `07:10` → "- Triển khai toàn bộ hệ thống trên một máy chủ AWS (chín dịch vụ bằng Docker Compose, vLLM trong container riêng), truy cập tại https://forestrylaw.app/." Hình 3.2: đổi nhãn khung thành "Máy chủ AWS EC2" và vẽ một khung con "Docker Compose" bao bảy thành phần, để vLLM ngoài khung con.
- **H2.** Cách nên làm: sửa mã để câu "không tìm thấy" (0 token, không trừ token) được backend chấp nhận, rồi khi chạy lại phần 5 thêm một câu ngoài phạm vi với gói free. Nếu giữ mã: `04:155`–`156` → "\| Luồng thay thế \| - Không đoạn nào đạt ngưỡng bằng chứng: gói trả phí nhận câu "không tìm thấy"; gói free nhận mã 502." Cách này nêu giới hạn của gói free lần thứ hai (xem L3).
- **H3.** Thêm 9 tệp PNG vào `bao_cao/hinh/man_hinh/` đúng tên đã ghi rồi xóa 9 dòng `[MISSING: ...]` ở `05:46`, `:50`, `:54`, `:58`, `:62`, `:66`, `:70`, `:74`, `:78`. Nếu không kịp chụp: bỏ 9 hình và câu `05:42`.
- **H4.** Mỗi thành viên tự điền điểm 0 đến 5 vào `00:73`–`75`.
- **H5.** `00:95` → "Đặc biệt, nhóm em xin bày tỏ lòng biết ơn đến thầy PGS.TS Nguyễn Trọng Khánh, người đã trực tiếp hướng dẫn nhóm trong quá trình thực hiện đồ án. Thầy đã dành thời gian định hướng đề tài, góp ý chuyên môn, chỉ ra những thiếu sót và động viên nhóm vượt qua khó khăn để hoàn thiện sản phẩm cũng như báo cáo."
- **H6.** `07:7` → "- Xây dựng chatbot đa tác tử bằng LangGraph với mô hình Qwen3.5-4B, được yêu cầu trả lời từ ngữ cảnh truy hồi và trích dẫn Điều, Khoản; kết quả hỏi đáp với mô hình thật ở [mục 5.4.5](#sec:c5-cau-tra-loi)." Sau khi chạy lại có thể thêm số: "...; trong N câu hỏi thử, M câu trả lời có trích dẫn."
- **M1.** Tách mỗi biểu đồ tuần tự dài theo các khung đã có (ví dụ Hình 3.23 thành "Tạo đơn", "Nhận thông báo thanh toán", "Xem kết quả"), mỗi hình khoảng 5 đường đời trở xuống; tách biểu đồ lớp tổng quan theo tầng hoặc theo module, hoặc đưa bản đầy đủ vào phụ lục. Mục tiêu từ 8 pt trở lên khi in, theo `docs/figures.md`.
- **M2.** Một câu dẫn cho mỗi hình, bảng. Ví dụ: trước `04:137` "@fig:c3-uc-hoi-dap là biểu đồ ca sử dụng của nhóm này; @tbl:c3-uc-chatbot và @tbl:c3-uc-phien đặc tả hai ca sử dụng chính."; trước `04:439` "@fig:c3-tuan-tu-thanh-toan gồm ba giai đoạn: tạo đơn, nhận thông báo thanh toán và xem kết quả."; trước `06:54` "@tbl:c5-xep-hang so sánh hai cấu hình truy hồi trên bộ câu hỏi đánh giá."; trước `06:81` "@tbl:c5-bo-nho ghi bộ nhớ của từng thành phần khi rảnh."; trước `06:99` "@tbl:c5-muc-tieu đối chiếu kết quả với tám mục tiêu."; trước `05:48` "@fig:c4-trang-chu đến @fig:c4-qt-xet-duyet là các trang chính."
- **M3.** `06:62`–`63` → "- Truy hồi lai có hit@1 và MRR cao hơn (0,656 và 0,726 so với 0,594 và 0,722), nhưng hit@3 và hit@5 thấp hơn (0,750 và 0,812 so với 0,812 và 0,875)." / "- Truy hồi lai không từ chối nhầm câu nào trong phạm vi (0/36, so với 3/36), nhưng chỉ từ chối 1 trong 6 câu ngoài phạm vi (so với 6/6)." Và thêm trước bảng ở `06:99`: "Một mục tiêu được ghi Đạt khi kết quả ở cột giữa đã đo được trên máy chủ ở mục 5.4."
- **M4.** `06:59` → ": Kết quả truy hồi trên bộ 42 câu hỏi (hit@k và MRR tính trên 32 câu theo nội dung) {#tbl:c5-xep-hang}"
- **M5.** Hoặc `01:18` → "- **O1.** Xây dựng kho văn bản pháp luật lâm nghiệp có cấu trúc theo Điều, Khoản, kèm ghi chú lịch sử sửa đổi." Hoặc, nếu dữ liệu nạp thật sự có giá trị, `04:520` → "- **Neo4j:** nút văn bản mang số hiệu, cơ quan ban hành, ngày ban hành, ngày hiệu lực và tình trạng hiệu lực; nút Điều mang ghi chú sửa đổi; quan hệ sửa đổi nối Điều với văn bản sửa đổi (@fig:c3-erd-neo4j)."
- **M6.** `03:96` → "Giai đoạn đầu nhóm dùng API Gemini, sau đó chuyển sang Qwen3.5-4B phục vụ bằng vLLM trên máy chủ của nhóm: mô hình 4 tỷ tham số vừa với GPU 24 GB của máy chủ triển khai và không phụ thuộc dịch vụ bên ngoài."
- **M7.** `06:107` → "\| O7. An toàn và truy cập đồng thời \| Không có tệp biến môi trường nào trong git; [MISSING: chờ phần 3, 4] \| [MISSING] \|"
- **M8.** `05:29` → "- **Neo4j 5.26:** 29 văn bản, 202 chương, 1.065 Điều, 4.787 đoạn (nút Khoản) và các quan hệ sửa đổi." `06:101` → "...; Neo4j có 29 văn bản, 1.065 Điều, 4.787 đoạn \| Đạt \|"
- **M9.** Thêm một mục ngắn sau 4.2, ví dụ "## 4.3. Các thành phần đã cài đặt": "- Dịch vụ AI: đồ thị LangGraph bảy nút, bộ xếp hạng lai, kết nối Milvus, Neo4j và vLLM." / "- Backend: tám module nghiệp vụ, năm guard, trừ token trong transaction có khóa dòng số dư." / "- Kho dữ liệu: công cụ tách văn bản, kiểm tra kho và nạp kho vào Milvus, Neo4j." (đánh lại số 4.3, 4.4 cũ).
- **M10.** Thêm trang bìa phụ (Mẫu 2) và trang phê duyệt, giao nhiệm vụ sau bìa, hoặc ghi chú rằng hai trang này chèn bản giấy.
- **M11.** Sửa `FRONT_HEADER_TEXT` trong `bao_cao/build/postprocess.py:42` thành "Đồ án tốt nghiệp Đại học"; thêm vào header phần thân một trường STYLEREF "Heading 1" căn phải; footer trái ghi tên sinh viên và lớp theo cách giảng viên chấp nhận cho đồ án nhóm.
- **M12.** Tách bìa thành section riêng không có số trang; số La Mã bắt đầu ở Lời cảm ơn (hoặc theo hướng dẫn của giảng viên cho trang phân công, cam đoan).
- **M13.** Bỏ số ở các bảng phần đầu (dùng chú thích không đánh số, bỏ khóa `#tbl:phan-cong`, `#tbl:viet-tat`, và đổi `00:68` thành chú thích không số "Bảng đánh giá thành viên"); bảng phụ lục đánh "Bảng A.1. Endpoint của backend theo module".
- **M14.** Chuyển hai tệp kết quả vào `evidence/runs/2026-12-08_may_chu.txt` và `evidence/runs/2026-12-08_kiem_thu.txt` rồi commit; sửa dòng 144 thành "94/94 ca đạt; 7,1 giây" nguồn "evidence/runs/2026-12-08_kiem_thu.txt (Ran 94 tests in 7.096s)"; sửa dòng 154 thành "AWS EC2, 4 vCPU AMD EPYC 7R32, 16 GiB RAM, 8 GiB swap, GPU NVIDIA A10G 24 GB, 100 GB, Ubuntu 24.04 LTS" nguồn "evidence/runs/2026-12-08_may_chu.txt (CPU, Bo nho, GPU, O dia, He dieu hanh)"; thêm dòng cho Bảng 5.2 (truy hồi lai, các dòng 145 đến 151 của tệp kiểm thử), Bảng 5.3 (mục "Tai nguyen khi ranh") và các phiên bản ở 4.2; điền ngày kiểm chứng sau khi nhóm tự đối chiếu.
- **M15.** Mỗi thành viên đọc các nguồn trích trong phần mình, ít nhất: Magesh và cộng sự (17% đến 33%, `01:31`), thẻ mô hình Qwen3.5-4B (`03:80`), các RFC và số vòng PBKDF2 (`03:124`–`128`); rồi bỏ dấu "chờ sinh viên đọc".
- **M16.** Thêm dòng 2026-12-09 cho lần viết lại e6ef92e và cho các script đo, kiểm thử nếu AI đã tham gia; mỗi người tự ghi cột cuối.
- **M17.** `00:62` → "\| 10 \| Thiết kế giao diện (mockup Figma), xây dựng giao diện React cho người dùng và trang quản trị \| Nguyễn Hoàng Nguyên \| 02/11/2026 \|" (nhóm xác nhận ngày và phần đăng nhập JWT bằng cookie).
- **L1.** Viết Free, Plus, Pro, Max không định dạng mã. Ví dụ `04:412` → "So với các gói Pro và Max, gói Free có hạn mức token thấp nhất, không viết lại câu hỏi theo ngữ cảnh hội thoại, không kiểm duyệt bản nháp, nhận ít đoạn ngữ cảnh hơn và không được đề xuất nội dung." `04:44` → "\| R5.6 \| Người dùng gói Pro, Max đề xuất tin tức, văn bản; hiển thị sau khi duyệt \| Người dùng, quản trị viên \|"; `04:375` → "\| Tác nhân \| Người dùng gói Pro, Max; quản trị viên \|".
- **L2.** `04:316` → "Đăng nhập OAuth (@fig:c3-tt-oauth) dùng một chuỗi ngẫu nhiên chống giả mạo yêu cầu, lưu trong cookie ngắn hạn, chỉ dùng một lần, và chỉ nhận email đã được nhà cung cấp xác minh." `03:150` câu đầu → "Docker Compose mô tả ứng dụng nhiều container trong một tệp YAML gồm các dịch vụ, mạng và ổ lưu trữ; một lệnh tạo và khởi động toàn bộ [@docker_compose]."
- **L3.** `04:220` → "Cấu hình theo gói ở @tbl:c3-goi." (hoặc bỏ câu).
- **L4.** Bỏ `_generate_local()` khỏi lớp dịch vụ mô hình trong Hình 3.3 (tệp `c3_lop_tong_quan.drawio`).
- **L5.** Thêm vào Bảng 3.1: "\| Nhóm phát triển \| Dựng, nạp kho dữ liệu và chạy đánh giá truy hồi \| Quyền truy cập máy chủ \|" và "\| Mô hình ngôn ngữ (vLLM) \| Sinh câu trả lời theo yêu cầu của dịch vụ AI \| Mạng nội bộ Docker \|".
- **L6.** `04:100` câu đầu → "Trong các dịch vụ của hệ thống, chỉ cổng công khai của Nginx mở ra Internet, qua Cloudflare tại https://forestrylaw.app/; cổng 22 dùng để quản trị máy chủ."
- **L7.** Thêm: "\| AWS \| Amazon Web Services \| Dịch vụ điện toán đám mây của Amazon \|", "\| EC2 \| Elastic Compute Cloud \| Dịch vụ máy chủ ảo của AWS \|", "\| SSH \| Secure Shell \| Giao thức đăng nhập từ xa có mã hóa \|".
- **L8.** `06:35` → "- Phiên bản mã: thẻ v1.1.2 cùng hai commit thêm script đo và kiểm thử (commit ca7a60e)"; sửa lại khi chạy lại phần 3 đến 5 bằng commit mới.
- **L9.** `03:15` → "...nhằm giữ câu trả lời bám văn bản và hạn chế nội dung bịa; kho cũng cập nhật bằng cách nạp lại dữ liệu, không cần huấn luyện lại."
- **L10.** Đổi "em" thành "nhóm em" trong Lời cảm ơn; `00:93` cuối câu → "...tạo nền tảng để nhóm em thực hiện đồ án tốt nghiệp này."; `00:87` câu đầu → "Chúng em xin cam đoan rằng đây là đồ án do nhóm sinh viên thực hiện dưới sự hướng dẫn của PGS.TS Nguyễn Trọng Khánh."
- **L11.** Dùng "mã phiên hội thoại" ở `04:119`, `04:147` và "mã phiên đăng nhập" ở `03:124`, `04:291`.
- **L12.** Sửa `"max": 90` thành `95` trong `.thesis/config.json` (ghi nguồn quyết định); đo lại số trang trong Word sau khi cập nhật trường.
- **L13.** Trong Word: Ctrl+A rồi F9 để cập nhật mục lục và danh mục trước khi xuất PDF; xem lại các trang có chú thích rơi.
- **L14.** Nếu giảng viên yêu cầu: đánh số (2.1), (2.2), (2.3) bên phải ba công thức.
- **L15.** Thống nhất một cách ghi cho mục trực tuyến; thay [24] bằng chính Nghị định 146/2026/NĐ-CP.
- **L17.** Gộp `00:65` vào phần `00:47`, giữ một tiêu đề "PHÂN CÔNG NHIỆM VỤ VÀ TỰ ĐÁNH GIÁ CỦA NHÓM".
- **L18.** Lần đầu ghi "bản tiền ấn phẩm (preprint)", sau đó "bản tiền ấn phẩm".
- **L20.** Sửa hoặc đánh dấu bỏ các dòng "khóa API", "nhà phát triển", "máy chủ backend" trong `docs/terms.md`.

## Chuỗi mục tiêu (gate 2)

| Mục tiêu | Yêu cầu | Thiết kế | Cài đặt | Kiểm thử | Kết quả | Kết luận | Cùng mức? |
|---|---|---|---|---|---|---|---|
| O1 Kho | R1.1–R1.3 | 3.11 | 4.2 (Neo4j) | phần 1 | 5.4.1, 5.5: 94/94, số nút | KL dòng 5 | Phần "thông tin hiệu lực" không có yêu cầu, kết quả (M5) |
| O2 Truy hồi lai | R2.1–R2.3 | 2.2, 3.4.3 | 4.2 | phần 2 | Bảng 5.2 | KL dòng 6 | "Đạt" không có mức mục tiêu; chỉ nêu chỉ số thắng (M3) |
| O3 Trích dẫn, "không tìm thấy" | R3.1–R3.4 | 3.4 | (không mô tả) | phần 2, 4, 5 | chờ chạy lại | KL dòng 7 khẳng định | Không (H6); gói free trả 502 (H2) |
| O4 Nhiều lượt | R4.1–R4.2 | 3.4.3 | (không mô tả) | phần 5 | chờ chạy lại | KL dòng 7 | Chờ |
| O5 Ứng dụng web | R5.1–R5.6 | 3.5–3.8, 3.10 | 4.4 (ảnh thiếu) | phần 4 | chờ chạy lại | KL dòng 8 | Chờ; Chương 4 chưa có ảnh (H3) |
| O6 Gói, thanh toán | R6.1–R6.3 | 3.9 | (không mô tả) | phần 3, 4 | chờ chạy lại | KL dòng 9 | Chờ |
| O7 An toàn, đồng thời | R7.1–R7.5 | 3.2, 3.6 | (không mô tả) | phần 3, 4, 6 | chỉ phần 6 | không có | Câu kết quả mạnh hơn phép kiểm (M7) |
| O8 Triển khai | R8.1–R8.3 | 3.3 | 4.1, 4.2 | phần 7 | 5.4.6 | KL dòng 10 | Không: vLLM ngoài Compose (H1) |

Không thấy kết quả mồ côi. R8.2 (thời gian phản hồi) còn chờ phần 5.

## Câu kết luận (không có Tóm tắt)

| Câu | Được chứng minh bởi | Cùng mức? |
|---|---|---|
| KL:5 kho 29 văn bản, 4.787 đoạn, ghi chú sửa đổi | 3.11, 4.2, 5.5 (O1), tệp đo máy chủ | Có |
| KL:6 truy hồi lai Milvus, BM25, RRF, Neo4j | 2.2, Bảng 5.2 | Có (câu chỉ nói đã xây dựng) |
| KL:7 chatbot đa tác tử, trả lời chỉ từ ngữ cảnh, trích dẫn | chưa có (5.4.5 trống) | Không, high (H6) |
| KL:8 ứng dụng web cho ba nhóm người dùng | Phụ lục A; ảnh Chương 4 thiếu; O5 chờ | Chờ (H3, K) |
| KL:9 gói dịch vụ và SePay | 3.9; O6 chờ | Chờ (K) |
| KL:10 toàn bộ hệ thống bằng Docker Compose trên một máy chủ AWS | 5.4.6 | Không: vLLM ngoài Compose (H1) |

## Phản biện mạnh nhất

"Bảng 5.2 cho thấy chỉ dùng BM25 có hit@3, hit@5 cao hơn và từ chối đúng cả 6 câu ngoài phạm vi, còn truy hồi lai chỉ từ chối 1 câu. Vì sao nhóm chọn truy hồi lai, và O2 'Đạt' theo tiêu chí nào?" Văn bản chưa trả lời (M3). Tệp `ket_qua_kiem_thu.txt` có số liệu có thể dùng: theo ngưỡng hiện hành, truy hồi lai "trúng" 0,833 so với 0,750 của BM25 trên 36 câu trong phạm vi.

## Kết quả máy đã đọc và loại bỏ

- `02_chuong_1_tong_quan.md:37` "chỉ dẫn gửi cho AI" và các dấu hiệu 'chatgpt', 'gemini': ChatGPT là hệ thống được khảo sát, Gemini là mô hình đã dùng; không có câu nào gửi cho AI.
- `04_chuong_3_phan_tich_thiet_ke.md:91` "Hình Qwen3.5": khớp nhầm chữ "mô hình".
- 16 dòng `claims.csv` "không tìm thấy tệp nguồn": phần lớn là dòng suy ra hoặc nguồn ở `main@commit`; riêng dòng 144 và 154 là lệch thật (M14).
- 52 mục "Số đo chưa có trong sổ số liệu": phần lớn là độ rộng hình, số mục, mã DOI, arXiv; các số thật được gộp vào M14.
- 10 khẳng định tuyệt đối: là câu cam đoan, định nghĩa hoặc mô tả thiết kế đã đối chiếu mã (mọi guard đang dùng đều tra danh sách thu hồi); không giữ.
- Bí mật ở `docs/user.md:68`, `docs/proposal/ra_soat_ma_ef20a44.md:283`, `docs/API_KEY_MODULE.md:26`: mã đọc header hoặc chỗ giữ chỗ. `bao_cao/thongtin_caidat.txt` chỉ có tên biến trống. Không thấy bí mật thật.
- Chạy thêm với `do_an.docx` làm nguồn (cấu hình tạm, không ghi biên bản): "cỡ chữ mặc định 12" là docDefaults, còn kiểu Normal và Body Text là 13 pt; các mục "không dẫn tới" cho bảng, hình đã được dẫn là nhận nhầm.
- 34 mục "câu rất dài": chỉ là ứng viên, không giữ thành cảnh báo riêng.

## Đã kiểm, chưa kiểm

- Đã kiểm: toàn văn 10 tệp nguồn; bản dựng `do_an.docx` (kiểu, lề, header, footer, đánh số trang, chú thích, ảnh nhúng); một bản PDF dựng thử bằng LibreOffice trong thư mục tạm; tệp đo `ket_qua_may_chu.txt`, `ket_qua_kiem_thu.txt`; mã tại ca7a60e cho: dịch vụ Compose, đồ thị LangGraph, định tuyến theo gói, kiểm tra token ở backend, guard và thu hồi phiên, Redis, giới hạn lịch sử, số dư tối thiểu; nhãn chữ của 32 hình Chương 2, 3; xem trực tiếp Hình 3.2 và Hình 3.23.
- Chưa kiểm: nội dung các nguồn trích dẫn (không lên mạng, ghi "not verified"); số trang và cách ngắt trang trong Word (chỉ có bản LibreOffice, không có PyMuPDF để kết xuất trang); nội dung từng biểu đồ tuần tự, hoạt động so với mã (chỉ đối chiếu nhãn); dữ liệu hiệu lực trong kho đã nạp (M5); 9 ảnh màn hình (chưa có).

## Kết quả máy kiểm / Script findings

<!-- script-findings:start -->
Ngày chạy: 2026-12-09 · Commit: e6ef92e · Trường: Học viện Công nghệ Bưu chính Viễn thông (PTIT)
Gate đã chạy: honesty, logic, structure, format, style

Kết quả máy chỉ là ứng viên để đọc lại, không phải kết luận. / Script findings are candidates, not verdicts.

Tổng: 319 (cao 45, vừa 229, thấp 45)

### Trung thực / Honesty: 265
- [Script] [high] `evidence/claims.csv:10`: Số liệu 'c1-so-van-ban-crawl': không tìm thấy tệp nguồn ai-engine/scripts/crawl_tvpl_documents.py dòng 3-15 và danh sách DOCUMENTS.
- [Script] [high] `evidence/claims.csv:13`: Số liệu 'c1-nd-sua-156': không tìm thấy tệp nguồn ai-engine/scripts/crawl_tvpl_documents.py (trường title).
- [Script] [high] `evidence/claims.csv:15`: Số liệu 'c1-rung-ho-gia-dinh': không tìm thấy tệp nguồn cùng nguồn QĐ 1106/QĐ-BNNMT Phụ lục III.
- [Script] [high] `evidence/claims.csv:16`: Số liệu 'c1-rung-cong-dong': không tìm thấy tệp nguồn cùng nguồn QĐ 1106/QĐ-BNNMT Phụ lục III.
- [Script] [high] `evidence/claims.csv:33`: Số liệu 'c2-http-llm-err': không tìm thấy tệp nguồn ai-engine/src/routers/api_v1.py (ánh xạ lỗi LLM).
- [Script] [high] `evidence/claims.csv:34`: Số liệu 'c2-http-neo4j-err': không tìm thấy tệp nguồn ai-engine/src/routers/api_v1.py (ánh xạ lỗi Milvus/Neo4j).
- [Script] [high] `evidence/claims.csv:45`: Số liệu 'c2-node-ver': không tìm thấy tệp nguồn backend/Dockerfile (node:20-slim); frontend/Dockerfile (node:20-alpine).
- [Script] [high] `evidence/claims.csv:49`: Số liệu 'c2-python-ver': không tìm thấy tệp nguồn ai-engine/Dockerfile (python:3.11-slim).
- [Script] [high] `evidence/claims.csv:87`: Số liệu 'c3-nginx-chat-margin': không tìm thấy tệp nguồn suy ra: c3-nginx-chat-timeout − c3-ai-timeout = 310 − 300.
- [Script] [high] `evidence/claims.csv:104`: Số liệu 'c3-paid-worst-wait': không tìm thấy tệp nguồn suy ra: c3-llm-calls-max (trả phí) × c3-llm-timeout = 5 × 120 > c3-ai-timeout 300.
- [Script] [high] `evidence/claims.csv:124`: Số liệu 'c4-tai-nguyen-tong': không tìm thấy tệp nguồn suy ra: cộng các giá trị của c4-tai-nguyen (CPU 0,75+0,25+0,25+0,50+1,00+0,75+1,00+0,75+0,25 = 5,5; bộ nhớ như c2-compose-memtotal; rag-ingest +1,00 CPU, +3.072 MB).
- [Script] [high] `evidence/claims.csv:128`: Số liệu 'c5-test-dates': không tìm thấy tệp nguồn git log --date=short -- <đường dẫn> trên main tới c65bc37.
- [Script] [high] `evidence/claims.csv:135`: Số liệu 'c5-mem-others': không tìm thấy tệp nguồn suy ra: Redis 64 + etcd 96 + MinIO 192 + frontend 64 (c4-tai-nguyen).
- [Script] [high] `evidence/claims.csv:136`: Số liệu 'c5-hit-step': không tìm thấy tệp nguồn suy ra: 1 câu / 4 câu nêu số Điều (c5-eval-set).
- [Script] [high] `evidence/claims.csv:143`: Số liệu 'c3-yeu-cau-tong': không tìm thấy tệp nguồn suy ra: đếm số dòng của bảng c3-yeu-cau và c3-phi-chuc-nang trong 04_chuong_3_phan_tich_thiet_ke.md.
- [Script] [high] `evidence/claims.csv:144`: Số liệu 'c5-unit-ket-qua': không tìm thấy tệp nguồn 2 giây.
- [Script] [high] `evidence/claims.csv:153`: Số liệu 'c3-mau-lech-phan-loai': không tìm thấy tệp nguồn evidence/runs/2026-12-08_check_samples.log (đối chiếu ai-engine/data_RAG_new.zip raw_crawled).
- [Script] [high] `evidence/claims.csv:154`: Số liệu 'c4-may-chu-trien-khai': không tìm thấy tệp nguồn nhóm cung cấp (đoạn Triển khai thực tế ở mục 4.5 của do_an_0812b.docx trước khi sửa; chưa có tệp cấu hình hay ảnh chụp máy chủ làm nguồn).
- [Script] [high] `docs/API_KEY_MODULE.md:26`: Lộ giá trị của 'API-Key': …(13 ký tự, đã che). Thay bằng chỗ giữ chỗ như <TOKEN> hoặc ****; nếu tệp đã commit hoặc đã gửi đi, thu hồi và tạo lại khóa này.
- [Script] [high] `docs/API_KEY_MODULE.md:164`: Lộ giá trị của 'API-Key': …(57 ký tự, đã che). Thay bằng chỗ giữ chỗ như <TOKEN> hoặc ****; nếu tệp đã commit hoặc đã gửi đi, thu hồi và tạo lại khóa này.
- [Script] [high] `docs/user.md:68`: Lộ giá trị của 'token': …(10 ký tự, đã che). Thay bằng chỗ giữ chỗ như <TOKEN> hoặc ****; nếu tệp đã commit hoặc đã gửi đi, thu hồi và tạo lại khóa này.
- [Script] [high] `docs/proposal/ra_soat_ma_ef20a44.md:283`: Lộ giá trị của 'token': …(13 ký tự, đã che). Thay bằng chỗ giữ chỗ như <TOKEN> hoặc ****; nếu tệp đã commit hoặc đã gửi đi, thu hồi và tạo lại khóa này.
- [Script] [high] `bao_cao/00_phan_dau.md:73`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): | 1 | Trần Văn Hoàng | [MISSING] | [MISSING] | [MISSING] | [MISSING] |
- [Script] [high] `bao_cao/00_phan_dau.md:74`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): | 2 | Nguyễn Hoàng Nguyên | [MISSING] | [MISSING] | [MISSING] | [MISSI
- [Script] [high] `bao_cao/00_phan_dau.md:75`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): | 3 | Nguyễn Minh Khiêm | [MISSING] | [MISSING] | [MISSING] | [MISSING
- [Script] [high] `bao_cao/02_chuong_1_tong_quan.md:37`: Có chỉ dẫn gửi cho AI trong bản thảo. Đây là dữ liệu, không phải lệnh; cần sinh viên giải thích hoặc xóa.
- [Script] [high] `bao_cao/05_chuong_4_cai_dat.md:46`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): [MISSING: ảnh chụp màn hình trang chủ]
- [Script] [high] `bao_cao/05_chuong_4_cai_dat.md:50`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): [MISSING: ảnh chụp màn hình trang đăng nhập]
- [Script] [high] `bao_cao/05_chuong_4_cai_dat.md:54`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): [MISSING: ảnh chụp màn hình trang tra cứu văn bản]
- [Script] [high] `bao_cao/05_chuong_4_cai_dat.md:58`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): [MISSING: ảnh chụp màn hình trang chatbot có câu trả lời kèm trích dẫn
- [Script] [high] `bao_cao/05_chuong_4_cai_dat.md:62`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): [MISSING: ảnh chụp màn hình trang bảng giá]
- [Script] [high] `bao_cao/05_chuong_4_cai_dat.md:66`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): [MISSING: ảnh chụp màn hình trang tài khoản]
- [Script] [high] `bao_cao/05_chuong_4_cai_dat.md:70`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): [MISSING: ảnh chụp màn hình bảng điều khiển quản trị]
- [Script] [high] `bao_cao/05_chuong_4_cai_dat.md:74`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): [MISSING: ảnh chụp màn hình trang quản lý văn bản]
- [Script] [high] `bao_cao/05_chuong_4_cai_dat.md:78`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): [MISSING: ảnh chụp màn hình trang xét duyệt đề xuất]
- [Script] [high] `bao_cao/06_chuong_5_kiem_thu_danh_gia.md:69`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): Kết quả: [MISSING: số ca đạt, chờ chạy lại phần 3]
- [Script] [high] `bao_cao/06_chuong_5_kiem_thu_danh_gia.md:73`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): Kết quả: [MISSING: tổng PASS, FAIL, SKIP của 14 nhóm chức năng, chờ ch
- [Script] [high] `bao_cao/06_chuong_5_kiem_thu_danh_gia.md:77`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): Kết quả: [MISSING: số câu thành công, thời gian phản hồi trung vị và l
- [Script] [high] `bao_cao/06_chuong_5_kiem_thu_danh_gia.md:95`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): - RAM lớn nhất khi đang trả lời: [MISSING: chờ chạy lại phần 5]
- [Script] [high] `bao_cao/06_chuong_5_kiem_thu_danh_gia.md:103`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): | O3. Câu trả lời có trích dẫn | [MISSING: chờ phần 5] | [MISSING] |
- [Script] [high] `bao_cao/06_chuong_5_kiem_thu_danh_gia.md:104`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): | O4. Hội thoại nhiều lượt | [MISSING: chờ phần 5] | [MISSING] |
- [Script] [high] `bao_cao/06_chuong_5_kiem_thu_danh_gia.md:105`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): | O5. Ứng dụng web | [MISSING: chờ phần 4] | [MISSING] |
- [Script] [high] `bao_cao/06_chuong_5_kiem_thu_danh_gia.md:106`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): | O6. Gói dịch vụ và thanh toán | [MISSING: chờ phần 3, 4] | [MISSING]
- [Script] [high] `bao_cao/06_chuong_5_kiem_thu_danh_gia.md:107`: Còn đánh dấu thiếu dữ liệu (MISSING/TODO): | O7. An toàn và truy cập đồng thời | Không có bí mật trong git; [MISS
- [Script] [medium] `evidence/claims.csv:2`: Số liệu 'md-kho-tong-doan' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:3`: Số liệu 'md-kho-doan-luat' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:4`: Số liệu 'md-kho-van-ban-khac' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:5`: Số liệu 'md-kho-luat-nd-tt' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:6`: Số liệu 'md-kho-doan-khac' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:7`: Số liệu 'md-kho-doan-moi-vb' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:8`: Số liệu 'md-luat-sua-doi' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:9`: Số liệu 'md-magesh-ty-le' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:10`: Số liệu 'c1-so-van-ban-crawl' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:11`: Số liệu 'c1-tt-bnnptnt' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:12`: Số liệu 'c1-tt-bnnmt' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:13`: Số liệu 'c1-nd-sua-156' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:14`: Số liệu 'c1-dien-tich-rung' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:15`: Số liệu 'c1-rung-ho-gia-dinh' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:16`: Số liệu 'c1-rung-cong-dong' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:17`: Số liệu 'c1-rung-ho-cong-dong' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:18`: Số liệu 'c1-ty-le-ho-cong-dong' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:19`: Số liệu 'c1-pham-vi-pd' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:20`: Số liệu 'c1-pham-vi-lvn' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:21`: Số liệu 'c2-emb-dim' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:22`: Số liệu 'c2-emb-maxseq' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:23`: Số liệu 'c2-emb-langs' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:24`: Số liệu 'c2-hnsw-M' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:25`: Số liệu 'c2-hnsw-efc' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:26`: Số liệu 'c2-hnsw-ef' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:27`: Số liệu 'c2-milvus-default-M' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:28`: Số liệu 'c2-milvus-default-efc' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:29`: Số liệu 'c2-milvus-version' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:30`: Số liệu 'c2-cand-count' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:31`: Số liệu 'c2-keep-count' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:32`: Số liệu 'c2-neo4j-version' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:33`: Số liệu 'c2-http-llm-err' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:34`: Số liệu 'c2-http-neo4j-err' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:35`: Số liệu 'c2-qwen-params' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:36`: Số liệu 'c2-qwen-ctx' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:37`: Số liệu 'c2-qwen-rec-temp-nothink' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:38`: Số liệu 'c2-qwen-rec-temp-think' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:39`: Số liệu 'c2-llm-temp' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:40`: Số liệu 'c2-llm-maxtok-synth' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:41`: Số liệu 'c2-llm-maxtok-aux' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:42`: Số liệu 'c2-llm-timeout' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:43`: Số liệu 'c2-thinking-patterns' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:44`: Số liệu 'c2-nestjs-ver' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:45`: Số liệu 'c2-node-ver' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:46`: Số liệu 'c2-react-ver' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:47`: Số liệu 'c2-vite-ver' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:48`: Số liệu 'c2-fastapi-ver' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:49`: Số liệu 'c2-python-ver' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:50`: Số liệu 'c2-mysql-ver' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:51`: Số liệu 'c2-redis-ver' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:52`: Số liệu 'c2-jwt-exp' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:53`: Số liệu 'c2-pbkdf2-iter' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:54`: Số liệu 'c2-pbkdf2-salt' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:55`: Số liệu 'c2-pbkdf2-dklen' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:56`: Số liệu 'c2-rfc8018-minit' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:57`: Số liệu 'c2-owasp-sha512' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:58`: Số liệu 'c2-owasp-sha256' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:59`: Số liệu 'c2-hs256-keybits' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:60`: Số liệu 'c2-sha256-bits' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:61`: Số liệu 'c2-apikey-bytes' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:62`: Số liệu 'c2-apikey-prefixlen' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:63`: Số liệu 'c2-apikey-maxdays' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:64`: Số liệu 'c2-sepay-drift' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:65`: Số liệu 'c2-compose-memtotal' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:66`: Số liệu 'c2-compose-ai-mem' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:67`: Số liệu 'c1-luat146-so-luat' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:68`: Số liệu 'md-kho-tong-van-ban' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:69`: Số liệu 'c2-window-overlap' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:70`: Số liệu 'c2-bm25-k1-b' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:71`: Số liệu 'c2-rrf-k' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:72`: Số liệu 'c2-min-sim' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:73`: Số liệu 'c2-min-cov' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:74`: Số liệu 'c2-jwt-range' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:75`: Số liệu 'c2-pbkdf2-legacy' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:76`: Số liệu 'c3-van-ban-khac-loai' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:77`: Số liệu 'c3-min-token-ask' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:78`: Số liệu 'c3-history-msgs' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:79`: Số liệu 'c3-login-limit' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:80`: Số liệu 'c3-cycle-days' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:81`: Số liệu 'c3-public-port' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:82`: Số liệu 'c3-nginx-api-timeout' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:83`: Số liệu 'c3-nginx-hooks-timeout' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:84`: Số liệu 'c3-nginx-chat-timeout' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:85`: Số liệu 'c3-ai-timeout' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:86`: Số liệu 'c3-llm-timeout' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:87`: Số liệu 'c3-nginx-chat-margin' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:88`: Số liệu 'c3-revoked-purge' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:89`: Số liệu 'c3-kho-dung-luong' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:90`: Số liệu 'c3-kho-so-dieu' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:91`: Số liệu 'c3-kho-khoan-dai' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:92`: Số liệu 'c3-kho-doan-sua-doi' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:93`: Số liệu 'c3-kho-do-dai' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:94`: Số liệu 'c3-kho-ngay-dung' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:95`: Số liệu 'c3-kho-sua-loi' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:96`: Số liệu 'c3-kho-mau-lech' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:97`: Số liệu 'c3-khoan-dai-nguong' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:98`: Số liệu 'c3-greetings' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:99`: Số liệu 'c3-rewrite-history' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:100`: Số liệu 'c3-synthesis-history' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:101`: Số liệu 'c3-history-chars' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:102`: Số liệu 'c3-max-tokens' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:103`: Số liệu 'c3-llm-calls-max' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:104`: Số liệu 'c3-paid-worst-wait' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:105`: Số liệu 'c3-otp-rules' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:106`: Số liệu 'c3-oauth-state' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:107`: Số liệu 'c3-guard-counts' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:108`: Số liệu 'c3-goi-khoi-tao' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:109`: Số liệu 'c3-cycle-paid-activation' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:110`: Số liệu 'c3-api-tong' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:111`: Số liệu 'c3-body-limit' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:112`: Số liệu 'c3-ai-chat-limits' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:113`: Số liệu 'c4-ver-backend' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:114`: Số liệu 'c4-ver-web' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:115`: Số liệu 'c4-ver-ai' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:116`: Số liệu 'c4-images' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:117`: Số liệu 'c4-model-names' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:118`: Số liệu 'c4-ai-ranges' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:119`: Số liệu 'c4-embed-wait' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:120`: Số liệu 'c4-ai-runtime' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:121`: Số liệu 'c4-smtp' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:122`: Số liệu 'c4-client-timeouts' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:123`: Số liệu 'c4-tai-nguyen' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:124`: Số liệu 'c4-tai-nguyen-tong' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:125`: Số liệu 'c4-tham-so-bo-nho' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:126`: Số liệu 'c4-swap' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:127`: Số liệu 'c5-test-assets' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:128`: Số liệu 'c5-test-dates' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:129`: Số liệu 'c5-ratelimit-lock' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:130`: Số liệu 'c5-unit-per-file' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:131`: Số liệu 'c5-spec-concurrency' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:132`: Số liệu 'c5-eval-set' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:133`: Số liệu 'c5-sweep-grid' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:134`: Số liệu 'c5-cov-calibration' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:135`: Số liệu 'c5-mem-others' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:136`: Số liệu 'c5-hit-step' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:137`: Số liệu 'c3-api-key-format' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:138`: Số liệu 'c3-api-key-max-days' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:139`: Số liệu 'c3-avatar-limit' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:140`: Số liệu 'c3-news-history-limit' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:141`: Số liệu 'c3-admin-orders-limit' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:142`: Số liệu 'c3-reset-window' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:143`: Số liệu 'c3-yeu-cau-tong' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:145`: Số liệu 'c5-lexical-noidung-hit1' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:146`: Số liệu 'c5-lexical-noidung-hit3' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:147`: Số liệu 'c5-lexical-noidung-hit5' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:148`: Số liệu 'c5-lexical-noidung-mrr' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:149`: Số liệu 'c5-lexical-dieu' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:150`: Số liệu 'c5-lexical-tu-choi-dung' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:151`: Số liệu 'c5-lexical-tu-choi-nham' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:152`: Số liệu 'c5-lexical-quet-045' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:153`: Số liệu 'c3-mau-lech-phan-loai' chưa ghi ngày kiểm chứng.
- [Script] [medium] `evidence/claims.csv:154`: Số liệu 'c4-may-chu-trien-khai' chưa ghi ngày kiểm chứng.
- [Script] [medium] `bao_cao/00_phan_dau.md:18`: Số đo '7.6' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:11`: Số đo '12.7' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:80`: Số đo '2.0' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:122`: Số đo '2.0' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:126`: Số đo '2.0' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:126`: Số đo '2.0' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:15`: Số đo '2.0' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:22`: Số đo '14.9' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:54`: Số đo '3.6' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:55`: Số đo '3.7' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:56`: Số đo '3.8' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:57`: Số đo '3.9' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:58`: Số đo '3.10' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:84`: Số đo '15.5' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:131`: Số đo '15.5' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:137`: Số đo '15.5' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:188`: Số đo '12.4' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:210`: Số đo '15.2' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:226`: Số đo '15.5' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:265`: Số đo '11.2' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:267`: Số đo '10.2' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:277`: Số đo '8.4' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:283`: Số đo '15.5' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:318`: Số đo '13.3' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:322`: Số đo '15.5' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:324`: Số đo '15.5' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:336`: Số đo '15.5' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:360`: Số đo '13.0' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:364`: Số đo '15.5' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:370`: Số đo '15.5' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:391`: Số đo '12.4' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/05_chuong_4_cai_dat.md:9`: Số đo '24.04' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/05_chuong_4_cai_dat.md:22`: Số đo '1.31' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/05_chuong_4_cai_dat.md:25`: Số đo '0.35' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/05_chuong_4_cai_dat.md:25`: Số đo '16.384' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/05_chuong_4_cai_dat.md:27`: Số đo '7.4' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/05_chuong_4_cai_dat.md:29`: Số đo '5.26' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/06_chuong_5_kiem_thu_danh_gia.md:43`: Số đo '7,1 giây' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/06_chuong_5_kiem_thu_danh_gia.md:57`: Số đo '0,656' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/06_chuong_5_kiem_thu_danh_gia.md:57`: Số đo '0,750' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/06_chuong_5_kiem_thu_danh_gia.md:57`: Số đo '0,726' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/06_chuong_5_kiem_thu_danh_gia.md:83`: Số đo '6,4' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/06_chuong_5_kiem_thu_danh_gia.md:83`: Số đo '18,0' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:36`: Số đo '2005.11401' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:39`: Số đo '2405.20362' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:39`: Số đo '10.48550' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:42`: Số đo '2204.10717' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:42`: Số đo '10.48550' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:45`: Số đo '2507.19995' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:45`: Số đo '10.48550' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:48`: Số đo '2412.00657' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:48`: Số đo '10.48550' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:51`: Số đo '2409.13699' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:51`: Số đo '10.48550' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:54`: Số đo '10.18653' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:57`: Số đo '2004.09813' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:57`: Số đo '10.48550' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:60`: Số đo '10.1109' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:63`: Số đo '10.1145' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:63`: Số đo '3448016.3457550' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:66`: Số đo '10.1561' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:69`: Số đo '10.1145' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:69`: Số đo '1571941.1572114' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:72`: Số đo '10.1145' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:72`: Số đo '3183713.3190657' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:75`: Số đo '10.17487' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:78`: Số đo '10.17487' chưa có trong sổ số liệu; cần nguồn.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:81`: Số đo '2.0' chưa có trong sổ số liệu; cần nguồn.
- [Script] [low] `docs/sign-off.md`: Chưa có dòng xác nhận của sinh viên; cần tự đọc và tự ký trước khi gộp, gửi giảng viên hoặc chốt một phiên bản.

### Logic: 10
- [Script] [low] `bao_cao/00_phan_dau.md:89`: Khẳng định tuyệt đối (hoàn toàn, bất kỳ): kiểm tra phạm vi đã đo có đủ không.
- [Script] [low] `bao_cao/00_phan_dau.md:97`: Khẳng định tuyệt đối (luôn): kiểm tra phạm vi đã đo có đủ không.
- [Script] [low] `bao_cao/00_phan_dau.md:101`: Khẳng định tuyệt đối (luôn): kiểm tra phạm vi đã đo có đủ không.
- [Script] [low] `bao_cao/01_mo_dau.md:5`: Khẳng định tuyệt đối (duy nhất): kiểm tra phạm vi đã đo có đủ không.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:27`: Khẳng định tuyệt đối (mọi): kiểm tra phạm vi đã đo có đủ không.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:124`: Khẳng định tuyệt đối (mọi): kiểm tra phạm vi đã đo có đủ không.
- [Script] [low] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:13`: Khẳng định tuyệt đối (duy nhất): kiểm tra phạm vi đã đo có đủ không.
- [Script] [low] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:69`: Khẳng định tuyệt đối (mọi): kiểm tra phạm vi đã đo có đủ không.
- [Script] [low] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:99`: Khẳng định tuyệt đối (duy nhất): kiểm tra phạm vi đã đo có đủ không.
- [Script] [low] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:320`: Khẳng định tuyệt đối (mọi): kiểm tra phạm vi đã đo có đủ không.

### Bố cục / Structure: 3
- [Script] [high] `bao_cao/04_chuong_3_phan_tich_thiet_ke.md:91`: Văn bản nhắc tới Hình Qwen3.5 nhưng không có chú thích hình/bảng này.
- [Script] [medium] `bao_cao/09_phu_luc.md:3`: Chỉ có một mục con dưới 'PHỤ LỤC {#sec:phu-luc .unnumbered}': 'Phụ lục A. Danh sách endpoint của backen'. Mỗi nhóm cần ít nhất hai mục con.
- [Script] [medium] `bao_cao/00_phan_dau.md:68`: Bảng 1.1 có chú thích nhưng văn bản không dẫn tới và bàn luận.

### Trình bày / Format: 0

### Văn phong / Style: 41
- [Script] [medium] `bao_cao/02_chuong_1_tong_quan.md:37`: Dấu hiệu văn phong (tool): 'chatgpt'.
- [Script] [medium] `bao_cao/02_chuong_1_tong_quan.md:41`: Dấu hiệu văn phong (tool): 'chatgpt'.
- [Script] [medium] `bao_cao/02_chuong_1_tong_quan.md:43`: Dấu hiệu văn phong (tool): 'chatgpt'.
- [Script] [medium] `bao_cao/02_chuong_1_tong_quan.md:46`: Dấu hiệu văn phong (tool): 'chatgpt'.
- [Script] [medium] `bao_cao/02_chuong_1_tong_quan.md:48`: Dấu hiệu văn phong (tool): 'chatgpt'.
- [Script] [medium] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:96`: Dấu hiệu văn phong (tool): 'gemini'.
- [Script] [medium] `bao_cao/08_tai_lieu_tham_khao.md:110`: Dấu hiệu văn phong (tool): 'chatgpt'.
- [Script] [low] `bao_cao/00_phan_dau.md:87`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/00_phan_dau.md:93`: Dấu hiệu văn phong (slop): 'nền tảng vững chắc'.
- [Script] [low] `bao_cao/00_phan_dau.md:93`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/00_phan_dau.md:95`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/01_mo_dau.md:5`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/01_mo_dau.md:31`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/02_chuong_1_tong_quan.md:7`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/02_chuong_1_tong_quan.md:9`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/02_chuong_1_tong_quan.md:13`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/02_chuong_1_tong_quan.md:20`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/02_chuong_1_tong_quan.md:37`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/02_chuong_1_tong_quan.md:43`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/02_chuong_1_tong_quan.md:45`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/02_chuong_1_tong_quan.md:46`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/02_chuong_1_tong_quan.md:48`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/02_chuong_1_tong_quan.md:54`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:7`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:9`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:13`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:15`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:19`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:27`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:29`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:35`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:68`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:80`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:82`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:102`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:124`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:126`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:128`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:132`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:136`: Đoạn có câu rất dài; kiểm tra độ rõ.
- [Script] [low] `bao_cao/03_chuong_2_co_so_ly_thuyet.md:150`: Đoạn có câu rất dài; kiểm tra độ rõ.
<!-- script-findings:end -->
