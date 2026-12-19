# Plan: Streaming chat cho chatbot (AI engine → backend → frontend → EC2)

## Context
Hiện tại `POST /api/chatbot/message` chờ toàn bộ LangGraph (router → rewrite → retrieve → analyze → synthesis → auditor) chạy xong, có thể tới vài chục giây, rồi mới trả JSON. Người dùng chỉ thấy "Đang tra cứu…". Mục tiêu: stream tiến trình và token câu trả lời qua SSE từ vLLM tới trình duyệt. Endpoint cũ vẫn giữ (API key cho developer, E2E, evaluate_llm.py dùng nó). Logic lưu tin nhắn và trừ token phải giữ nguyên ngữ nghĩa giao dịch.

Đã chốt: stream bản nháp của synthesis. Nếu auditor (gói paid) bác thì gửi sự kiện `replace`, và câu trả lời sinh lại được stream đè lên bản cũ.

## Giao thức sự kiện (SSE, dùng chung cả 3 tầng)
`event: <type>\ndata: <json>\n\n`
- `status` `{stage: "routing"|"retrieving"|"drafting"|"auditing"}`
- `token` `{text}`
- `replace` `{}`: auditor bác bản nháp, client xoá phần đã nhận và nhận token mới
- `done` `{answer, references, rewritten_query, model, usage, ...}` (giống ChatResponse hiện tại)
- `error` `{detail, status}`

Backend thêm vào `done` các trường `sessionId, tokenUsage, quota, outOfTokens, response` (reply cuối đã kèm thông báo hết token), đúng shape mà `sendMessage` đang trả.

## 1. AI engine (FastAPI)
- [llm_service.py](ai-engine/src/services/llm_service.py): thêm `generate_stream(...)`, là sync generator gọi vLLM với `"stream": true, "stream_options": {"include_usage": true}`, đọc từng dòng `data:` qua `urllib` (giữ cách làm hiện tại, không thêm thư viện), yield delta và trả về `LLMResult` cuối có usage. Lọc `<think>…</think>` theo trạng thái khi stream (dùng lại logic của `strip_reasoning`). Provider `local` thì fallback: yield cả khối một lần.
- [multi_agent_graph.py](ai-engine/src/services/multi_agent_graph.py):
  - `_node_legal_synthesis` và `_node_chitchat_service` gọi `generate_stream` khi state có callback `emit`, nếu không có thì gọi `generate` như cũ. Mỗi delta → `emit("token", ...)`. Vòng sinh lại thứ hai (có `critique_feedback`) emit `replace` trước khi stream.
  - Mỗi node emit `status` ở đầu.
  - Thêm `async def chat_stream(...)`: tạo `asyncio.Queue` và đặt `emit` vào state (dùng `loop.call_soon_threadsafe`, vì node chạy trong threadpool), chạy `ainvoke` trong task, yield sự kiện từ queue, cuối cùng yield `done` với cùng dict mà `chat()` đang trả (tách phần build kết quả thành hàm dùng chung).
- [api_v1.py](ai-engine/src/routers/api_v1.py): `POST /rag/chat/stream` → `StreamingResponse(media_type="text/event-stream")`, header `X-Accel-Buffering: no`. Exception → sự kiện `error` (map status qua `_to_http_error`).
- Test: thêm unit test cho parser SSE của vLLM và lọc `<think>`, theo mẫu trong `ai-engine/tests/unit/`.

## 2. Backend (NestJS)
- [chatbot.service.ts](backend/src/modules/chatbot/chatbot.service.ts):
  - Tách phần đầu của `sendMessage` (validate, `checkTokenAllowance`, `saveUserTurn`) và phần cuối (`recordTokenUsage` + `saveAssistantTurn` + build response) thành helper private, để `sendMessage` và `sendMessageStream` dùng chung.
  - Thêm `callAiServiceChatStream(...)`: `fetch` tới `/api/v1/rag/chat/stream`, đọc `response.body` bằng reader, parse SSE và chuyển tiếp `status/token/replace` ra ngoài qua callback. Khi nhận `done` thì validate y như `callAiServiceChat` (usage, model, answer không rỗng). Tách phần validate ra hàm dùng chung.
  - `sendMessageStream(dto, userId, role, write)`: lỗi trước khi gọi AI (quota 429, persist 503) vẫn trả HTTP thường vì chưa ghi header SSE. Sau khi đã mở stream thì lỗi gửi qua sự kiện `error {status, code, detail}`. Client ngắt kết nối (`req.on('close')`) → abort fetch tới AI và không trừ token.
