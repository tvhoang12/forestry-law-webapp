import api, { API_BASE } from "../../../services/api";
export const getDocuments = (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  });
  const suffix = query.toString();
  return api.get(`/documents${suffix ? `?${suffix}` : ""}`);
};
export const getDocumentById = (id) => api.get(`/documents/${encodeURIComponent(id)}`);
export const createDocument = (payload) => api.post("/documents", payload);
export const updateDocument = (id, payload) => api.put(`/documents/${encodeURIComponent(id)}`, payload);
export const deleteDocument = (id) => api.delete(`/documents/${encodeURIComponent(id)}`);
export const getDownloadUrl = (id) => `${API_BASE}/documents/${encodeURIComponent(id)}/download`;

export const proposeDocument = (payload) => api.post("/documents/propose", payload);
export const getMyDocumentProposals = () => api.get("/documents/my-proposals");
export const getAdminDocumentProposals = (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  });
  const suffix = query.toString();
  return api.get(`/documents/admin/proposals${suffix ? `?${suffix}` : ""}`);
};
export const reviewDocumentProposal = (id, payload) =>
  api.patch(`/documents/admin/proposals/${encodeURIComponent(id)}/review`, payload);
