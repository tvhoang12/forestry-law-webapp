import api from "../../../services/api";
export const getAppointments = () => api.get("/appointments");
export const getAppointmentById = (id) => api.get(`/appointments/${id}`);
export const createAppointment = (payload) =>
  api.post("/appointments", payload);
export const updateAppointment = (id, payload) =>
  api.put(`/appointments/${id}`, payload);
export const deleteAppointment = (id) => api.delete(`/appointments/${id}`);
