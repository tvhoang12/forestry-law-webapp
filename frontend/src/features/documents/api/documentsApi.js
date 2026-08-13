import api, { API_BASE } from "../../../services/api";
export const getDocuments = () => api.get("/documents");
export const getDocumentById = (id) => api.get(`/documents/${id}`);
export const createDocument = (payload) => api.post("/documents", payload);
export const updateDocument = (id, payload) =>
  api.put(`/documents/${id}`, payload);
export const deleteDocument = (id) => api.delete(`/documents/${id}`);
export const getDownloadUrl = (id) => `${API_BASE}/documents/${id}/download`;
