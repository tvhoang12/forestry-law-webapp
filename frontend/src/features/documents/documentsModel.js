import localDocumentCatalog from "./localDocumentCatalog.json";
import decisions from "./decisionCatalog.json";
import internationalDocuments from "./internationalDocumentCatalog.json";

const governmentDocument = (id) => `https://vanban.chinhphu.vn/?docid=${id}&pageid=27160`;

export const referenceDocuments = [
  {
    id: "luat-lam-nghiep-hop-nhat",
    code: "68/VBHN-VPQH",
    documentType: "Văn bản hợp nhất",
    title: "Luật Lâm nghiệp",
    description: "Văn bản hợp nhất Luật Lâm nghiệp do Văn phòng Quốc hội công bố.",
    issueDate: "2026-03-24",
    issuer: "Văn phòng Quốc hội",
    officialUrl: governmentDocument(217341),
  },
  {
    id: "luat-lam-nghiep-2017",
    code: "16/2017/QH14",
    documentType: "Luật",
    title: "Luật Lâm nghiệp năm 2017",
    description: "Bản ban hành của Luật Lâm nghiệp. Xem thêm văn bản hợp nhất để đối chiếu các sửa đổi.",
    issueDate: "2017-11-15",
    issuer: "Quốc hội",
    officialUrl: governmentDocument(192329),
  },
  {
    id: "nghi-dinh-156-2018",
    code: "156/2018/NĐ-CP",
    documentType: "Nghị định",
    title: "Quy định chi tiết thi hành một số điều của Luật Lâm nghiệp",
    description: "Nghị định của Chính phủ. Mở văn bản gốc để xem bản ban hành và kiểm tra các sửa đổi liên quan.",
    issueDate: "2018-11-16",
    issuer: "Chính phủ",
    officialUrl: governmentDocument(195435),
  },
  {
    id: "thong-tu-63-2026",
    code: "63/2026/TT-BNNMT",
    documentType: "Thông tư",
    title: "Quy định chi tiết một số điều và biện pháp tổ chức thi hành Luật Lâm nghiệp",
    description: "Thông tư của Bộ Nông nghiệp và Môi trường, có các phụ lục hướng dẫn kèm theo.",
    issueDate: "2026-11-28",
    effectiveDate: "2027-01-15",
    issuer: "Bộ Nông nghiệp và Môi trường",
    officialUrl: governmentDocument(220463),
  },
].map((doc) => ({
  ...localDocumentCatalog.originalRoutes.find((entry) => entry.id === doc.id),
  ...doc,
  files: localDocumentCatalog.official[doc.id],
}));

const carbonDecree = {
  id: "nghi-dinh-180-2026",
  code: "180/2026/NĐ-CP",
  documentType: "Nghị định",
  title: "Quy định về dịch vụ hấp thụ và lưu giữ các-bon của rừng",
  issueDate: "2026-05-21",
  effectiveDate: "2026-07-15",
  issuer: "Chính phủ",
  scope: "Trung ương",
  topic: "Dịch vụ môi trường rừng",
  officialUrl: governmentDocument(218227),
  files: [{
    id: "van-ban",
    label: "Văn bản và mẫu biểu",
    filename: "nghi-dinh-180-2026.pdf",
    searchIndexFilename: "nghi-dinh-180-2026.search.json",
    sourceUrl: "https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/5/180-ndcp.signed.pdf",
  }],
};

const forestProductsConsolidation = {
  id: "vbhn-04-quan-ly-lam-san",
  code: "04/VBHN-BNNMT",
  documentType: "Văn bản hợp nhất",
  title: "Quản lý lâm sản và xử lý lâm sản, thủy sản là tài sản được xác lập quyền sở hữu toàn dân",
  description: "Bản hợp nhất quy định đang áp dụng trước ngày 15/01/2027. Đối chiếu Thông tư 65/2026/TT-BNNMT cho hồ sơ thuộc thời điểm sau đó.",
  issueDate: "2026-01-27",
  issuer: "Bộ Nông nghiệp và Môi trường",
  scope: "Trung ương",
  topic: "Gỗ hợp pháp và thương mại",
  officialUrl: governmentDocument(216819),
  files: [{
    id: "van-ban",
    label: "Văn bản và mẫu biểu",
    filename: "vbhn-04-quan-ly-lam-san.pdf",
    sourceUrl: "https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/01/04-vbhn-bnnmt.pdf",
  }],
};

