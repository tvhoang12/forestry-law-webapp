import api, { API_BASE } from "../../../services/api";

// Backend routes are mounted below the global /api prefix:
// GET /api/documents, GET /api/documents/:id,
// GET /api/documents/:id/download, POST /api/documents,
// PUT /api/documents/:id and DELETE /api/documents/:id.
export const getDocuments = (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  });
  const suffix = query.toString();
  return api.get(`/documents${suffix ? `?${suffix}` : ""}`);
};

// DocumentsService wraps responses as { message, data }.
// Keep the raw API response available to other document screens, and use this
// helper where a plain list is needed.
export const unwrapDocuments = (response) => {
  const payload = response?.data ?? response;
  if (Array.isArray(payload)) return payload;
  const nested = payload?.data ?? payload?.items ?? payload?.documents;
  return Array.isArray(nested) ? nested : [];
};

export const getDocumentById = (id) => api.get(`/documents/${encodeURIComponent(id)}`);
export const createDocument = (payload) => api.post("/documents", {
  title: payload.title,
  description: payload.description,
  fileUrl: payload.fileUrl || "",
  fileType: payload.fileType || "pdf",
});
export const updateDocument = (id, payload) => api.put(`/documents/${encodeURIComponent(id)}`, {
  title: payload.title,
  description: payload.description,
  fileUrl: payload.fileUrl || "",
  fileType: payload.fileType || "pdf",
});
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
