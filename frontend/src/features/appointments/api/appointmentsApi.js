const featureDisabled = () =>
  Promise.reject(new Error("Tính năng đặt lịch tư vấn đang được phát triển và chưa mở cho người dùng."));

export const getAppointments = featureDisabled;
export const getAppointmentById = featureDisabled;
export const createAppointment = featureDisabled;
export const updateAppointment = featureDisabled;
export const deleteAppointment = featureDisabled;

