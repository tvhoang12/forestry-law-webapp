import api from "../../../services/api";
export const getAppointments = (params = {}) => {
  const query = new URLSearchParams();
  Object.entries(params).forEach(([key, value]) => {
    if (value !== undefined && value !== null && value !== "") query.set(key, String(value));
  });
  const suffix = query.toString();
  return api.get(`/appointments${suffix ? `?${suffix}` : ""}`);
};
export const getAppointmentById = (id) => api.get(`/appointments/${encodeURIComponent(id)}`);
export const createAppointment = (payload) => api.post("/appointments", payload);
export const updateAppointment = (id, payload) => api.put(`/appointments/${encodeURIComponent(id)}`, payload);
export const deleteAppointment = (id) => api.delete(`/appointments/${encodeURIComponent(id)}`);
