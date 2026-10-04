import api from "../../../services/api";

export const sendMessage = (message) =>
  api.post("/chatbot/message", { message });
export const getAiHealth = () => api.get("/chatbot/health");
