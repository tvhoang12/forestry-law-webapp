# Kế hoạch: bỏ tính năng đề xuất khỏi báo cáo, bộ 20 mẫu kiểm thử chatbot

## Context
GVHD nhận xét báo cáo (plans/ke_hoach_chinh_sua_sau_review.md). Nhóm đã bỏ tính năng người dùng đề xuất tin tức/văn bản nên báo cáo phải khớp; mục 4.8 bị bỏ làm lệch số mục, hình, bảng. GVHD cũng yêu cầu kiểm nội dung pháp lý của câu trả lời bằng người. Phạm vi đã chốt: chỉ sửa báo cáo (bao_cao/*.md, hình, script sinh bảng), không đụng mã nguồn backend/frontend.

## Phần 1. Bỏ tính năng đề xuất và chuẩn hóa số thứ tự
Nguồn: bao_cao/*.md (pandoc + pandoc-crossref; hình, bảng tự đánh số, số mục gõ tay).

1. 04_chuong_4_phan_tich_thiet_ke.md
   - Xóa mục 4.8 (UC, tuần tự, hoạt động) và các hình c3_uc_de_xuat, c3_tt_de_xuat, c3_hd_de_xuat.
   - Xóa yêu cầu R5.6; sửa R5.4 ("duyệt đề xuất" bỏ đi).
   - Bảng nhóm UC (tbl:c3-uc-muc): bỏ dòng 4.8, đánh lại 4.9→4.8, 4.10→4.9, 4.11→4.10; câu "tám nhóm, mục 4.4 đến 4.11" thành "bảy nhóm, 4.4 đến 4.10".
   - Đổi số mọi tiêu đề gõ tay phía sau (## 4.9 … ### 4.9.x …) và mọi liên kết `[mục 4.x](#sec:…)`, kể cả ở ch.5, 6.
   - Bảng CSDL: bỏ cột submittedBy, submittedByName, status chờ duyệt (bảng News, Documents), canProposeContent (bảng gói), cột "Đề xuất nội dung" ở bảng cấu hình gói; bỏ ERD c3_erd_de_xuat nếu được nhúng.
   - Rà c3_uc_ho_so, c3_ca_su_dung_nguoi_dung/quan_tri, c3_lop_news, c3_lop_documents: nếu còn ca "đề xuất", "duyệt đề xuất" thì sửa file .puml trong bao_cao/hinh/src rồi dựng lại SVG/PNG/drawio bằng bao_cao/hinh/build.ps1 (hoặc công cụ tương đương trên Linux, kiểm tra khi làm).
2. 05_chuong_5_cai_dat.md: bỏ ảnh/chú thích "xét duyệt đề xuất" (c4_qt_xet_duyet); sửa mô tả trang quản trị.
3. 06_chuong_6_kiem_thu.md + build/tao_kich_ban_kiem_thu.py: bỏ TC_018, TC_019, đánh lại TC_020→TC_018, TC_021→TC_019, TC_022→TC_020; "22" thành "20" (bảng ánh xạ ở đầu chương, bảng kết quả, "lần chạy đầu chỉ đạt 3/22" thành 3/20, 6.4.3, 6.5). Sinh lại các bảng kịch bản bằng script; cập nhật build/ket_qua_kiem_thu.json (bỏ hai kịch bản, đánh lại mã; chạy lại bằng script kiểm thử nếu cần số liệu thời gian).
4. 01, 02, 07, 09, 00_phan_dau.md: bỏ "đề xuất" ở O5 (ch.1), TipTap "trang đề xuất", số endpoint module news/documents và các endpoint propose/my-proposals/admin/proposals/review (ch.2 bảng module, phụ lục), kết luận ("22 kịch bản", "đề xuất và duyệt nội dung"), mục khai báo AI ("22 kịch bản"), bang_phan_hoi.md.
5. Chuẩn hóa: dựng lại do_an.docx bằng bao_cao/build/build.sh; kiểm tra không còn "Error!", "MISSING" mới, hình/bảng liên tục, mục nhảy số. Grep kiểm cuối: `đề xuất|propose|TC_02|22 kịch bản|4.11`.

## Phần 2. Bộ 20 mẫu kiểm thử chatbot, lấy câu trả lời từ AI trên server
Cơ cấu: 14 câu trong phạm vi (trải đều các văn bản trong kho 29 văn bản, có số Điều/mức phạt/điều kiện), 3 chuỗi nhiều lượt (kiểm tra viết lại câu hỏi), 3 câu ngoài phạm vi (kiểm tra từ chối).

Vị trí: bao_cao/ và docs/ bị .gitignore, nên bộ 20 mẫu và file review đặt ở thư mục được theo dõi `tools/e2e/chatbot-20-mau/` (cạnh tools/e2e/kiem-thu-tinh-nang.mjs) và **commit + push lên git** (nhánh main theo yêu cầu, hoặc nhánh riêng nếu bạn muốn):
   - `cau-hoi.json`: 20 mẫu (mã, loại, các lượt hỏi, văn bản/Điều dự kiến).
   - `chay.mjs`: script chạy, tái dùng hàm `call`/`login` theo mẫu tools/e2e/kiem-thu-tinh-nang.mjs, gọi `POST /api/chatbot/message` (mỗi mẫu một phiên mới; chuỗi nhiều lượt dùng chung phiên).
   - `ket-qua-20-mau.md`: file review của nhóm (sinh từ kết quả, nhóm điền trực tiếp rồi commit lại).
   - `ket-qua-20-mau.json`: câu trả lời thô.

1. Dùng tài khoản quản trị/gói trả phí để đủ bốn vai trò mô hình; nhiệt độ mặc định của hệ thống. Không ghi mật khẩu vào file; truyền qua biến môi trường.
2. Kết nối server: SSH host `ForestryEC2` (3.132.102.224, user ubuntu, khóa ~/.ssh/forestryRSA.pem, đã có trong ~/.ssh/config). Mở SSH tunnel tới cổng backend trên server rồi chạy `BASE_URL=http://127.0.0.1:<cổng tunnel> node tools/e2e/chatbot-20-mau/chay.mjs`. Chỉ gọi API, không sửa gì trên server. Không đưa IP, khóa vào báo cáo hay file commit.
3. Đầu ra: tools/e2e/chatbot-20-mau/ket-qua-20-mau.md. Mỗi mẫu: mã (CB_01…CB_20), loại, câu hỏi, câu trả lời nguyên văn của AI, các Điều được trích, đường xử lý (nếu API trả), thời gian; cuối mỗi mẫu có các ô trống cho nhóm: "Văn bản/Điều đối chiếu", "Đúng hết / đúng một phần / có ý sai", "Người 1", "Người 2", "Ghi chú". Đầu file nêu phiếu kiểm đặt trước (ba mức chấm, quy tắc đối chiếu từng ý với Khoản được dẫn).
4. Xem trước: gom kết quả JSON thô vào scratchpad, sinh .md từ JSON.

## Phần 3. Ghi vào báo cáo (sau khi nhóm review)
Chưa ghi số liệu. Bây giờ chỉ chuẩn bị chỗ: thêm mục 6.4.x "Kiểm tra nội dung pháp lý của câu trả lời" với phương pháp (bộ 20 mẫu, phiếu hai người, ba mức) và đánh dấu rõ [CHỜ KẾT QUẢ REVIEW] cho bảng tỷ lệ; O3 ở 3.5/6.5 giữ nguyên chờ số. Khi nhóm gửi lại file .md đã review thì điền bảng, tính tỷ lệ, viết lại O3, Kết luận, Hạn chế, bang_phan_hoi.md.
Các câu hỏi nhóm sẽ bổ sung sau review không làm bây giờ.

## Verification
- build.sh chạy thành công; mở do_an.docx: mục lục, danh mục hình/bảng không có "Error!", số hình/bảng liên tục.
- Grep còn sót "đề xuất" (ngoài ngữ cảnh khác), "TC_021/022", "4.11".
- Chạy script 20 mẫu: đủ 20 mục, không mẫu nào lỗi kết nối; mở file .md kiểm tra định dạng.
- Commit + push chỉ thư mục tools/e2e/chatbot-20-mau/ (bộ 20 mẫu, script, file review). Các file bao_cao/ không đưa lên git (vẫn bị ignore).
