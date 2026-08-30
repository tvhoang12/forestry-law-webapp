import api from "../../../services/api";

export const sendMessage = (message, sessionId, history) =>
  api.post("/chatbot/message", { message, sessionId, history });

export const getAiHealth = () => api.get("/chatbot/health");

export const getUserSessions = () => api.get("/chatbot/sessions");

export const createSession = (title) => api.post("/chatbot/sessions", { title });

export const getSessionDetails = (sessionId) => api.get(`/chatbot/sessions/${sessionId}`);

export const deleteSession = (sessionId) => api.delete(`/chatbot/sessions/${sessionId}`);

export const updateSessionTitle = (sessionId, title) =>
  api.patch(`/chatbot/sessions/${sessionId}`, { title });

const API_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000";

export async function sendChatbotMessage(message, sessionId, history) {
  const token = localStorage.getItem("token") || sessionStorage.getItem("token");
  const headers = {
    Accept: "*/*",
    "Content-Type": "application/json",
    "x-user-id": "1",
    "X-API-Key": "flapikey-test-backdoor-dev-key-1234567890",
  };
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const response = await fetch(`${API_URL}/api/chatbot/message`, {
    method: "POST",
    headers,
    body: JSON.stringify({ message, sessionId, history }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || `Request failed: ${response.status}`);
  }

  return data;
}
