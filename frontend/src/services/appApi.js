import api from "./api";

// These endpoints are documented at backend root, outside the /api prefix.
export const getBackendRootHealth = () => api.getRoot("/backend-root-health");
export const getSystemHealth = () => api.getRoot("/health");
