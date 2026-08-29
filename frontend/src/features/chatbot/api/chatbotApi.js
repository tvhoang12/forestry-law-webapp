import api from "../../../services/api";

export const sendMessage = (message) =>
  api.post("/chatbot/message", { message });
export const getAiHealth = () => api.get("/chatbot/health");

const API_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3000";

export async function sendChatbotMessage(message) {
  const response = await fetch(`${API_URL}/api/chatbot/message`, {
    method: "POST",
    headers: {
      Accept: "*/*",
      "Content-Type": "application/json",
      "x-user-id": "1",
      "X-API-Key": "flapikey-test-backdoor-dev-key-1234567890",
    },
    body: JSON.stringify({ message }),
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.message || `Request failed: ${response.status}`);
  }

  return data; // Keep all fields, not only data.response
}