const validityDocuments = [
  {
    id: "thong-tu-26-2022", code: "26/2022/TT-BNNPTNT", documentType: "Thông tư",
    title: "Quản lý, truy xuất nguồn gốc lâm sản",
    issueDate: "2022-12-30", effectiveDate: "2023-02-15",
    officialUrl: governmentDocument(207247),
    sourceUrl: "https://datafiles.chinhphu.vn/cpp/files/vbpq/2023/01/26-bnnptnt.signed.pdf",
  },
  {
    id: "thong-tu-65-2026", code: "65/2026/TT-BNNMT", documentType: "Thông tư",
    title: "Quản lý lâm sản và xử lý lâm sản, thủy sản là tài sản được xác lập quyền sở hữu toàn dân",
    issueDate: "2026-11-28", effectiveDate: "2027-01-15",
    officialUrl: governmentDocument(220514),
    sourceUrl: "https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/12/65-bnnmt.signed.pdf",
  },
  {
    id: "thong-tu-64-2026", code: "64/2026/TT-BNNMT", documentType: "Thông tư",
    title: "Quản lý giống cây trồng lâm nghiệp và các biện pháp lâm sinh",
    issueDate: "2026-11-28", effectiveDate: "2027-01-15",
    officialUrl: governmentDocument(220485),
    sourceUrl: "https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/12/64-bnnmt.signed.pdf",
  },
  {
    id: "thong-tu-67-2026", code: "67/2026/TT-BNNMT", documentType: "Thông tư",
    title: "Một số định mức kinh tế - kỹ thuật trong lĩnh vực lâm nghiệp",
    issueDate: "2026-11-28", effectiveDate: "2027-01-15",
    officialUrl: governmentDocument(220486),
    sourceUrl: "https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/12/67-bnnmt.signed.pdf",
  },
  {
    id: "nghi-dinh-146-2026", code: "146/2026/NĐ-CP", documentType: "Nghị định",
    title: "Xử phạt vi phạm hành chính trong lĩnh vực lâm nghiệp",
    issueDate: "2026-05-06", effectiveDate: "2026-06-25",
    officialUrl: governmentDocument(218024),
    sourceUrl: "https://datafiles.chinhphu.vn/cpp/files/vbpq/2026/4/146-ndcp.signed.pdf",
  },
  {
    id: "thong-tu-31-2026", code: "31/2026/TT-BNNMT", documentType: "Thông tư",
    title: "Phương pháp định giá rừng, khung giá rừng và mức chi trả dịch vụ hấp thụ, lưu giữ các-bon của rừng",
    issueDate: "2026-07-15", effectiveDate: "2026-07-15",
    officialUrl: "https://tnr.vnforest.gov.vn/document/view/197",
    sourceUrl: "https://xuanloc.dongnai.gov.vn/vi/van-ban/detail/Thong-tu-so-31-2026-TT-BNNMT-ngay-15-7-2026-cua-Bo-truong-Bo-Nong-nghiep-va-Moi-truong-quy-dinh-phuong-phap-dinh-gia-rung-huong-dan-dinh-khung-gia-rung-va-phuong-phap-xac-dinh-muc-chi-tra-dich-vu-hap-thu-va-luu-giu-cac-bon-cua-rung-59/?download=1&id=0",
  },
].map(({ sourceUrl, ...doc }) => ({
  ...doc, scope: "Trung ương", files: [{ id: "van-ban", label: "Văn bản chính", filename: `${doc.id}.pdf`, sourceUrl }],
}));

export const localDocuments = [...referenceDocuments, carbonDecree, forestProductsConsolidation, ...validityDocuments, ...localDocumentCatalog.archived, ...decisions, ...internationalDocuments];

