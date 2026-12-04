import api from "../../../services/api";

// Lớn hơn thời gian chờ của backend (300 giây) để lỗi 504 thật của máy chủ về tới giao diện.
const CHAT_MESSAGE_TIMEOUT_MS = 320000;

export const sendMessage = (message, options = {}) => {
  const mode = options.mode || "Tra cứu pháp luật";
  const documentContext = options.documentContext || "";
  const prompt = [
    `[Chế độ yêu cầu: ${mode}]`,
    documentContext ? `[Văn bản liên quan: ${documentContext}]` : "",
    String(message || "").trim(),
  ].filter(Boolean).join("\n\n");
  // Backend chờ dịch vụ AI tối đa AI_SERVICE_TIMEOUT = 300 giây; nginx giữ kết nối 310 giây cho route này.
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
