export const unwrapNews = (response) => {
  const payload = response?.data ?? response;
  if (Array.isArray(payload)) return payload;
  const nested = payload?.data ?? payload?.items ?? payload?.results;
  return Array.isArray(nested) ? nested : [];
};

export const idOf = (item) => String(item?.id ?? item?._id ?? "");
export const titleOf = (item) => item?.title || item?.name || item?.subject || "Tin tức lâm nghiệp";
export const bodyOf = (item) => item?.content || item?.description || item?.summary || "";
export const categoryOf = (item) => item?.category?.name || item?.categoryName || item?.category || item?.topic || "Chưa phân loại";
export const dateValue = (item) => item?.publishedAt || item?.createdAt || item?.created_at || item?.date || "";
export const imageOf = (item) => item?.thumbnailUrl || item?.mediaUrl || item?.imageUrl || item?.image || "";
export const coverOf = (item) => item?.mediaUrl || item?.imageUrl || item?.image || "";

export const dateOf = (item) => {
  const date = dateValue(item) ? new Date(dateValue(item)) : null;
  return date && !Number.isNaN(date.getTime())
    ? date.toLocaleDateString("vi-VN", { day: "2-digit", month: "2-digit", year: "numeric" })
    : "Mới cập nhật";
};

export const htmlToText = (html) => {
  const raw = String(html || "");
  if (!raw) return "";
  const text = typeof DOMParser !== "undefined"
    ? new DOMParser().parseFromString(raw.replace(/<\/(p|div|h[1-6]|li|blockquote|tr)>|<br\s*\/?>/gi, "$& "), "text/html").body.textContent || ""
    : raw.replace(/<[^>]*>/g, " ");
  return text.replace(/\s+/g, " ").trim();
};

const summaries = new WeakMap();
export const summaryOf = (item) => {
  if (item && typeof item === "object" && summaries.has(item)) return summaries.get(item);
  const text = htmlToText(item?.summary) || htmlToText(item?.description) || htmlToText(bodyOf(item))
    || "Thông tin pháp luật và hoạt động lâm nghiệp.";
  if (item && typeof item === "object") summaries.set(item, text);
  return text;
};

export const searchTextOf = (item) => [titleOf(item), summaryOf(item), item?.keywords, item?.tags, categoryOf(item)]
  .flat().filter(Boolean).join(" ").toLocaleLowerCase("vi");

export const readingTimeOf = (item) => {
  const words = (htmlToText(bodyOf(item)) || summaryOf(item)).split(/\s+/).filter(Boolean).length;
  return `${Math.max(1, Math.round(words / 160))} phút đọc`;
};

export const isPublic = (item) => {
  if (item?.published === false || item?.isPublished === false) return false;
  const raw = item?.status ?? item?.publicationStatus ?? item?.publishStatus ?? item?.state;
  if (raw == null || raw === "") return true;
  return ["published", "public", "approved", "đã duyệt", "đã công khai", "active"].includes(String(raw).toLowerCase())
    || item?.published === true || item?.isPublished === true;
};
