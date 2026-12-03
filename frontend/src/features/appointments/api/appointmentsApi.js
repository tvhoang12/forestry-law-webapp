// Đặt lịch tư vấn: tính năng đang phát triển, chưa chính thức.
// Backend không mount /api/appointments (AppointmentsModule không được import trong app.module.ts),
// và mọi hàm gọi API ở đây bị khóa để không trang nào gọi tới được.
const featureDisabled = () =>
  Promise.reject(new Error("Tính năng đặt lịch tư vấn đang được phát triển và chưa mở cho người dùng."));

export const getAppointments = featureDisabled;
export const getAppointmentById = featureDisabled;
export const createAppointment = featureDisabled;
export const updateAppointment = featureDisabled;
export const deleteAppointment = featureDisabled;

/* Bản gọi API gốc, mở lại khi tính năng được chính thức:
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
*/
