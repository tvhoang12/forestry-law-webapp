# Quy ước hình / Figure conventions

Quy ước chung cho mọi hình trong đồ án, đặt trước khi vẽ hình đầu tiên. Sinh viên quyết định; muốn đổi thì sửa ở đây trước, rồi mới vẽ lại.
Conventions for every figure in the thesis, set before the first figure. The student decides; to change one, change it here first, then redraw.

> Trạng thái: **đề xuất** ngày 2026-12-03, chờ nhóm duyệt. Hình mẫu: `bao_cao/hinh/out/mau_quy_uoc.png`.

| Mục / Item | Quy ước / Convention |
|---|---|
| Công cụ cho từng loại hình / Tool for each kind of figure | Biểu đồ UML, sơ đồ kiến trúc, triển khai và ERD vẽ bằng PlantUML. Biểu đồ số liệu (chương 5), nếu có, vẽ bằng matplotlib với script lưu trong repo. Ảnh chụp màn hình cắt sát phần được bàn tới. |
| Tệp kiểu dùng chung / Shared style file | `bao_cao/hinh/src/style.puml`. Mọi file `.puml` mở đầu bằng `!include style.puml`. |
| Phông, cỡ chữ khi in / Font, printed text size | Arial, 10 pt trong mọi hình, không nhỏ hơn 8 pt khi in. Cỡ khi in được tính theo độ rộng chèn vào trang; `build.ps1` báo cỡ này cho từng hình. |
| Độ rộng khi in / Printed widths | Chèn hình ở kích thước tự nhiên, với 1 đơn vị PlantUML bằng 1 pt. Hình lớn hơn vùng chữ thì thu cho vừa. Vùng chữ trang dọc là 16 × 23,5 cm (A4 trừ lề, chừa chỗ cho chú thích). Vùng chữ trang ngang là 25,7 × 14 cm (khối `::: ngang`). `build.ps1` tự chọn: hình đặt trang dọc nếu chữ in ra từ 8 pt trở lên; nếu không, chọn trang cho chữ lớn hơn. Script in ra hướng trang, độ rộng cần ghi trong Markdown và cỡ chữ khi in. Chữ dưới 8 pt thì `build.ps1` báo SMALL. Ngày 07/12/2026 nhóm chấp nhận chữ nhỏ hơn cho các biểu đồ tuần tự ở Chương 3, để mỗi luồng giữ nguyên một hình. |
| Màu và nghĩa của từng màu / Each color and its meaning | Nền trắng, viền đen, phần tử nền xám rất nhạt (#F5F5F5): không mang nghĩa. Riêng nền xám đậm hơn (#DDDDDD) chỉ **dịch vụ bên ngoài** do bên thứ ba vận hành, như SePay, Google, GitHub và máy chủ LLM. Hình phải đọc được khi in đen trắng. |
| Ký hiệu / Notation | UML 2.5. Stereotype ghi trong « ». Mũi tên liền chỉ lời gọi đồng bộ, mũi tên nét đứt chỉ phản hồi hoặc phụ thuộc. ERD dùng ký hiệu chân chim (IE) của PlantUML. |
| Tên loại hình trong chú thích / Name of each kind in captions | "Biểu đồ ca sử dụng", "Biểu đồ tuần tự", "Biểu đồ hoạt động", "Biểu đồ lớp", "Sơ đồ kiến trúc", "Sơ đồ triển khai", "Sơ đồ thực thể liên kết", "Biểu đồ" (cho số liệu), "Ảnh chụp màn hình". Mỗi loại chỉ dùng một tên. |
| Nơi để mã nguồn hình, lệnh dựng lại / Where sources live, rebuild command | Mã nguồn ở `bao_cao/hinh/src/*.puml`, ảnh dựng ra ở `bao_cao/hinh/out/` (SVG để chèn, PNG để xem trước). Lệnh dựng lại: `powershell -ExecutionPolicy Bypass -File bao_cao/hinh/build.ps1`. Lệnh cần Java 21, Graphviz và `plantuml.jar`; đường dẫn jar lấy từ biến `PLANTUML_JAR`, mặc định là `C:\Users\hh950\tools\plantuml\plantuml.jar`. |

Ghi chú:

- Chú thích hình đặt dưới hình, đánh số theo chương (Hình 2.1). Hình vẽ lại theo nguồn khác ghi "Phỏng theo [n]" trong chú thích.
- Trong Markdown, chèn hình bằng `![Chú thích](hinh/out/ten.svg){#fig:ten width=16cm}` và tham chiếu bằng `@fig:ten`.
- Hình đặt trang ngang: bọc dòng chèn hình bằng một dòng `::: ngang` ở trước và một dòng `:::` ở sau. `bao_cao/build/docx.lua` và `postprocess.py` đổi khối này thành section A4 xoay ngang: lề trên 3 cm (phía gáy), các lề còn lại 2 cm, số trang đánh tiếp. Hai hình ngang đứng gần nhau thì đặt chung một khối.
- Cả quyển dựng bằng `powershell -ExecutionPolicy Bypass -File bao_cao/build/build.ps1`.

## Biểu đồ tuần tự (kiểu robustness của Visual Paradigm) / Sequence diagrams

Các biểu đồ tuần tự dùng chủ đề Visual Paradigm (`!include .../themes/vp.puml`) thay cho `style.puml`. Hình mẫu: `c3_tt_dang_xuat`.

**Thành phần.**

| Thành phần trong mã | Từ khóa PlantUML | Tên hiển thị |
|---|---|---|
| Người dùng, tác nhân ngoài hệ thống | `actor` (hệ thống bên ngoài như Google, SePay thêm màu `#DDDDDD`) | `"Người dùng"`, `"Quản trị viên"`, `"SePay"` |
| Tệp frontend chứa hàm được gọi | `boundary` | tên tệp, ví dụ `authApi.js`, `session.js` |
| Controller, guard, middleware, service, util | `control` | tên lớp hoặc tên tệp, ví dụ `UserController`, `session-token.util` |
| Bảng CSDL (collection Milvus, nhãn nút Neo4j) | `entity` | tên bảng, ví dụ `RevokedSessions` |
| Hệ quản trị CSDL | `database` | `MySQL`, `Milvus`, `Neo4j` |

- Tên nằm trên một dòng: không dùng `\n`, không ghi "(View)" hay "(Controller)".
- Mỗi biểu tượng ứng với đúng một tệp hoặc một thành phần trong mã. Không gộp hai tệp vào một biểu tượng, không đặt tên chung chung.
- Chỉ vẽ thành phần có thật trong luồng. Hàm phụ không gọi sang thành phần khác (như `api.js#request`, `hashPassword`) không vẽ, nhưng ghi lại trong comment `'` ở đầu tệp.
- Boundary là tệp chứa hàm được gọi, không phải component React gọi hàm đó.
- Chuỗi tới CSDL luôn là `control → entity → database`.

**Thông điệp.**

- Đánh số phẳng `1:`, `2:`… cho cả lời gọi lẫn return, bằng `autonumber "0:"`. Không dùng số phân cấp.
- Mỗi `boundary` hoặc `control` khi nhận lời gọi từ thành phần khác thì gọi lại chính nó ngay sau đó, nhãn là tên hàm (`X -> X ++ : tenHam()`). `entity` và `database` không có thông điệp đệ quy.
- Tên hàm lấy đúng từ mã, bỏ tham số. Không tự đặt nhãn mô tả. Chỗ nào phải diễn giải thì ghi "Can ra" trong comment.
- Thông điệp tới CSDL chỉ gồm `INSERT`, `SELECT`, `UPDATE`, `DELETE`. Mỗi lệnh là một cặp `control → entity` rồi `entity → database`. Riêng Neo4j giữ từ khóa Cypher `MERGE`.
- Return nét đứt, chỉ ghi `return`. Bước cuối là return từ boundary về actor, ghi `display`. Lời gọi từ hệ thống ngoài không qua boundary (như webhook SePay) thì kết thúc bằng `return` về actor đó.
- Thông điệp đầu tiên từ actor là thao tác của người dùng, ví dụ `nhấn Đăng xuất`.
- Không đặt `maxMessageSize`. Nhãn nằm trên một dòng thì hình thấp hơn khoảng 11%.
- Phần đã vẽ ở hình khác thì dùng khung `ref over X : ...` thay vì vẽ lại.

**Thanh kích hoạt.** Actor dùng `activate` ở đầu hình và `deactivate` ở cuối hình. Nhận lời gọi thì dùng `++`, return thì dùng `--`. Thành phần có thanh lồng (do thông điệp đệ quy) thì thêm `deactivate X` sau return.

**Khi dựng.** Chạy `build.ps1 -Only <tên_hình>` cho từng hình. Sau đó mở PNG để kiểm tra: biểu tượng cùng một hàng, thanh kích hoạt đóng đủ, số thứ tự liền nhau. PNG được dựng với `PLANTUML_LIMIT_SIZE=16384`. Nếu không đặt, PlantUML cắt ảnh ở 4096 px.
