import api from "../../../services/api";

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
