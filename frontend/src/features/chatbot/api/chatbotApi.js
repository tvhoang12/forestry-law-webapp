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

export async function streamMessage(message, options = {}, { onEvent, signal } = {}) {
  const prompt = buildChatMessage(String(message || ""), options);
  let result = null;
  let failure = null;
  await api.stream(
    "/chatbot/message/stream",
    { message: prompt, ...(options.sessionId ? { sessionId: options.sessionId } : {}) },
    {
      signal,
      onEvent: (event, data) => {
        if (event === "done") result = data;
        else if (event === "error") failure = data;
        else onEvent?.(event, data);
      },
    },
  );
  if (failure) {
    const error = new Error(failure.detail || "Lỗi không xác định khi trả lời.");
    error.status = failure.status;
    error.code = failure.code;
    error.data = failure;
    throw error;
  }
  if (!result) throw new Error("Luồng trả lời bị ngắt trước khi hoàn tất. Vui lòng gửi lại câu hỏi.");
  return result;
}

export const getAiHealth = () => api.get("/chatbot/health");
export const getChatSessions = () => api.get("/chatbot/sessions");
export const createChatSession = (payload) => api.post("/chatbot/sessions", payload);
export const getChatSession = (id) => api.get(`/chatbot/sessions/${encodeURIComponent(id)}`);
export const deleteChatSession = (id) => api.delete(`/chatbot/sessions/${encodeURIComponent(id)}`);
export const updateChatSession = (id, payload) => api.patch(`/chatbot/sessions/${encodeURIComponent(id)}`, payload);
