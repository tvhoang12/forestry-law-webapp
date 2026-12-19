import { documentCode, documentDate, documentTitle, getLibraryDocuments, normalizeSearch, searchDocuments } from "../documents/documentsModel";
import { forestClassificationAnswer } from "./components/forestClassificationAnswer";

export const procedureMode = "Hướng dẫn quy trình";
export const internationalLibrary = "/documents?type=Qu%E1%BB%91c+t%E1%BA%BF";

const euRegulation = "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:02023R1115-20251226";
const euImplementation = "https://green-forum.ec.europa.eu/nature-and-biodiversity/deforestation-regulation-implementation_en";
const euGuidance = "https://eur-lex.europa.eu/legal-content/EN/TXT/?uri=CELEX:52026XC03896";
const laceyRequirements = "https://www.aphis.usda.gov/plant-imports/file-lacey-act-declaration/requirements";
const laceySchedule = "https://www.aphis.usda.gov/plant-imports/lacey-act/implementation-schedule";

function localSource(documentId, title, { page, file, kind } = {}) {
  const doc = () => getLibraryDocuments().find((entry) => entry.id === documentId);
  return {
    documentId, page, file, kind,
    get title() { return title || (doc() ? documentTitle(doc()) : ""); },
    get documentTitle() { return doc() ? documentCode(doc()) : ""; },
    get url() { return doc()?.officialUrl; },
  };
}

const forestLaw = (title, page) => localSource("luat-lam-nghiep-hop-nhat", title, { page, kind: "Pháp luật Việt Nam" });
const carbonProcedure = (title, page) =>
  localSource("qd-2334-bnnmt-2026", title, { page, file: "phu-luc-1", kind: "Thủ tục hành chính Việt Nam" });

