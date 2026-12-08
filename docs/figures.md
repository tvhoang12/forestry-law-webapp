# Quy ước hình / Figure conventions

Quy ước chung cho mọi hình trong đồ án, đặt trước khi vẽ hình đầu tiên. Sinh viên quyết định; muốn đổi thì sửa ở đây trước, rồi mới vẽ lại.
Conventions for every figure in the thesis, set before the first figure. The student decides; to change one, change it here first, then redraw.

> Trạng thái: **đề xuất** ngày 2026-12-03, chờ nhóm duyệt. Hình mẫu: `bao_cao/hinh/out/mau_quy_uoc.png`.

| Mục / Item | Quy ước / Convention |
|---|---|
| Công cụ cho từng loại hình / Tool for each kind of figure | Biểu đồ UML, sơ đồ kiến trúc, triển khai và ERD vẽ bằng draw.io (tệp `.drawio`). Ngày 08/12/2026 các hình này được chuyển một lần từ PlantUML sang draw.io (xem mục "Hình draw.io"). Biểu đồ số liệu (chương 5), nếu có, vẽ bằng matplotlib với script lưu trong repo. Ảnh chụp màn hình cắt sát phần được bàn tới. |
| Tệp kiểu dùng chung / Shared style file | Mọi phần tử trong hình draw.io có nền trắng, viền đen, chữ Arial (nhóm yêu cầu ngày 08/12/2026); nút đặc của UML (nút bắt đầu, đầu mũi tên đặc) tô đen. Phần tử mới thì chép kiểu của phần tử cùng loại trong hình (Copy Style / Paste Style). `bao_cao/hinh/src/style.puml` chỉ còn để tham khảo. |
| Phông, cỡ chữ khi in / Font, printed text size | Arial, 10 pt trong mọi hình, không nhỏ hơn 8 pt khi in. Cỡ khi in được tính theo độ rộng chèn vào trang; `build.ps1` báo cỡ này cho từng hình. |
| Độ rộng khi in / Printed widths | Chèn hình ở kích thước tự nhiên, với 1 đơn vị draw.io bằng 1 pt (như 1 đơn vị PlantUML trước đây). Hình lớn hơn vùng chữ thì thu cho vừa. Vùng chữ trang dọc là 16 × 23,5 cm (A4 trừ lề, chừa chỗ cho chú thích). Vùng chữ trang ngang là 25,7 × 14 cm (khối `::: ngang`). `build.ps1` tự chọn: hình đặt trang dọc nếu chữ in ra từ 8 pt trở lên; nếu không, chọn trang cho chữ lớn hơn. Script in ra hướng trang, độ rộng cần ghi trong Markdown và cỡ chữ khi in. Chữ dưới 8 pt thì `build.ps1` báo SMALL. Ngày 07/12/2026 nhóm chấp nhận chữ nhỏ hơn cho các biểu đồ tuần tự ở Chương 3, để mỗi luồng giữ nguyên một hình. |
| Màu và nghĩa của từng màu / Each color and its meaning | Chỉ dùng đen và trắng: màu không mang nghĩa. **Dịch vụ bên ngoài** do bên thứ ba vận hành, như SePay, Google, GitHub và máy chủ LLM, được nhận ra bằng tên và khuôn mẫu «bên ngoài» nếu có. |
| Ký hiệu / Notation | UML 2.5. Stereotype ghi trong « ». Mũi tên liền chỉ lời gọi đồng bộ, mũi tên nét đứt chỉ phản hồi hoặc phụ thuộc. ERD dùng ký hiệu chân chim (IE); trong draw.io là các đầu mũi tên `ER…`. |
| Tên loại hình trong chú thích / Name of each kind in captions | "Biểu đồ ca sử dụng", "Biểu đồ tuần tự", "Biểu đồ hoạt động", "Biểu đồ lớp", "Sơ đồ kiến trúc", "Sơ đồ triển khai", "Sơ đồ thực thể liên kết", "Biểu đồ" (cho số liệu), "Ảnh chụp màn hình". Mỗi loại chỉ dùng một tên. |
| Nơi để mã nguồn hình, lệnh dựng lại / Where sources live, rebuild command | Nguồn hình ở `bao_cao/hinh/drawio/*.drawio`, ảnh dựng ra ở `bao_cao/hinh/out/` (SVG để chèn, PNG 300 dpi cho Word). Lệnh dựng lại: `powershell -ExecutionPolicy Bypass -File bao_cao/hinh/build.ps1`. Lệnh cần draw.io Desktop (`winget install JGraph.Draw`); đường dẫn lấy từ biến `DRAWIO`, mặc định là `%LOCALAPPDATA%\Programs\draw.io\draw.io.exe`. draw.io chỉ xuất SVG. Lệnh bỏ màu chế độ tối `light-dark(…)` trong SVG, giữ màu sáng, rồi cho Edge hoặc Chrome chạy headless (biến `BROWSER`) chụp PNG 300 dpi ở kích thước đầy đủ. Không dùng PNG của chính draw.io vì nó treo với hình lớn (khoảng 50 Mpx trở lên). |

