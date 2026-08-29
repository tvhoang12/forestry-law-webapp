import React, { useEffect, useState } from "react";
import { sendMessage, getAiHealth } from "../api/chatbotApi";
export default function Chatbot() {
  const [aiStatus, setAiStatus] = useState({
    loading: true,
    ok: false,
    label: "Đang kiểm tra AI...",
  });
  const [messages, setMessages] = useState([
      {
        role: "assistant",
        text: "Xin chào! Tôi là trợ lý pháp luật Lâm Luật. Bạn có thể hỏi tôi về Luật Lâm nghiệp, nghị định, thông tư hoặc một tình huống pháp lý cụ thể.",
      },
    ]),
    [input, setInput] = useState(""),
    [loading, setLoading] = useState(false);
  useEffect(() => {
    getAiHealth()
      .then((s) =>
        setAiStatus({
          loading: false,
          ok: !!s?.ok,
          label: s?.ok ? "AI đang sẵn sàng" : "AI chưa cấu hình Gemini",
        }),
      )
      .catch(() =>
        setAiStatus({
          loading: false,
          ok: false,
          label: "Không kết nối được AI",
        }),
      );
  }, []);
  const submit = async (e) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || loading) return;
    setMessages((m) => [...m, { role: "user", text }]);
    setInput("");
    setLoading(true);
    try {
      const r = await sendMessage(text);
      const answer =
        r?.response ||
        r?.answer ||
        r?.message ||
        r?.data?.response ||
        r?.data?.answer ||
        r?.data?.message ||
        (typeof r === "string" ? r : JSON.stringify(r));
      setMessages((m) => [...m, { role: "assistant", text: answer }]);
    } catch (e) {
      setMessages((m) => [
        ...m,
        { role: "assistant", text: `Không thể nhận phản hồi: ${e.message}` },
      ]);
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="chat-page">
      <div className="container">
        <div className="chat-shell">
          <aside className="chat-aside">
            <div className="ai-big">✦</div>
            <span className="eyebrow dark">TRỢ LÝ AI</span>
            <h2>Hỏi đáp pháp luật lâm nghiệp</h2>
            <p>
              Hãy mô tả câu hỏi càng cụ thể càng tốt. Trợ lý AI sẽ hỗ trợ bạn
              tra cứu và hiểu quy định.
            </p>
            <div className="suggestions">
              <button
                onClick={() =>
                  setInput("Quy định về bảo vệ rừng đặc dụng là gì?")
                }
              >
                Bảo vệ rừng đặc dụng
              </button>
              <button
                onClick={() =>
                  setInput("Điều kiện để được khai thác rừng là gì?")
                }
              >
                Điều kiện khai thác rừng
              </button>
              <button
                onClick={() =>
                  setInput("Tôi cần lưu ý gì khi sử dụng đất lâm nghiệp?")
                }
              >
                Đất lâm nghiệp
              </button>
            </div>
          </aside>
          <section className="chat-window">
            <div className="chat-title">
              <div>
                <b>Trợ lý pháp luật</b>
                <small>
                  <span
                    className={`online-dot ${aiStatus.ok ? "" : "offline-dot"}`}
                  />{" "}
                  {aiStatus.label}
                </small>
              </div>
            </div>
            <div className="messages">
              {messages.map((m, i) => (
                <div key={i} className={`bubble-row ${m.role}`}>
                  <div className="bubble">{m.text}</div>
                </div>
              ))}
              {loading && (
                <div className="bubble-row assistant">
                  <div className="bubble typing">Đang phân tích...</div>
                </div>
              )}
            </div>
            <form className="chat-input" onSubmit={submit}>
              <input
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Nhập câu hỏi của bạn..."
              />
              <button className="btn btn-primary">Gửi →</button>
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