const topics = [
  {
    id: "carbon",
    icon: "leaf",
    title: "Đăng ký dự án các-bon rừng",
    question: "Đăng ký dự án các-bon rừng cần hồ sơ gì, nộp ở đâu?",
    match: /\b(?:cac bon|carbon)\b.*\brung\b|\b180 2026 nd cp\b|\b2334 qd bnnmt\b/,
    answer: {
      text: "### Đăng ký dự án các-bon rừng\n\n**Theo tiêu chuẩn các-bon rừng trong nước, hồ sơ đăng ký gồm hai bản chính:** Đơn đề nghị theo Mẫu 01 và Văn kiện dự án theo Mẫu 02, Phụ lục II Nghị định 180/2026/NĐ-CP. Có thủ tục cấp trung ương và cấp tỉnh. Xác định thẩm quyền trước khi điền nơi nhận. [1] [2] [3]",
      procedure: {
        title: "Trình tự đăng ký",
        steps: [
          ["Xác định nơi tiếp nhận", "Nếu diện tích rừng ở từ hai tỉnh, thành phố trở lên, nộp đến Bộ Nông nghiệp và Môi trường. Nếu diện tích nằm trong một tỉnh, thành phố, nộp đến UBND cấp tỉnh. [1] [2] [3]"],
          ["Chuẩn bị hai bản chính", "Điền Đơn đề nghị và Văn kiện dự án theo mẫu. Văn kiện cần mô tả địa điểm, phạm vi và hoạt động dự án. [4]"],
          ["Nộp hồ sơ và theo dõi phản hồi", "Nộp tại Bộ phận Một cửa, qua bưu chính hoặc trực tuyến qua Cổng Dịch vụ công quốc gia. Hồ sơ hợp lệ được công khai lấy ý kiến trước khi thẩm định. [1] [2]"],
          ["Hoàn thiện hồ sơ sau góp ý", "Gửi hồ sơ đã hoàn thiện cùng báo cáo thẩm định văn kiện dự án theo mẫu. Theo dõi quyết định phê duyệt hoặc thông báo kết quả. [1] [2]"],
        ],
        note: "Các thủ tục công bố nêu 51 ngày làm việc từ khi nhận đủ hồ sơ hợp lệ. Thời gian cơ quan, tổ chức hoàn thiện hồ sơ sau góp ý được tính riêng. [1] [2]",
        question: "Bạn đang đăng ký mới hay điều chỉnh? Diện tích dự án nằm trong một tỉnh hay trải trên nhiều tỉnh?",
      },
      sources: [
        carbonProcedure("Trình tự, hồ sơ và thời hạn cấp trung ương", 2),
        carbonProcedure("Trình tự, hồ sơ và thời hạn cấp tỉnh", 46),
        localSource("nghi-dinh-180-2026", "Điều 9 · Hồ sơ và thẩm quyền theo địa bàn", { page: 7, kind: "Pháp luật Việt Nam" }),
        carbonProcedure("Mẫu 01 · Đơn đăng ký hoặc điều chỉnh", 4),
      ],
      followups: [
        ["Xem mẫu hồ sơ", "Mẫu hồ sơ đăng ký dự án các-bon rừng nằm ở đâu?"],
        ["Xác định nơi nộp", "Đăng ký dự án các-bon rừng cấp tỉnh nộp ở đâu?"],
      ],
    },
  },
  {
    id: "timber",
    icon: "logs",
    title: "Hồ sơ khai thác gỗ",
    question: "Khai thác gỗ rừng trồng cần chuẩn bị hồ sơ gì?",
    match: /\bkhai thac\b.*\brung trong\b|\brung trong\b.*\bkhai thac\b|\bho so lam san\b.*\bkhai thac\b/,
    answer: {
      text: "### Hồ sơ gỗ khai thác từ rừng trồng\n\n**Cần phân biệt loại rừng, nguồn đầu tư và loài gỗ.** Ví dụ, với gỗ loài thông thường từ rừng sản xuất là rừng trồng do tổ chức, cá nhân, hộ gia đình hoặc cộng đồng tự đầu tư, khoản 3 Điều 8 của văn bản hợp nhất quy định Bảng kê lâm sản. Mở Điều 6 để kiểm tra trường hợp cần phương án khai thác. [1] [2]",
      procedure: {
        title: "Kiểm tra hồ sơ theo nguồn gỗ",
        steps: [
          ["Xác định nguồn gỗ và loại rừng", "Xác định đây là rừng sản xuất hay phòng hộ, do ai đầu tư và loài gỗ là loài thông thường hay thuộc diện quản lý đặc biệt. [1] [2]"],
          ["Đối chiếu phương án và Bảng kê lâm sản", "Với gỗ loài thông thường từ rừng trồng do Nhà nước đại diện chủ sở hữu hoặc rừng trồng phòng hộ tự đầu tư, kiểm tra khoản 2 Điều 8 về Bảng kê và bản sao phương án khai thác được phê duyệt. [2]"],
          ["Kiểm tra trường hợp cần xác nhận", "Với gỗ nguy cấp, quý, hiếm hoặc gỗ CITES khai thác trong nước, khoản 4 Điều 8 yêu cầu Bảng kê lâm sản có xác nhận của Kiểm lâm sở tại. [2]"],
        ],
        note: "Các dẫn chiếu trên dùng bản hợp nhất 04/VBHN-BNNMT. Đối với hồ sơ từ ngày 15/01/2027, mở Thông tư 65/2026/TT-BNNMT để đối chiếu quy định áp dụng tại thời điểm đó. [3]",
        question: "Đây là rừng sản xuất hay phòng hộ? Rừng do ai đầu tư, khai thác loài gỗ nào và dự kiến khi nào?",
      },
      sources: [
        localSource("vbhn-04-quan-ly-lam-san", "Điều 6 · Khai thác gỗ và thực vật ngoài gỗ", { page: 9, kind: "Pháp luật Việt Nam" }),
        localSource("vbhn-04-quan-ly-lam-san", "Điều 8 · Hồ sơ gỗ khai thác trong nước", { page: 15, kind: "Pháp luật Việt Nam" }),
        { title: "Thông tư 65/2026/TT-BNNMT · Hiệu lực từ 15/01/2027", documentTitle: "Bộ Nông nghiệp và Môi trường", kind: "Pháp luật Việt Nam", url: "https://vanban.chinhphu.vn/?docid=220514&pageid=27160" },
      ],
    },
  },
  {
    id: "conversion",
    icon: "map",
    title: "Chuyển mục đích sử dụng rừng",
    question: "Chuyển mục đích sử dụng rừng cần kiểm tra điều kiện gì trước?",
    match: /\bchuyen muc dich\b.*\brung\b/,
    answer: {
      text: "### Kiểm tra điều kiện chuyển mục đích sử dụng rừng\n\n**Bắt đầu từ loại rừng, diện tích, quy hoạch và dự án.** Điều 19 quy định các điều kiện chuyển mục đích. Điều 20 quy định về chủ trương và thẩm quyền. Với hồ sơ cụ thể, cần đối chiếu cả quyết định và hướng dẫn tại địa phương. [1] [2]",
      procedure: {
        title: "Các bước kiểm tra trước khi làm hồ sơ",
        steps: [
          ["Xác định diện tích đề nghị chuyển", "Chuẩn bị vị trí, diện tích và thông tin về loại rừng. Đối chiếu dữ liệu hiện trạng của địa phương với phạm vi dự án."],
          ["Kiểm tra quy hoạch và chủ trương", "Đối chiếu Điều 19 và Điều 20 theo loại dự án, diện tích và cấp có thẩm quyền. [1] [2]"],
          ["Kiểm tra nghĩa vụ trồng rừng thay thế", "Mở Điều 21 và quy định địa phương để xác định hình thức áp dụng và nguồn văn bản về đơn giá nếu cần. [3]"],
        ],
        question: "Dự án ở tỉnh nào, diện tích bao nhiêu và thuộc rừng đặc dụng, phòng hộ hay sản xuất?",
      },
      sources: [
        forestLaw("Điều 19 · Điều kiện chuyển mục đích", 12),
        forestLaw("Điều 20 · Chủ trương và thẩm quyền", 13),
        forestLaw("Điều 21 · Trồng rừng thay thế", 13),
      ],
    },
  },
  {
    id: "eudr",
    international: true,
    icon: "globe",
    title: "Xuất gỗ sang EU · EUDR",
    question: "Gỗ từ Việt Nam xuất sang EU cần kiểm tra gì theo EUDR?",
    match: /\beudr\b|\b2023 1115\b|(?:\bgo\b|\blam san\b).*(?:\bsang eu\b|\bthi truong eu\b)/,
    answer: {
      text: "### Kiểm tra lô gỗ theo EUDR\n\n**Bước đầu là đối chiếu mã HS/CN của sản phẩm với Phụ lục I.** Nếu thuộc phạm vi, cần xác định vai trò của doanh nghiệp trong chuỗi và dữ liệu cần chuyển cho bên chịu nghĩa vụ tại EU. Với gỗ từ Việt Nam, phần chứng cứ về nguồn gốc hợp pháp phải đối chiếu với quy định Việt Nam liên quan. [1] [2] [3]",
      procedure: {
        title: "Quy trình đối chiếu Việt Nam và EU",
        steps: [
          ["Kiểm tra mặt hàng và vai trò", "Xác định mã HS/CN, mô tả hàng và vai trò của nhà nhập khẩu hoặc doanh nghiệp trong chuỗi. Đối chiếu Phụ lục I và mốc áp dụng trên trang Ủy ban châu Âu. [1] [2]"],
          ["Ghép lô hàng với vùng khai thác", "Chuẩn bị dữ liệu vị trí các lô đất, thời điểm hoặc khoảng thời gian sản xuất và chứng từ liên kết nguyên liệu với sản phẩm theo Điều 9. [1]"],
          ["Đối chiếu tính hợp pháp và rủi ro", "Kiểm tra chứng cứ nguồn gốc hợp pháp tại Việt Nam và yêu cầu về mất rừng, suy thoái rừng. Bên có nghĩa vụ xác định thủ tục thẩm tra hoặc khai báo phù hợp. [1] [2] [3]"],
        ],
        question: "Mặt hàng có mã HS/CN nào, gỗ khai thác ở đâu và bạn là nhà cung ứng tại Việt Nam hay bên đưa hàng vào thị trường EU?",
      },
      sources: [
        { documentId: "eu-2023-1115", title: "Điều 8–9 và Phụ lục I", documentTitle: "Quy định (EU) 2023/1115 · PDF gốc năm 2023", kind: "Quy định EU", url: euRegulation, page: 19 },
        { documentId: "eudr-guidance-2026", title: "Phạm vi, thẩm tra và mốc áp dụng", documentTitle: "Ủy ban châu Âu · Hướng dẫn EUDR", kind: "Hướng dẫn chính thức", url: euImplementation },
        { title: "Hệ thống bảo đảm gỗ hợp pháp Việt Nam", documentTitle: "Nghị định 102/2020/NĐ-CP và 120/2024/NĐ-CP", code: "120/2024/NĐ-CP", kind: "Pháp luật Việt Nam", url: "https://vanban.chinhphu.vn/?docid=211300&pageid=27160" },
      ],
      followups: [["Mã hàng thuộc diện nào?", "Cách kiểm tra mã HS của đồ gỗ trong Phụ lục I EUDR?"], ["Hồ sơ nguồn gốc", "Theo EUDR, cần đối chiếu dữ liệu lô rừng và hồ sơ gỗ hợp pháp ở Việt Nam như thế nào?"]],
    },
  },
  {
    id: "cites",
    international: true,
    icon: "tree",
    title: "Tra loài gỗ · CITES",
    question: "Làm sao kiểm tra loài gỗ và giấy phép CITES khi xuất khẩu?",
    match: /\bcites\b/,
    answer: {
      text: "### Tra loài gỗ và phạm vi CITES\n\n**Tra bằng tên khoa học cùng dạng sản phẩm.** Kiểm tra phụ lục, chú giải và quần thể được liệt kê trước khi xác định giấy tờ. Hồ sơ có thể khác giữa xuất khẩu, tái xuất và nhập khẩu. [1] [2]",
      procedure: {
        title: "Trình tự tra cứu",
        steps: [
          ["Xác nhận tên khoa học", "Lấy tên chi và loài từ hồ sơ nguồn gốc. Tra tên hiện hành và tên đồng nghĩa trong Checklist CITES. [1]"],
          ["Đọc chú giải của loài", "Kiểm tra phạm vi theo quần thể và dạng hàng thực tế, chẳng hạn gỗ tròn, gỗ xẻ hoặc sản phẩm đã chế biến. [1]"],
          ["Đối chiếu giấy tờ theo giao dịch", "Xác định giao dịch là xuất khẩu, tái xuất hay nhập khẩu, rồi đối chiếu yêu cầu trong Công ước và cơ quan quản lý CITES liên quan. [2] [3]"],
        ],
        question: "Tên khoa học của loài gỗ, dạng hàng và nước đến là gì? Bạn đang xuất khẩu hay tái xuất?",
      },
      sources: [
        { title: "Danh mục loài và chú giải CITES", documentTitle: "Checklist of CITES Species", kind: "Danh mục chính thức", url: "https://checklist.cites.org/?lang=en-US" },
        { documentId: "cites-convention", title: "Điều III–V · Kiểm soát thương mại", documentTitle: "Công ước CITES", kind: "Điều ước quốc tế", url: "https://cites.org/eng/disc/text.php", page: 4 },
        { title: "Cơ chế cấp phép CITES", documentTitle: "Ban Thư ký CITES", kind: "Hướng dẫn chính thức", url: "https://cites.org/eng/disc/how.php" },
      ],
      followups: [["Tra theo tên khoa học", "Cách dùng tên khoa học để kiểm tra phụ lục và chú giải CITES?"], ["Xuất khẩu và tái xuất", "Tra yêu cầu CITES cho giao dịch tái xuất gỗ như thế nào?"]],
    },
  },
  {
    id: "lacey",
    international: true,
    icon: "file",
    title: "Xuất gỗ sang Mỹ · Lacey Act",
    question: "Hàng gỗ đi Mỹ kiểm tra nghĩa vụ khai báo Lacey Act như thế nào?",
    match: /\blacey\b|\bgo\b.*\b(?:sang my|di my|sang hoa ky|thi truong my)\b/,
    answer: {
      text: "### Kiểm tra khai báo Lacey Act\n\n**Bên nhập khẩu tra mã HTS của sản phẩm hoàn chỉnh trên danh mục thực thi của APHIS để kiểm tra nghĩa vụ khai báo.** Khi áp dụng, hai dữ liệu cần đối chiếu với nhà cung cấp là tên khoa học của nguyên liệu và nước khai thác. [1] [2]",
      procedure: {
        title: "Thông tin cần đối chiếu trước khi gửi hàng",
        steps: [
          ["Xác định mã HTS và loại hình nhập khẩu", "Tra danh mục thực thi của APHIS theo mã thành phẩm và kiểm tra các điều kiện, ngoại lệ được mô tả trong hướng dẫn. [1] [2]"],
          ["Gom dữ liệu theo thành phần gỗ", "Tập hợp tên khoa học và nước khai thác cho các thành phần liên quan để bên nhập khẩu đối chiếu hồ sơ khai báo. [1]"],
          ["Bàn giao dữ liệu cho bên khai", "Xác định ai đứng tên khai báo và dùng hướng dẫn APHIS để kiểm tra kênh nộp phù hợp. [3]"],
        ],
        question: "Mã HTS của thành phẩm là gì và lô hàng có thành phần gỗ nào?",
      },
      sources: [
        { title: "Kiểm tra khi nào cần khai báo", documentTitle: "USDA APHIS · Lacey Act Requirements", kind: "Hướng dẫn Hoa Kỳ", url: laceyRequirements },
        { title: "Danh mục mã HTS theo giai đoạn thực thi", documentTitle: "USDA APHIS · Implementation Schedule", kind: "Danh mục chính thức", url: laceySchedule },
        { title: "Bộ hỏi đáp khai báo Lacey Act", documentTitle: "USDA APHIS", kind: "Hướng dẫn Hoa Kỳ", url: "https://www.aphis.usda.gov/plant-imports/file-lacey-act-declaration/frequently-asked-questions" },
        localSource("lacey-act-usc", "Điều 3372(f) · Khai báo thực vật", { page: 4, kind: "Pháp luật Hoa Kỳ" }),
      ],
      followups: [["Tra mã HTS", "Tra mã HTS của đồ gỗ trong danh mục Lacey Act như thế nào?"], ["Chuẩn bị dữ liệu", "Lacey Act yêu cầu đối chiếu tên khoa học và nước khai thác như thế nào?"]],
    },
  },
  {
    id: "fao",
    international: true,
    icon: "book",
    title: "Định nghĩa rừng · FAO",
    question: "Tra định nghĩa rừng và rừng trồng của FAO ở đâu?",
    match: /\b(?:fao|fra 2025)\b/,
    answer: {
      text: "### Định nghĩa dùng trong báo cáo tài nguyên rừng\n\n**FAO FRA 2025 cung cấp định nghĩa và tiêu chí thống kê** cho các thuật ngữ như rừng, rừng tái sinh tự nhiên và rừng trồng. Khi đối chiếu số liệu giữa quốc gia, kiểm tra kỳ báo cáo và định nghĩa của chỉ tiêu. Với hồ sơ quản lý rừng ở Việt Nam, mở đồng thời văn bản Việt Nam áp dụng cho hồ sơ đó. [1] [2]",
      sources: [
        { documentId: "fao-fra-2025-definitions", title: "FRA 2025 · Thuật ngữ và định nghĩa", documentTitle: "FAO · Global Forest Resources Assessment", kind: "Tài liệu kỹ thuật", page: 12, url: "https://fra-data.fao.org/definitions/fra/2025/en/tad" },
        forestLaw("Điều 3 và Điều 5 · Thuật ngữ, phân loại rừng", 3),
      ],
    },
  },
];