- [chatbot.controller.ts](backend/src/modules/chatbot/chatbot.controller.ts): `POST chatbot/message/stream` với `ChatbotAuthGuard`, dùng `@Res()` để tự ghi `text/event-stream`, `Cache-Control: no-cache`, `X-Accel-Buffering: no`, `res.flushHeaders()`. Dùng POST (không dùng `@Sse` GET) vì cần body và header Authorization. Kiểm tra middleware compression (nếu có) không nén route này.
- Test: thêm unit test cho parser SSE và cho luồng lưu và trừ token khi stream thành công hoặc bị ngắt.

## 3. Nginx
- [frontend/nginx-common.conf](frontend/nginx-common.conf): thêm `location ^~ /api/chatbot/message/stream` với `proxy_buffering off; proxy_cache off; proxy_http_version 1.1; proxy_set_header Connection ""; proxy_read_timeout 310s; gzip off;`. Kiểm tra cả nginx/Caddy ngoài cùng trên EC2 (nếu có) để tắt buffer tương tự.

## 4. Frontend (React)
- [chatbotApi.js](frontend/src/features/chatbot/api/chatbotApi.js): thêm `streamMessage(message, options, {onEvent, signal})` dùng `fetch` (axios không stream được trên trình duyệt). Lấy base URL và token giống [services/api.js](frontend/src/services/api.js), parse SSE bằng `TextDecoder`. Response không phải 2xx → ném lỗi có cùng shape axios để `chatErrorText` vẫn dùng được. Lỗi 401 xử lý refresh token giống interceptor hiện có.
- [Chatbot.jsx](frontend/src/features/chatbot/pages/Chatbot.jsx) (khoảng dòng 816): thay `sendMessage` bằng `streamMessage`:
  - Trước khi gọi thì chèn một assistant message `{streaming: true, text: "", stage}`.
  - `status` → cập nhật nhãn ("Đang tìm điều luật…", "Đang soạn…", "Đang kiểm duyệt…"). `token` → nối text (gom theo `requestAnimationFrame` để không re-render mỗi token). `replace` → xoá text.
  - `done` → thay bằng `displayAnswer(...)` như hiện tại với `extractResponse/extractSources` của payload `done`.
  - `error` hoặc ngắt mạng → giữ nhánh catch hiện tại (khôi phục input, message lỗi).
  - Thêm nút "Dừng" (AbortController). Hiển thị text đang stream bằng renderer markdown sẵn có.
  - Nếu stream lỗi trước khi nhận byte nào (ví dụ proxy chặn) thì fallback về `sendMessage` cũ.
- Demo workspace (`isDemoWorkspace`/preview) giữ đường cũ.

## 5. Triển khai lên EC2 (3.132.102.224)
Làm sau khi bạn xác nhận, vì đây là thay đổi production:
1. Commit trên branch `feat/chat-streaming` chỉ gồm các file của tính năng (working tree đang có nhiều thay đổi RAG chưa commit: không gộp vào). Merge/push `main` theo xác nhận của bạn.
2. `ssh -o KexAlgorithms=curve25519-sha256 ...` → `git pull` → `docker compose build ai-engine backend frontend` → `docker compose up -d`.
3. Không cần biến `.env` mới. Nếu thêm `CHAT_STREAM_ENABLED` thì sửa tay `.env` trên server.

## Verification
- Cục bộ: `pytest ai-engine/tests/unit`, test backend (`npm test` trong backend), `npm run build` frontend.
- `curl -N` vào `http://localhost:8001/api/v1/rag/chat/stream` để thấy token đến dần. Sau đó `curl -N -H "Authorization: Bearer …" .../api/chatbot/message/stream` qua nginx để xác nhận không bị buffer.
- Kiểm tra DB: có tin nhắn assistant và bản ghi trừ token đúng một lần. Ngắt giữa chừng (Ctrl+C) → không trừ token và không có assistant turn.
- Câu chitchat, câu không có ngữ cảnh (`NO_CONTEXT_ANSWER`, 0 token), user paid bị auditor bác (thấy `replace`), user hết quota (429 trước stream).
- Endpoint cũ `/chatbot/message` vẫn chạy (regression).
- Trên EC2: thử trên trình duyệt thật, xem `docker compose logs -f backend ai-engine`.
