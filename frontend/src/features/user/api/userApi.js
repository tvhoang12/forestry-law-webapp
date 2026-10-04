import api from "../../../services/api";

export const getUsers = () => api.get("/user");
export const getUser = (id) => api.get(`/user/${id}`);
export const createUser = (payload) => api.post("/user", payload);
export const updateUser = (id, payload) => api.put(`/user/${id}`, payload);
export const deleteUser = (id) => api.delete(`/user/${id}`);
