import api from "../../../services/api";
import { buildChatMessage } from "./chatbotMessage";

const CHAT_MESSAGE_TIMEOUT_MS = 320000;

export const sendMessage = (message, options = {}) => {
  const prompt = buildChatMessage(String(message || ""), options);
  return api.post(
    "/chatbot/message",
    { message: prompt, ...(options.sessionId ? { sessionId: options.sessionId } : {}) },
    { timeout: CHAT_MESSAGE_TIMEOUT_MS },
  );
};

export const getAiHealth = () => api.get("/chatbot/health");
export const getChatSessions = () => api.get("/chatbot/sessions");
export const createChatSession = (payload) => api.post("/chatbot/sessions", payload);
export const getChatSession = (id) => api.get(`/chatbot/sessions/${encodeURIComponent(id)}`);
export const deleteChatSession = (id) => api.delete(`/chatbot/sessions/${encodeURIComponent(id)}`);
export const updateChatSession = (id, payload) => api.patch(`/chatbot/sessions/${encodeURIComponent(id)}`, payload);
