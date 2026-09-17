import React, { useEffect, useState, useRef } from "react";
import {
  sendMessage,
  getAiHealth,
  getUserSessions,
  createSession,
  getSessionDetails,
  deleteSession,
} from "../api/chatbotApi";

export default function Chatbot() {
  const [aiStatus, setAiStatus] = useState({
    loading: true,
    ok: false,
    label: "Đang kiểm tra AI...",
  });

  const [sessionId, setSessionId] = useState(() => {
    return (
      sessionStorage.getItem("current_chat_session_id") ||
      (typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : "sess_" + Date.now())
    );
  });

  const [sessions, setSessions] = useState([]);
  const [isPaidUser, setIsPaidUser] = useState(false);
  const [userTier, setUserTier] = useState("free");

  const [messages, setMessages] = useState([
    {
      role: "assistant",
      text: "Xin chào! Tôi là Trợ lý Pháp luật Lâm nghiệp (Multi-Agent AI). Hệ thống có thể ghi nhớ ngữ cảnh cuộc trò chuyện và giải đáp chi tiết các quy định, điều khoản kèm trích dẫn chính xác.",
      references: [],
    },
  ]);

  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, loading]);

  // Save session ID
  useEffect(() => {
    if (sessionId) {
      sessionStorage.setItem("current_chat_session_id", sessionId);
    }
  }, [sessionId]);

  // Load AI Health & User Sessions
  useEffect(() => {
    getAiHealth()
      .then((s) =>
        setAiStatus({
          loading: false,
          ok: !!s?.ok,
          label: s?.ok ? "Multi-Agent AI Sẵn sàng" : "AI chưa cấu hình Gemini",
        }),
      )
      .catch(() =>
        setAiStatus({
          loading: false,
          ok: false,
          label: "Không kết nối được AI",
        }),
      );

    // Try fetching sessions for logged-in user
    loadUserSessions();
  }, []);

  const loadSessionMessages = async (sId) => {
    const res = await getSessionDetails(sId);
    const sessionData = res?.data || res;
    if (sessionData && sessionData.messages) {
      const loadedMessages = sessionData.messages.map((m) => ({
        role: m.role,
        text: m.content,
        references: m.references || [],
        rewrittenQuery: m.rewrittenQuery,
        retrievalMethod: m.retrievalMethod,
      }));
      setMessages(
        loadedMessages.length > 0
          ? loadedMessages
          : [
              {
                role: "assistant",
                text: "Phiên trò chuyện này chưa có tin nhắn nào.",
                references: [],
              },
            ],
      );
    }
  };

  const loadUserSessions = async () => {
    try {
      const res = await getUserSessions();
      const sessionList = res?.data || res || [];
      if (Array.isArray(sessionList) && sessionList.length > 0) {
        setSessions(sessionList);

        const savedSessionId = sessionStorage.getItem("current_chat_session_id");
        const sessionToLoad = sessionList.find((s) => s.id === savedSessionId) || sessionList[0];
        setSessionId(sessionToLoad.id);
        await loadSessionMessages(sessionToLoad.id);
      }
    } catch {
      // User is not authenticated or the chat database is unavailable.
    }
  };

  const handleNewChat = () => {
    const newId =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : "sess_" + Date.now();
    setSessionId(newId);
    setMessages([
      {
        role: "assistant",
        text: "Xin chào! Đây là phiên trò chuyện mới. Bạn có thể hỏi bất kỳ câu hỏi hoặc tình huống pháp lý lâm nghiệp nào!",
        references: [],
      },
    ]);
  };

  const handleSelectSession = async (sId) => {
    if (sId === sessionId) return;
    setLoading(true);
    setSessionId(sId);
    try {
      await loadSessionMessages(sId);
    } catch (e) {
      console.warn("Could not load session details:", e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteSession = async (e, sId) => {
    e.stopPropagation();
    if (!window.confirm("Bạn có chắc muốn xóa cuộc trò chuyện này?")) return;
    try {
      await deleteSession(sId);
      setSessions((prev) => prev.filter((s) => s.id !== sId));
      if (sId === sessionId) {
        handleNewChat();
      }
    } catch (err) {
      console.error("Error deleting session:", err);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;

    // Prepare recent history for conversational context (last 6 turns)
    const historyPayload = messages
      .filter((m) => m.role === "user" || m.role === "assistant")
      .slice(-6)
      .map((m) => ({
        role: m.role,
        content: m.text,
      }));

    setMessages((m) => [...m, { role: "user", text }]);
    setInput("");
    setLoading(true);

    try {
      const r = await sendMessage(text, sessionId, historyPayload);
      const responseData = r?.data || r;

      const answer =
        responseData?.response ||
        responseData?.answer ||
        responseData?.message ||
        "Đã nhận phản hồi từ AI.";

      const references = responseData?.references || [];
      const rewrittenQuery = responseData?.rewrittenQuery;
      const agentMethod = responseData?.retrievalMethod || "MULTI_AGENT";
      const returnedTier = responseData?.userTier || "free";

      setUserTier(returnedTier);
      if (returnedTier === "paid") setIsPaidUser(true);
      loadUserSessions();

      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          text: answer,
          references,
          rewrittenQuery,
          retrievalMethod: agentMethod,
        },
      ]);
    } catch (e) {
      setMessages((m) => [
        ...m,
        {
          role: "assistant",
          text: `Không thể nhận phản hồi: ${e?.response?.data?.message || e.message}`,
          references: [],
        },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="chat-page">
      <div className="container">
        <div className="chat-shell">
          {/* Sidebar */}
          <aside className="chat-aside">
            <div className="ai-big">✦</div>
            <span className="eyebrow dark">MULTI-AGENT AI</span>
            <h2>Trợ lý Luật Lâm Nghiệp</h2>
            <p>
              Hệ thống Multi-Agent hiểu ngữ cảnh hội thoại, tự động tái cấu trúc
              truy vấn và thẩm định trích dẫn Điều/Khoản luật.
            </p>

            <button className="new-chat-btn" onClick={handleNewChat}>
              <span>+</span> Cuộc trò chuyện mới
            </button>

            {/* Persistent sessions for authenticated users */}
            {sessions.length > 0 && (
              <div className="session-section">
                <div className="session-section-title">Lịch sử trò chuyện</div>
                <div className="session-list">
                  {sessions.map((s) => (
                    <div
                      key={s.id}
                      className={`session-item ${s.id === sessionId ? "active" : ""}`}
                      onClick={() => handleSelectSession(s.id)}
                    >
                      <span className="session-item-title" title={s.title}>
                        💬 {s.title || "Cuộc trò chuyện"}
                      </span>
                      <button
                        className="session-item-del"
                        title="Xóa phiên chat"
                        onClick={(e) => handleDeleteSession(e, s.id)}
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Suggestions */}
            <div className="suggestions">
              <div
                style={{
                  fontSize: "11px",
                  color: "#a2c4b5",
                  fontWeight: "600",
                }}
              >
                GỢI Ý HỎI ĐÁP:
              </div>
              <button
                onClick={() =>
                  setInput("Quy định về bảo vệ rừng đặc dụng là gì?")
                }
              >
                1. Bảo vệ rừng đặc dụng
              </button>
              <button
                onClick={() =>
                  setInput(
                    "Nếu vi phạm quy định về bảo vệ rừng trên thì bị xử phạt thế nào?",
                  )
                }
              >
                2. Xử phạt vi phạm (Hỏi theo ngữ cảnh)
              </button>
              <button
                onClick={() =>
                  setInput("Điều kiện để được khai thác rừng sản xuất?")
                }
              >
                3. Điều kiện khai thác rừng sản xuất
              </button>
            </div>
          </aside>

          {/* Main Chat Window */}
          <section className="chat-window">
            <div className="chat-title">
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                }}
              >
                <div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <b>Trợ lý Pháp luật (LangGraph Multi-Agent)</b>
                    <span
                      className={`tier-tag ${isPaidUser ? "paid" : "free"}`}
                    >
                      {isPaidUser ? "Gói Thành Viên" : "Gói Miễn Phí"}
                    </span>
                  </div>
                  <small>
                    <span
                      className={`online-dot ${aiStatus.ok ? "" : "offline-dot"}`}
                    />{" "}
                    {aiStatus.label}
                  </small>
                </div>
                <div style={{ display: "flex", gap: "8px" }}>
                  <span className="orchestrator-badge">
                    ⚡ Bộ nhớ ngữ cảnh: Bật
                  </span>
                </div>
              </div>
            </div>

            {/* Message Feed */}
            <div className="messages">
              {messages.map((m, i) => (
                <div key={i} className={`bubble-row ${m.role}`}>
                  <div className="bubble">
                    {/* Display Context Query Rewrite Note if present */}
                    {m.rewrittenQuery && m.role === "assistant" && (
                      <div className="rewritten-query-note">
                        🔍 <b>Ngữ cảnh truy vấn:</b> {m.rewrittenQuery}
                      </div>
                    )}

                    {/* Main Message Content */}
                    <div style={{ whiteSpace: "pre-wrap" }}>{m.text}</div>

                    {/* Display References / Citations */}
                    {m.references && m.references.length > 0 && (
                      <div className="references-list">
                        <span
                          style={{
                            fontSize: "10.5px",
                            fontWeight: "600",
                            color: "#27563d",
                            display: "flex",
                            alignItems: "center",
                          }}
                        >
                          📜 Căn cứ trích dẫn:
                        </span>
                        {m.references.map((ref, rIdx) => (
                          <span key={rIdx} className="ref-badge">
                            {ref}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {loading && (
                <div className="bubble-row assistant">
                  <div className="bubble typing">
                    🤖 Multi-Agent đang phân tích ngữ cảnh & tra cứu luật...
                  </div>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            {/* Chat Input Bar */}
            <form className="chat-input" onSubmit={submit}>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Hỏi về quy định, thủ tục, hoặc tiếp tục ngữ cảnh câu hỏi trước..."
                disabled={loading}
              />
              <button
                className="btn btn-primary"
                type="submit"
                disabled={loading}
              >
                Gửi →
              </button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