export function documentFiles(doc) {
  const rawUrl = doc.fileUrl || doc.pdfUrl || doc.url;
  const mirror = rawUrl && localDocuments.find((entry) => entry.fileUrl === rawUrl);
  const files = doc.files || mirror?.files;
  if (files?.length) {
    const base = `${import.meta.env.BASE_URL}legal-pdfs/`;
    return files.map((file) => ({
      ...file,
      url: `${base}${file.filename}`,
      searchIndexUrl: file.searchIndexFilename ? `${base}${file.searchIndexFilename}` : undefined,
    }));
  }
  if (typeof rawUrl !== "string" || !/^(https?:\/\/[^\s]+|\/(?!\/)[^\s]+)$/i.test(rawUrl)) return [];
  const isPdf = /\.pdf(?:[?#]|$)/i.test(rawUrl) || /^(?:application\/)?pdf$/i.test(doc.fileType);
  return [{ id: "van-ban", label: "Văn bản chính", url: rawUrl, sourceUrl: rawUrl, isPdf }];
}

export const documentTitle = (doc) => doc.title || doc.name || doc.documentName || doc.tenVanBan || "Văn bản pháp luật";
export const documentDescription = (doc) => doc.description || doc.summary || doc.content || "";
export const documentCode = (doc) => doc.documentNumber || doc.code || doc.documentCode ||
  documentTitle(doc).match(/\d+(?:\/\d{4})?\/[\p{L}\d]+(?:-[\p{L}\d]+)*/u)?.[0] || "";

export function normalizeSearch(text = "") {
  return String(text).toLowerCase().normalize("NFD").replace(/\p{M}/gu, "").replace(/đ/g, "d")
    .replace(/[^\p{L}\d]+/gu, " ").trim();
}

export function documentType(doc) {
  const name = normalizeSearch(doc.documentType || doc.type || documentTitle(doc));
  const code = normalizeSearch(documentCode(doc));
  if (name.startsWith("van ban hop nhat") || code.includes("vbhn")) return "Văn bản hợp nhất";
  if (name.startsWith("nghi dinh") || code.includes("nd cp")) return "Nghị định";
  if (name.startsWith("thong tu") || /\btt\b/.test(code)) return "Thông tư";
  if (name.startsWith("quyet dinh") || /\bqd\b/.test(code)) return "Quyết định";
  if (name.startsWith("luat") || doc.type === "law" || /qh\d+$/.test(code)) return "Luật";
  return doc.documentType || doc.type || "Văn bản";
}

export function documentDate(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("vi-VN", {
    day: "2-digit", month: "2-digit", year: "numeric", timeZone: "Asia/Ho_Chi_Minh",
  }).format(date);
}

export const documentIssuer = (doc) => doc.issuer || doc.issuedBy || doc.authority || "";

export function searchDocuments(items, query, type, filters = {}, pageIndex = {}) {
  const normalizedQuery = normalizeSearch(query);
  const words = normalizedQuery.split(" ").filter(Boolean);
  return items.flatMap((doc) => {
    if (type === "Quốc tế" && doc.scope !== type) return [];
    if (type && type !== "Đã lưu" && type !== "Quốc tế" && documentType(doc) !== type) return [];
    const parsedDate = doc.issueDate ? new Date(doc.issueDate) : null;
    const date = parsedDate && !Number.isNaN(parsedDate.getTime()) ? parsedDate.toISOString().slice(0, 10) : "";
    if (filters.from && date < filters.from) return [];
    if (filters.to && (!date || date > filters.to)) return [];
    if (filters.issuer && documentIssuer(doc) !== filters.issuer) return [];
    if (filters.province && doc.province !== filters.province) return [];
    if (filters.scope && doc.scope !== filters.scope) return [];
    if (filters.topic && doc.topic !== filters.topic) return [];

    const code = normalizeSearch(documentCode(doc));
    const title = normalizeSearch(documentTitle(doc));
    const text = normalizeSearch([code, title, documentDescription(doc), documentType(doc),
      documentIssuer(doc), doc.province, doc.scope, doc.topic, doc.jurisdiction, doc.issueDate].filter(Boolean).join(" "));
    const metadataMatch = words.every((word) => text.includes(word));
    const pages = normalizedQuery ? pageIndex[doc.id] : undefined;
    const match = pages?.find((page) => page.text.includes(normalizedQuery)) ||
      pages?.find((page) => words.every((word) => page.text.includes(word)));
    if (!metadataMatch && !match) return [];
    const priority = !normalizedQuery ? 0 : code === normalizedQuery ? 5 : code.startsWith(normalizedQuery) ? 4 :
      title.includes(normalizedQuery) ? 3 : words.every((word) => title.includes(word)) ? 2 : metadataMatch ? 1 : 0;
    return [{ doc, priority, date, match }];
  }).sort((a, b) => {
    const dates = a.date && b.date ? b.date.localeCompare(a.date) : Number(Boolean(b.date)) - Number(Boolean(a.date));
    if (filters.sort === "oldest" && a.date && b.date) return -dates || b.priority - a.priority;
    if (filters.sort === "oldest" || filters.sort === "newest") return dates || b.priority - a.priority;
    return b.priority - a.priority || dates;
  });
}
