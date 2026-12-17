export const ATTACHMENT_TEXT_LIMIT = 4200;
export const CHAT_MESSAGE_LIMIT = 8000;

const modePrefix = /^\[Chế độ yêu cầu: [^\n]+\]\n\n/;
const documentPrefix = /^\[Văn bản liên quan: ([^\n]+)\]\n\n/;
const attachmentPrefix = /^\[Tệp đính kèm\]\n([^\n]+)\n\[\/Tệp đính kèm\]\n\n/;

export function buildChatMessage(question, { mode = "Tra cứu pháp luật", documentContext, attachment } = {}) {
  return [
    `[Chế độ yêu cầu: ${mode}]`,
    documentContext && `[Văn bản liên quan: ${documentContext}]`,
    attachment && `[Tệp đính kèm]\n${JSON.stringify({
      name: attachment.name, text: attachment.text, ...(attachment.partial ? { partial: true } : {}),
      ...(attachment.size ? { size: attachment.size } : {}),
    })}\n[/Tệp đính kèm]`,
    question.trim(),
  ].filter(Boolean).join("\n\n");
}

export function parseChatMessage(message) {
  let question = message.replace(modePrefix, "");
  const document = question.match(documentPrefix);
  if (document) question = question.slice(document[0].length);
  const match = question.match(attachmentPrefix);
  let attachment;
  if (match) {
    try {
      const data = JSON.parse(match[1]);
      if (typeof data?.name === "string" && typeof data?.text === "string") {
        attachment = {
          name: data.name, text: data.text, partial: data.partial === true,
          size: Number.isSafeInteger(data.size) && data.size > 0 ? data.size : undefined,
        };
        question = question.slice(match[0].length);
      }
    } catch { /* Phiên cũ có thể chứa nội dung gõ tay trùng nhãn. */ }
  }
  return { question, documentContext: document?.[1] || "", attachment };
}
