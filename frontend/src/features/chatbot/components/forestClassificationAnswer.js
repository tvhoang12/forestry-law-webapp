const officialDocument = {
  documentTitle: "Luật Lâm nghiệp · 68/VBHN-VPQH",
  code: "68/VBHN-VPQH",
  url: "https://tnr.vnforest.gov.vn/document/view/194",
};

export const forestClassificationAnswer = {
    text: [
      "### Ba loại rừng theo mục đích sử dụng",
      "",
      "Theo **khoản 1 Điều 5 Luật Lâm nghiệp**, cả rừng tự nhiên và rừng trồng đều được xếp vào một trong ba loại dựa trên mục đích sử dụng chủ yếu. [1]",
      "",
      "- **Rừng đặc dụng** chủ yếu phục vụ bảo tồn hệ sinh thái, nguồn gen và nghiên cứu khoa học.",
      "- **Rừng phòng hộ** chủ yếu bảo vệ nguồn nước, đất và hạn chế tác động của thiên tai.",
      "- **Rừng sản xuất** chủ yếu cung cấp lâm sản và phục vụ sản xuất, kinh doanh. [2]",
    ].join("\n"),
    sources: [
      { ...officialDocument, title: "Khoản 1, Điều 5 · Phân loại rừng", excerpt: "a) Rừng đặc dụng; b) Rừng phòng hộ; c) Rừng sản xuất." },
      { ...officialDocument, title: "Khoản 2–4, Điều 5 · Mục đích sử dụng" },
    ],
};