export const forestryTopics = topics.map(({ id, icon, title, question, international }) => ({ id, icon, title, question, international }));

const focusedQuestions = {
  carbon: [
    [/\bmau ho so\b|\bmau don\b/, "### Mẫu hồ sơ dự án các-bon rừng\n\nMở **Mẫu 01** để lấy đơn đề nghị đăng ký hoặc điều chỉnh. **Mẫu 02** là văn kiện mô tả dự án. Cả hai nằm trong Phụ lục II Nghị định 180/2026/NĐ-CP và được dẫn trong thủ tục đã công bố. [4] [1] [2]"],
    [/\bcap tinh nop o dau\b|\bnop o dau.*\bcap tinh\b/, "### Nơi nộp hồ sơ cấp tỉnh\n\nVới dự án theo tiêu chuẩn các-bon rừng trong nước có diện tích rừng nằm trong một tỉnh, thành phố, nộp **một bộ hồ sơ đến UBND cấp tỉnh**, qua Bộ phận Một cửa, bưu chính hoặc Cổng Dịch vụ công quốc gia. Chủ tịch UBND cấp tỉnh là người phê duyệt. [2] [3]"],
  ],
  eudr: [
    [/\bma hs\b.*\bphu luc i\b/, "### Tra mã hàng trong Phụ lục I EUDR\n\nLấy mã HS/CN của **sản phẩm hoàn chỉnh** và đối chiếu cả mã lẫn mô tả hàng trong nhóm gỗ của Phụ lục I. Với dòng có ký hiệu **ex**, phạm vi được giới hạn bởi mô tả ở dòng đó. Kiểm tra bản hợp nhất và danh mục được cập nhật tại EU trước khi chốt mã. [1] [2]"],
    [/\bho so go hop phap\b|\bdu lieu lo rung\b/, "### Ghép lô hàng với chứng cứ nguồn gốc\n\n- **Phần EU:** chuẩn bị vị trí các lô đất sản xuất, thời điểm sản xuất và dữ liệu truy xuất thể hiện lô nguyên liệu nào đi vào đơn hàng. [1]\n- **Phần Việt Nam:** đối chiếu chứng từ nguồn gốc của nguyên liệu với quy định về gỗ hợp pháp áp dụng cho nguồn gỗ đó. Dùng mã lô hoặc thông tin tương đương để liên kết chứng từ với sản phẩm. [3]"],
  ],
  cites: [
    [/\bten khoa hoc\b.*\bchu giai\b/, "### Đọc phụ lục và chú giải theo tên khoa học\n\nTra tên chi và loài, kiểm tra tên đồng nghĩa nếu kết quả khác với hồ sơ. Mở dòng liệt kê để xem **phụ lục, quần thể và chú giải**, rồi so với dạng hàng đang xuất. Mộc cần tên khoa học và dạng hàng cụ thể để khoanh vùng bước kế tiếp. [1] [2]"],
    [/\btai xuat\b/, "### Tra giấy tờ CITES khi tái xuất\n\nXác định loài, phụ lục và hồ sơ nhập khẩu trước đó, rồi mở Điều III hoặc IV tùy phụ lục để kiểm tra điều kiện của giấy chứng nhận tái xuất. Kiểm tra thêm chú giải của loài và quy định của các nước tham gia giao dịch. [1] [2] [3]"],
  ],
  lacey: [
    [/\btra ma hts\b/, "### Tìm mã HTS trên danh mục APHIS\n\nDùng mã HTS của **thành phẩm nhập khẩu**, tra trong lịch triển khai khai báo của APHIS và kiểm tra giai đoạn đang áp dụng. Sau đó đối chiếu các điều kiện khác của lô hàng và ngoại lệ nêu trên trang yêu cầu khai báo. [2] [1]"],
    [/\bten khoa hoc\b.*\bnuoc khai thac\b/, "### Dữ liệu về loài và nước khai thác\n\nKiểm tra **tên chi và loài** của thành phần gỗ cùng **quốc gia nơi nguyên liệu được khai thác**. Nhờ nhà cung cấp xác nhận theo từng thành phần, đặc biệt khi hàng ghép từ nhiều nguồn. Nếu hồ sơ còn thiếu hoặc có nhiều khả năng, xem tình huống tương ứng trong FAQ của APHIS. [1] [3] [4]"],
  ],
};

