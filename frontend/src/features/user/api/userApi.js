import api from "../../../services/api";

export const getUsers = (params) => api.get(`/user${toQuery(params)}`);
export const getUser = (id) => api.get(`/user/${encodeURIComponent(id)}`);
export const createUser = (payload) => api.post("/user", payload);
export const updateUser = (id, payload) => api.put(`/user/${encodeURIComponent(id)}`, payload);
export const deleteUser = (id) => api.delete(`/user/${encodeURIComponent(id)}`);

function toQuery(params) {
  if (!params || typeof params !== "object") return "";
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  });
  const value = query.toString();
  return value ? `?${value}` : "";
}
