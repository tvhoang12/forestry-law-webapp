# Quy ước hình / Figure conventions

Quy ước chung cho mọi hình trong đồ án, đặt trước khi vẽ hình đầu tiên. Sinh viên quyết định; muốn đổi thì sửa ở đây trước, rồi mới vẽ lại.
Conventions for every figure in the thesis, set before the first figure. The student decides; to change one, change it here first, then redraw.

> Trạng thái: **đề xuất** ngày 2026-12-03, chờ nhóm duyệt. Hình mẫu: `bao_cao/hinh/out/mau_quy_uoc.png`.

| Mục / Item | Quy ước / Convention |
|---|---|
| Công cụ cho từng loại hình / Tool for each kind of figure | Biểu đồ UML, sơ đồ kiến trúc, triển khai và ERD vẽ bằng PlantUML. Biểu đồ số liệu (chương 5), nếu có, vẽ bằng matplotlib với script lưu trong repo. Ảnh chụp màn hình cắt sát phần được bàn tới. |
| Tệp kiểu dùng chung / Shared style file | `bao_cao/hinh/src/style.puml`. Mọi file `.puml` mở đầu bằng `!include style.puml`. |
| Phông, cỡ chữ khi in / Font, printed text size | Arial, 10 pt trong mọi hình, không nhỏ hơn 8 pt khi in. Cỡ khi in được tính theo độ rộng chèn vào trang; `build.ps1` báo cỡ này cho từng hình. |
| Độ rộng khi in / Printed widths | Chèn hình ở kích thước tự nhiên, với 1 đơn vị PlantUML bằng 1 pt. Như vậy chữ của mọi hình đều in ra 10 pt. Độ rộng tối đa là 16 cm, bằng cả khổ chữ (A4 trừ lề trái 3 cm và lề phải 2 cm). `build.ps1` in ra độ rộng cần ghi trong Markdown và cỡ chữ khi in. Hình phải thu xuống 16 cm mà chữ còn dưới 8 pt thì tách hình hoặc đổi bố cục, không thu nhỏ thêm. |
| Màu và nghĩa của từng màu / Each color and its meaning | Nền trắng, viền đen, phần tử nền xám rất nhạt (#F5F5F5): không mang nghĩa. Riêng nền xám đậm hơn (#DDDDDD) chỉ **dịch vụ bên ngoài** do bên thứ ba vận hành, như SePay, Google, GitHub và máy chủ LLM. Hình phải đọc được khi in đen trắng. |
| Ký hiệu / Notation | UML 2.5. Stereotype ghi trong « ». Mũi tên liền chỉ lời gọi đồng bộ, mũi tên nét đứt chỉ phản hồi hoặc phụ thuộc. ERD dùng ký hiệu chân chim (IE) của PlantUML. |
| Tên loại hình trong chú thích / Name of each kind in captions | "Biểu đồ ca sử dụng", "Biểu đồ tuần tự", "Biểu đồ hoạt động", "Biểu đồ lớp", "Sơ đồ kiến trúc", "Sơ đồ triển khai", "Sơ đồ thực thể liên kết", "Biểu đồ" (cho số liệu), "Ảnh chụp màn hình". Mỗi loại chỉ dùng một tên. |
| Nơi để mã nguồn hình, lệnh dựng lại / Where sources live, rebuild command | Mã nguồn ở `bao_cao/hinh/src/*.puml`, ảnh dựng ra ở `bao_cao/hinh/out/` (SVG để chèn, PNG để xem trước). Lệnh dựng lại: `powershell -ExecutionPolicy Bypass -File bao_cao/hinh/build.ps1`. Lệnh cần Java 21, Graphviz và `plantuml.jar`; đường dẫn jar lấy từ biến `PLANTUML_JAR`, mặc định là `C:\Users\hh950\tools\plantuml\plantuml.jar`. |

Ghi chú:

- Chú thích hình đặt dưới hình, đánh số theo chương (Hình 2.1). Hình vẽ lại theo nguồn khác ghi "Phỏng theo [n]" trong chú thích.
- Trong Markdown, chèn hình bằng `![Chú thích](hinh/out/ten.svg){#fig:ten width=16cm}` và tham chiếu bằng `@fig:ten`.
- Máy chưa có pandoc nên chưa dựng được cả quyển. Độ rộng hình trong trang vẫn là tạm cho đến khi dựng được tài liệu.