const decisionTopics = [
  ["Hiện trạng rừng", /\bhien trang rung\b/],
  ["Dịch vụ môi trường rừng", /\bdich vu moi truong rung\b|\bhe so k\b/],
  ["Trồng rừng thay thế", /\btrong rung thay the\b/],
  ["Phòng cháy và bảo vệ rừng", /\bphong chay\b.*\brung\b/],
  ["Quy hoạch và chiến lược", /\bquy hoach lam nghiep\b/],
];

export function isDemoAcknowledgment(reply) {
  return normalizeSearch(reply).includes("ban dang o ban demo cuc bo cua moc");
}

function documentsByCode(text) {
  const codes = new Set(Array.from(text.matchAll(/\b\d+(?:\s*\/\s*\d{4})?\s*\/\s*\p{L}[\p{L}\d]*(?:-[\p{L}\d]+)*/gu),
    ([code]) => normalizeSearch(code)));
  return codes.size ? getLibraryDocuments().filter((doc) => codes.has(normalizeSearch(documentCode(doc)))) : [];
}

function documentListAnswer(records) {
  if (!records.length) return null;
  return {
    text: [
      "### Văn bản tìm được",
      "",
      "Mộc tìm thấy các văn bản sau trong kho. Mở bản gốc để xem phạm vi, điều khoản và phụ lục của từng văn bản.",
      "",
      ...records.map((doc, index) => `- **${documentCode(doc)}** · ${documentTitle(doc)}${doc.issueDate ? ` · ${documentDate(doc.issueDate)}` : ""} [${index + 1}]`),
    ].join("\n"),
    sources: records.map((doc) => localSource(doc.id, documentTitle(doc), { kind: doc.scope || doc.documentType })),
  };
}