Ghi chú:

- Chú thích hình đặt dưới hình, đánh số theo chương (Hình 2.1). Hình vẽ lại theo nguồn khác ghi "Phỏng theo [n]" trong chú thích.
- Trong Markdown, chèn hình bằng `![Chú thích](hinh/out/ten.svg){#fig:ten width=16cm}` và tham chiếu bằng `@fig:ten`.
- Hình đặt trang ngang: bọc dòng chèn hình bằng một dòng `::: ngang` ở trước và một dòng `:::` ở sau. `bao_cao/build/docx.lua` và `postprocess.py` đổi khối này thành section A4 xoay ngang: lề trên 3 cm (phía gáy), các lề còn lại 2 cm, số trang đánh tiếp. Hai hình ngang đứng gần nhau thì đặt chung một khối.
- Cả quyển dựng bằng `powershell -ExecutionPolicy Bypass -File bao_cao/build/build.ps1`.

## Hình draw.io / draw.io figures

Ngày 08/12/2026 cả 58 hình được chuyển từ `bao_cao/hinh/src/*.puml` sang `bao_cao/hinh/drawio/*.drawio`, giữ nguyên bố cục của PlantUML. Từ đó tệp `.drawio` là nguồn chính, sửa hình bằng tay trong draw.io.

- **Sửa hình.** Mở tệp `.drawio` bằng draw.io Desktop hoặc extension "Draw.io Integration" của VS Code, sửa, lưu, rồi chạy `build.ps1 -Only <tên_hình>` và mở PNG để kiểm tra.
- **Cấu trúc hình sau khi chuyển.** Lớp và bảng là swimlane, mỗi thuộc tính hoặc hàm là một dòng con. Ca sử dụng, tác nhân, thành phần, CSDL là shape draw.io. Mũi tên của biểu đồ lớp, ERD, ca sử dụng và sơ đồ kiến trúc gắn vào shape, nên kéo shape thì mũi tên đi theo. Trong biểu đồ tuần tự, mỗi thành phần là một lifeline (`umlLifeline`) và thanh kích hoạt là con của lifeline. Thông điệp là mũi tên có hai đầu tự do, nên dời lifeline thì phải dời thông điệp theo. Biểu đồ hoạt động được chuyển từng phần tử; mũi tên gắn vào shape khi đầu mũi tên chạm biên shape. Ghi chú, khung `ref` và khối nút (node) là shape tự vẽ (stencil).
- **Nguồn PlantUML cũ.** `bao_cao/hinh/src/*.puml`, `style.puml` và `tao_bieu_do_lop.py` chỉ còn để tham khảo, `build.ps1` không dùng tới. Các quy tắc về nội dung ở các mục dưới (thành phần, thông điệp, tên, đường nối) vẫn áp dụng cho hình draw.io. Chỗ nhắc tới từ khóa PlantUML thì hiểu là shape draw.io tương ứng.
- **Chuyển lại từ PlantUML** (chỉ khi cần): `powershell -ExecutionPolicy Bypass -File bao_cao/hinh/chuyen_drawio.ps1 [-Only <mẫu>] [-Force]`. Script dựng SVG bằng PlantUML vào thư mục tạm rồi chạy `bao_cao/hinh/puml2drawio.py`. Không có `-Force` thì script không ghi đè tệp `.drawio` đã có, vì tệp đó có thể đã được sửa tay. Script đổi sẵn màu sang nền trắng, viền đen; hình sửa tay bị lệch màu thì chạy `python -I bao_cao/hinh/puml2drawio.py --mono bao_cao/hinh/drawio`.

## Biểu đồ tuần tự (kiểu robustness của Visual Paradigm) / Sequence diagrams

Các biểu đồ tuần tự dùng chủ đề Visual Paradigm (`!include .../themes/vp.puml`) thay cho `style.puml`. Hình mẫu: `c3_tt_dang_xuat`.

**Thành phần.**

| Thành phần trong mã | Từ khóa PlantUML | Tên hiển thị |
|---|---|---|
| Người dùng, tác nhân ngoài hệ thống | `actor` | `"Người dùng"`, `"Quản trị viên"`, `"SePay"` |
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

**Khi dựng (biểu đồ tuần tự).** Chạy `build.ps1 -Only <tên_hình>` cho từng hình. Sau đó mở PNG để kiểm tra: biểu tượng cùng một hàng, thanh kích hoạt đóng đủ, số thứ tự liền nhau.

