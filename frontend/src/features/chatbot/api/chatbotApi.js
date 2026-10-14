import api from "../../../services/api";

export const sendMessage = (message, options = {}) => {
  const mode = options.mode || "Tra cứu pháp luật";
  const documentContext = options.documentContext || "";
  const prompt = [
    `[Chế độ yêu cầu: ${mode}]`,
    documentContext ? `[Văn bản liên quan: ${documentContext}]` : "",
    String(message || "").trim(),
  ].filter(Boolean).join("\n\n");
  return api.post("/chatbot/message", { message: prompt });
};

export const getAiHealth = () => api.get("/chatbot/health");
