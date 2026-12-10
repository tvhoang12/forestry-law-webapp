import api from "../../../services/api";

/** Dữ liệu cá nhân của tài khoản đang đăng nhập (bài viết/văn bản đã lưu, lịch sử xem), lưu trong database */

const enc = (id) => encodeURIComponent(String(id));

/** Các endpoint trả { success, data: [...] } */
export function unwrapList(response) {
  const source = response?.data ?? response;
  if (Array.isArray(source)) return source;
  const list = source?.items || source?.results || source?.data;
  return Array.isArray(list) ? list : [];
}

export const getSavedNews = () => api.get("/user-info/saved-news");
export const saveNews = (newsId) => api.post(`/user-info/saved-news/${enc(newsId)}`);
export const unsaveNews = (newsId) => api.delete(`/user-info/saved-news/${enc(newsId)}`);

export const getNewsHistory = () => api.get("/user-info/news-history");
export const recordNewsHistory = (newsId) => api.post(`/user-info/news-history/${enc(newsId)}`);
export const clearNewsHistory = () => api.delete("/user-info/news-history");

export const getSavedDocuments = () => api.get("/user-info/saved-documents");
export const saveDocument = (documentId) => api.post(`/user-info/saved-documents/${enc(documentId)}`);
export const unsaveDocument = (documentId) => api.delete(`/user-info/saved-documents/${enc(documentId)}`);

export const getDocumentHistory = () => api.get("/user-info/document-history");
export const recordDocumentHistory = (documentId) =>
  api.post(`/user-info/document-history/${enc(documentId)}`);
export const clearDocumentHistory = () => api.delete("/user-info/document-history");