## Biểu đồ lớp (ba tầng MVC) / Class diagrams

Ngày 08/12/2026 nhóm thay các sơ đồ thực thể liên kết MySQL ở mục con 3.x.3 của Chương 3 bằng biểu đồ lớp ba tầng. Báo cáo chỉ chèn một hình tổng quan (`c3_lop_tong_quan`, mục 3.3.3). Mỗi module vẫn có một biểu đồ lớp riêng (`c3_lop_<module>`), lưu cùng mã nguồn hình nhưng không chèn vào báo cáo. Riêng sơ đồ của Milvus và Neo4j (`c3_erd_milvus`, `c3_erd_neo4j`) vẫn ở mục 3.11.3.

- **Ba tầng.** View là tệp API của frontend hoặc lệnh chạy tay (`<<boundary>>`). Controller là controller, service, guard, tiện ích của NestJS, lớp service của dịch vụ AI (`ai-engine/src/services`) hoặc script Python (`<<control>>`). Mọi lớp `@Injectable` và controller mà `AppModule` nạp, và mọi lớp `*Service` của dịch vụ AI, đều phải có trong biểu đồ lớp; lớp của module cố ý không nạp (khóa API, đặt lịch tư vấn) thì không vẽ. Model là bảng MySQL, collection Milvus hoặc nhãn nút Neo4j (`<<entity>>`). Đây cũng là ba từ khóa của biểu đồ tuần tự.
- **Tên.** Tên lớp, hàm và cột lấy đúng từ mã và trùng với tên trong biểu đồ tuần tự. Mọi thành phần và hàm tự gọi trong các biểu đồ `c3_tt_*`, `c3_tuan_tu_*` đều phải có trong biểu đồ lớp.
- **Thành viên.** Lớp thuộc module đang vẽ ghi các hàm công khai chính, và hàm riêng nếu hàm đó có trong biểu đồ tuần tự. Lớp thuộc module khác thì ghi thêm khuôn mẫu tên module (ví dụ `<<subscription>>`) và chỉ ghi các hàm mà module đang vẽ gọi tới. Bảng của module khác chỉ ghi khóa chính.
- **Đường nối.** `..> HTTP` là lời gọi từ tệp API. `-->` là phụ thuộc được tiêm vào hoặc được import. `..> SQL` là truy vấn (script nạp kho ghi `INSERT` với Milvus, `MERGE` với Neo4j; `RAGService` đọc `search` với Milvus, `MATCH` với Neo4j). `..> <<guard>>` là guard gắn bằng `@UseGuards`. Giữa hai bảng, nét liền là khóa ngoại (với Neo4j là quan hệ của đồ thị), nét đứt là liên kết theo giá trị cột. Quy tắc hiển thị ở ba gạch đầu dòng trên áp dụng cho các hình module; hình tổng quan theo mục sau.
- **Nguồn.** Nay là các tệp `bao_cao/hinh/drawio/c3_lop_*.drawio`, sửa tay trong draw.io. Trước ngày 08/12/2026, mười hai tệp `c3_lop_*.puml` (mười module, gồm `c3_lop_app` cho `AppController` và `c3_lop_dich_vu_ai` cho dịch vụ AI, thêm hình tổng quan) được sinh bằng `python bao_cao/hinh/tao_bieu_do_lop.py bao_cao/hinh/src`. Muốn sửa lớp, hàm hay quan hệ thì sửa script rồi sinh lại, không sửa tay tệp `.puml`. Bố cục từng hình (trái sang phải hoặc trên xuống) được chọn sao cho chữ in ra khoảng 8 pt, và ghi trong `LAYOUT` của script. Đo cỡ chữ bằng đúng Graphviz mà `build.ps1` dùng (`C:\Program Files\Graphviz`); bản Graphviz khác cho bố cục khác, và với bản này `nodesep 1` làm hình tổng quan lỗi.

- **Hình tổng quan (`c3_lop_tong_quan`).** Nhóm yêu cầu ngày 08/12/2026: ba tầng Controller, Service, Entity, không vẽ khung bao tầng, đường nối chỉ gồm đoạn ngang và dọc. Tầng Controller gồm tệp API (`«boundary»`), controller (`«control»`), guard (`«guard»`), chỉ ghi tên; tầng Service gồm service, tiện ích, script nạp, ghi các hàm chính; tầng Entity ghi đủ thuộc tính. Hình do `python bao_cao/hinh/ve_lop_tong_quan.py` sinh ra: lớp, hàm, thuộc tính, quan hệ lấy từ `tao_bieu_do_lop.py`, vị trí hộp khai báo trong `COLS`. Chạy lại script sẽ ghi đè mọi chỉnh sửa tay trong tệp `.drawio` của hình này.
