import api, { UPLOAD_TIMEOUT_MS } from "../../../services/api";

const queryString = (params) => {
  if (!params || typeof params !== "object") return "";
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  });
  const serialized = query.toString();
  return serialized ? `?${serialized}` : "";
};

export const getNews = (params) => api.get(`/news${queryString(params)}`);
export const getNewsById = (id) => api.get(`/news/${encodeURIComponent(id)}`);
export const createNews = (payload) => api.post("/news", payload);
export const updateNews = (id, payload) => api.put(`/news/${encodeURIComponent(id)}`, payload);
export const deleteNews = (id) => api.delete(`/news/${encodeURIComponent(id)}`);
export const bulkCreateNews = (payload) => api.post("/news/bulk", payload);

// Upload a news article together with its original PDF. This requires the backend
// POST /news endpoint to accept multipart/form-data; the frontend does not alter BE.
export const createNewsWithFiles = (payload, { pdfFile = null, imageFiles = [] } = {}) => {
  const body = new FormData();
  Object.entries(payload || {}).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") body.append(key, String(value));
  });
  if (pdfFile) body.append("pdf", pdfFile, pdfFile.name);
  imageFiles.forEach((file) => body.append("images", file, file.name));
  return api.post("/news", body, { timeout: UPLOAD_TIMEOUT_MS });
};

export const uploadNewsImage = (imageFile) => {
  const body = new FormData();
  body.append("image", imageFile);
  return api.post("/news/upload-image", body, { timeout: UPLOAD_TIMEOUT_MS });
};

export const createNewsWithPdf = (payload, pdfFile) => createNewsWithFiles(payload, { pdfFile });

export const proposeNews = (payload) => api.post("/news/propose", payload);
export const getMyNewsProposals = () => api.get("/news/my-proposals");
export const getAdminNewsProposals = (params) => api.get(`/news/admin/proposals${queryString(params)}`);
export const reviewNewsProposal = (id, payload) =>
  api.patch(`/news/admin/proposals/${encodeURIComponent(id)}/review`, payload);