export function attachedDocumentLookup(question, excerpt) {
  const query = normalizeSearch(question);
  const askedForOriginal = /\bban goc\b|\bvan ban\b.*\b(?:noi ve|noi dung gi|so hieu)\b/.test(query);
  if (!askedForOriginal) return null;
  const named = documentsByCode(question);
  return documentListAnswer((named.length ? named : documentsByCode(excerpt)).slice(0, 3));
}

export function verifiedAnswer(question, context = "") {
  const query = normalizeSearch(question);
  if (!query) return null;
  const contextQuery = normalizeSearch(context);
  const selectedTopics = topics.filter(({ match }) => match.test(query));
  if (selectedTopics.length > 1) {
    const sources = [];
    const sections = selectedTopics.map(({ answer }) => {
      const offset = sources.length;
      sources.push(...answer.sources);
      return answer.text.replace(/\[(\d+)\]/g, (_, index) => `[${offset + Number(index)}]`);
    });
    return {
      text: sections.join("\n\n"),
      sources,
      followups: selectedTopics.map(({ title, question }) => [title, question]),
    };
  }
  const topic = selectedTopics[0] || topics.find(({ match }) => contextQuery && match.test(contextQuery));
  if (topic) {
    const focus = focusedQuestions[topic.id]?.find(([match]) => match.test(query));
    return focus
      ? { text: focus[1], sources: topic.answer.sources, followups: topic.answer.followups?.filter(([, text]) => normalizeSearch(text) !== query) }
      : topic.answer;
  }
  if (/\bphan loai rung\b|\brung tu nhien\b.*\brung trong\b.*\bmuc dich\b/.test(query)) return forestClassificationAnswer;

  const matches = documentsByCode(question);
  const decisionTopic = decisionTopics.find(([, pattern]) => pattern.test(query))?.[0];
  const libraryDocuments = getLibraryDocuments();
  const provinces = [...new Set(libraryDocuments.filter((doc) => doc.province).map((doc) => doc.province))];
  const province = provinces.find((name) => ` ${query} `.includes(` ${normalizeSearch(name)} `));
  const records = (matches.length ? matches : decisionTopic
    ? searchDocuments(libraryDocuments, "", "Quyết định", { topic: decisionTopic, province }).map(({ doc }) => doc)
    : []).slice(0, 3);
  return documentListAnswer(records);
}

export const noReferenceAnswer = {
  text: "### Chưa tìm thấy căn cứ cho câu hỏi này\n\nBạn có thể bổ sung **số hiệu văn bản**, **tỉnh/thành phố** hoặc **loại rừng, mặt hàng** đang hỏi. Mộc sẽ dùng thông tin đó để khoanh vùng nguồn cần tra.",
  limited: true,
  followups: [
    ["Xem thủ tục các-bon rừng", topics[0].question],
    ["Xem hướng dẫn EUDR", forestryTopics.find(({ id }) => id === "eudr").question],
  ],
};
