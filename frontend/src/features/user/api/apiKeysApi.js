import api from "../../../services/api";

export const generateApiKey = (payload) => api.post("/api-keys/generate", payload);
export const getDeveloperApiKeys = (developerId) => api.get(`/api-keys/developer/${encodeURIComponent(developerId)}`);
export const revokeApiKey = (id) => api.post(`/api-keys/${encodeURIComponent(id)}/revoke`, {});
export const deleteApiKey = (id) => api.delete(`/api-keys/${encodeURIComponent(id)}`);
export const getApiKeyLogs = (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  });
  const suffix = query.toString();
  return api.get(`/api-keys/logs${suffix ? `?${suffix}` : ""}`);
};
