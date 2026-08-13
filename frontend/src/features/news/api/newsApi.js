import api from "../../../services/api";
export const getNews = () => api.get("/news");
export const getNewsById = (id) => api.get(`/news/${id}`);
export const createNews = (payload) => api.post("/news", payload);
export const updateNews = (id, payload) => api.put(`/news/${id}`, payload);
export const deleteNews = (id) => api.delete(`/news/${id}`);
