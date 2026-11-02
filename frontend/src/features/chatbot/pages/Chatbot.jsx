import React, { useEffect, useMemo, useRef, useState } from "react";
import { sendMessage, getChatSessions, createChatSession, getChatSession, deleteChatSession, updateChatSession } from "../api/chatbotApi";
import Icon from "../../../components/Icon";
import { useSearchParams } from "react-router-dom";
import {
  STORAGE_KEYS,
  getUserItem,
  setUserItem,
  getCurrentUserId,
} from "../../../utils/userStorage";

const STORAGE_KEY = STORAGE_KEYS.AI_CHATS;
const THEME_KEY = "lam-luat-ai-theme";

const suggestions = [
  { icon: "scale", title: "Tra cứu pháp luật", text: "Quy định về bảo vệ rừng đặc dụng là gì?" },
  { icon: "document", title: "Tóm tắt văn bản", text: "Hãy tóm tắt những nội dung quan trọng của Luật Lâm nghiệp." },
  { icon: "search", title: "Tìm điều khoản", text: "Tôi muốn tìm quy định về điều kiện khai thác rừng." },
  { icon: "bot", title: "Giải thích dễ hiểu", text: "Giải thích quy định pháp luật lâm nghiệp theo cách dễ hiểu." },
];

const followups = [
  "Giải thích nội dung này dễ hiểu hơn",
  "Cho tôi một ví dụ thực tế",
  "Có điều khoản nào liên quan không?",
];

const makeChat = () => ({ id: Date.now().toString(), title: "Cuộc trò chuyện mới", messages: [], updatedAt: Date.now() });

function extractResponse(r) {
  const value = r?.response ?? r?.answer ?? r?.message ?? r?.data?.response ?? r?.data?.answer ?? r?.data?.message;
  return typeof value === "string" ? value : JSON.stringify(value ?? r);
}
function extractSources(r) {
  const sources = r?.sources ?? r?.data?.sources ?? r?.context?.sources ?? r?.data?.context?.sources;
  return Array.isArray(sources) ? sources : [];
}
function loadChats(userId) {
  try {
    const effectiveUserId = userId || getCurrentUserId();
    const saved = getUserItem(STORAGE_KEY, effectiveUserId, []);
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function renderInline(text, keyPrefix = "inline") {
  const parts = String(text || "").split(/(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|\[[^\]]+\]\([^\)]+\))/g);
  return parts.map((part, i) => {
    if (!part) return null;
    const key = `${keyPrefix}-${i}`;
    if (/^`[^`]+`$/.test(part)) return <code key={key} className="md-inline-code">{part.slice(1, -1)}</code>;
    if (/^\*\*[^*]+\*\*$/.test(part) || /^__[^_]+__$/.test(part)) return <strong key={key}>{part.slice(2, -2)}</strong>;
    if (/^\*[^*]+\*$/.test(part) || /^_[^_]+_$/.test(part)) return <em key={key}>{part.slice(1, -1)}</em>;
    const link = part.match(/^\[([^\]]+)\]\(([^\)]+)\)$/);
    if (link) return <a key={key} href={/^(https?:\/\/|mailto:)/i.test(link[2]) ? link[2] : "#"} target="_blank" rel="noreferrer">{link[1]}</a>;
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

function MarkdownMessage({ text }) {
  const source = String(text || "").replace(/\r\n/g, "\n").trim();
  if (!source) return null;
  const lines = source.split("\n"), blocks = [];
  let paragraph = [], list = null, code = null;
  const flushParagraph = () => { if (!paragraph.length) return; const content = paragraph.join(" ").trim(); if (content) blocks.push(<p key={`p-${blocks.length}`}>{renderInline(content, `p-${blocks.length}`)}</p>); paragraph = []; };
  const flushList = () => { if (!list?.items?.length) return; const Tag = list.type === "ol" ? "ol" : "ul"; blocks.push(<Tag key={`list-${blocks.length}`} className="md-list">{list.items.map((item, i) => <li key={i}>{renderInline(item, `li-${i}`)}</li>)}</Tag>); list = null; };
  const flushCode = () => { if (code === null) return; blocks.push(<pre key={`code-${blocks.length}`} className="md-code"><code>{code.join("\n")}</code></pre>); code = null; };
  lines.forEach((line) => {
    const trimmed = line.trim();
    if (/^```/.test(trimmed)) { flushParagraph(); flushList(); if (code === null) code = []; else flushCode(); return; }
    if (code !== null) { code.push(line); return; }
    if (!trimmed) { flushParagraph(); flushList(); return; }
    const heading = trimmed.match(/^(#{1,4})\s+(.+)$/);
    if (heading) { flushParagraph(); flushList(); const Tag = `h${Math.min(heading[1].length, 4)}`; blocks.push(<Tag key={`h-${blocks.length}`}>{renderInline(heading[2], `h-${blocks.length}`)}</Tag>); return; }
    if (/^[-*_]{3,}$/.test(trimmed)) { flushParagraph(); flushList(); blocks.push(<hr key={`hr-${blocks.length}`} />); return; }
    const unordered = trimmed.match(/^[-*+]\s+(.+)$/), ordered = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (unordered || ordered) { flushParagraph(); const type = unordered ? "ul" : "ol"; if (!list || list.type !== type) { flushList(); list = { type, items: [] }; } list.items.push((unordered || ordered)[1]); return; }
    const quote = trimmed.match(/^>\s?(.*)$/);
    if (quote) { flushParagraph(); flushList(); blocks.push(<blockquote key={`q-${blocks.length}`}>{renderInline(quote[1], `q-${blocks.length}`)}</blockquote>); return; }
    paragraph.push(trimmed);
  });
  flushParagraph(); flushList(); flushCode();
  return <div className="markdown-message">{blocks}</div>;
}

export default function Chatbot() {
  const [searchParams, setSearchParams] = useSearchParams();
  const documentContext = searchParams.get("document") || "";
  const currentUserId = getCurrentUserId();
  const [chats, setChats] = useState(() => loadChats(currentUserId));
  const [activeId, setActiveId] = useState(() => loadChats(currentUserId)[0]?.id || null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mode, setMode] = useState("Tra cứu pháp luật");
  const [showModes, setShowModes] = useState(false);
  const [theme, setTheme] = useState(() => localStorage.getItem(THEME_KEY) || "light");
  const [copied, setCopied] = useState(null);
  const [search, setSearch] = useState("");
  const endRef = useRef(null), textareaRef = useRef(null);
  const activeChat = useMemo(() => chats.find((c) => c.id === activeId) || null, [chats, activeId]);
  const messages = activeChat?.messages || [];
  const hasMessages = messages.length > 0;
  const visibleChats = useMemo(() => chats.filter((c) => c.title.toLowerCase().includes(search.toLowerCase())).slice(0, 20), [chats, search]);

  useEffect(() => {
    setUserItem(STORAGE_KEY, chats, currentUserId);
  }, [chats, currentUserId]);

  // Cập nhật lại danh sách chat khi đổi tài khoản
  useEffect(() => {
    const userChats = loadChats(currentUserId);
    setChats(userChats);
    setActiveId(userChats[0]?.id || null);
  }, [currentUserId]);
  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token || token.startsWith("demo-")) return;
    let alive = true;
    getChatSessions().then((response) => {
      const source = response?.data ?? response;
      const records = Array.isArray(source) ? source : source?.items || source?.sessions || source?.results || source?.data || [];
      if (!alive || !Array.isArray(records) || !records.length) return;
      const remoteChats = records.map((session) => ({
        id: String(session.id || session._id || session.sessionId || ""),
        title: session.title || session.name || "Cuộc trò chuyện mới",
        updatedAt: new Date(session.updatedAt || session.updated_at || session.createdAt || Date.now()).getTime(),
        messages: (session.messages || session.history || []).map((message) => ({
          role: String(message.role || message.sender || "user").toLowerCase().includes("assistant") || String(message.role || message.sender || "").toLowerCase().includes("bot") ? "assistant" : "user",
          text: message.text || message.content || message.message || "",
          sources: message.sources || [],
        })),
        remote: true,
      })).filter((chat) => chat.id);
      if (remoteChats.length) {
        setChats((localChats) => {
          const localOnly = localChats.filter((chat) => !remoteChats.some((remote) => remote.id === chat.id));
          return [...remoteChats, ...localOnly];
        });
        setActiveId((current) => current || remoteChats[0].id);
      }
    }).catch(() => { /* Local history remains available when session API is unavailable. */ });
    return () => { alive = false; };
  }, []);
  useEffect(() => { localStorage.setItem(THEME_KEY, theme); }, [theme]);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: "smooth" }); }, [messages, loading]);

  const createChat = async () => {
    const token = localStorage.getItem("token");
    let chat = makeChat();
    if (token && !token.startsWith("demo-")) {
      try {
        const response = await createChatSession({ title: chat.title });
        const session = response?.data || response?.session || response;
        const remoteId = session?.id || session?._id || session?.sessionId;
        if (remoteId) chat = { ...chat, id: String(remoteId), title: session.title || chat.title, remote: true };
      } catch { /* Allow local-only chat if session creation is not available. */ }
    }
    setChats((prev) => [chat, ...prev]); setActiveId(chat.id); setInput(""); setMobileSidebar(false); setTimeout(() => textareaRef.current?.focus(), 50);
  };
  const selectChat = async (id) => {
    setActiveId(id); setMobileSidebar(false); setInput("");
    const selected = chats.find((chat) => chat.id === id);
    if (selected?.remote) {
      try {
        const response = await getChatSession(id);
        const session = response?.data || response?.session || response;
        const history = session?.messages || session?.history || session?.chatHistory;
        if (Array.isArray(history)) updateChat(id, (chat) => ({ ...chat, title: session.title || chat.title, messages: history.map((message) => ({ role: String(message.role || message.sender || "user").toLowerCase().includes("assistant") || String(message.role || message.sender || "").toLowerCase().includes("bot") ? "assistant" : "user", text: message.text || message.content || message.message || "", sources: message.sources || [] })) }));
      } catch { /* Keep the history already shown locally. */ }
    }
  };
  const deleteChat = async (id) => {
    const chat = chats.find((item) => item.id === id);
    if (chat?.remote) {
      try { await deleteChatSession(id); } catch (error) { window.alert(`Không thể xóa phiên chat trên máy chủ: ${error.message}`); return; }
    }
    setChats((prev) => prev.filter((c) => c.id !== id)); if (id === activeId) setActiveId(chats.find((c) => c.id !== id)?.id || null);
  };
  const updateChat = (id, updater) => setChats((prev) => prev.map((c) => c.id === id ? updater(c) : c));

  const submit = async (e, preset) => {
    e?.preventDefault(); const text = (preset ?? input).trim(); if (!text || loading) return;
    let chatId = activeId;
    let createdRemoteSession = false;
    if (!chatId) {
      let chat = { ...makeChat(), title: text.slice(0, 42), messages: [{ role: "user", text }] };
      const token = localStorage.getItem("token");
      if (token && !token.startsWith("demo-")) {
        try {
          const response = await createChatSession({ title: text.slice(0, 60) });
          const session = response?.data || response?.session || response;
          const remoteId = session?.id || session?._id || session?.sessionId;
          if (remoteId) { chat = { ...chat, id: String(remoteId), remote: true }; createdRemoteSession = true; }
        } catch { /* Continue with local-only session if backend session creation fails. */ }
      }
      setChats((prev) => [chat, ...prev]); setActiveId(chat.id); chatId = chat.id;
    } else updateChat(chatId, (c) => ({ ...c, title: c.messages.length ? c.title : text.slice(0, 42), updatedAt: Date.now(), messages: [...c.messages, { role: "user", text }] }));
    setInput(""); setLoading(true);
    try {
      const currentChat = chats.find((chat) => chat.id === chatId);
      const r = await sendMessage(text, { mode, documentContext, sessionId: currentChat?.remote || createdRemoteSession ? chatId : undefined });
      updateChat(chatId, (c) => ({ ...c, updatedAt: Date.now(), messages: [...c.messages, { role: "assistant", text: extractResponse(r), sources: extractSources(r) }] }));
      const updatedChat = chats.find((chat) => chat.id === chatId);
      if ((updatedChat?.remote || createdRemoteSession) && (!updatedChat?.messages.length || updatedChat?.title === "Cuộc trò chuyện mới")) {
        updateChatSession(chatId, { title: text.slice(0, 60) }).catch(() => {});
      }
    } catch (err) {
      updateChat(chatId, (c) => ({ ...c, updatedAt: Date.now(), messages: [...c.messages, { role: "assistant", error: true, retryText: text, text: `Không thể kết nối với trợ lý AI. ${err?.message || "Vui lòng thử lại sau."}` }] }));
    } finally { setLoading(false); }
  };
  const retry = (index) => { const previousUser = [...messages.slice(0, index)].reverse().find((m) => m.role === "user"); if (previousUser) submit(null, previousUser.text); };
  const copyMessage = async (text, index) => { try { await navigator.clipboard.writeText(text); setCopied(index); setTimeout(() => setCopied(null), 1400); } catch {} };
  const handleKeyDown = (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(e); } };
  const modes = ["Tra cứu pháp luật", "Phân tích văn bản", "Tóm tắt văn bản", "Giải thích dễ hiểu"];

  return (
    <div className={`chat-page chatgpt-style ai-theme-${theme}`}>
      <div className="chat-app-shell">
        {mobileSidebar && <button className="chat-backdrop" aria-label="Đóng menu" onClick={() => setMobileSidebar(false)} />}
        <aside className={`chat-sidebar ${mobileSidebar ? "open" : ""} ${sidebarCollapsed ? "collapsed" : ""}`}>
          <div className="chat-sidebar-head">
            <div className="chat-brand"><span className="chat-brand-mark"><Icon name="scale" size={18} /></span><span className="chat-brand-text">Lâm Luật AI</span></div>
            <div className="chat-sidebar-head-actions"><button className="chat-collapse-btn" onClick={() => setSidebarCollapsed((v) => !v)} aria-label={sidebarCollapsed ? "Mở rộng" : "Thu gọn"} title={sidebarCollapsed ? "Mở rộng" : "Thu gọn"}><Icon name="panel" size={17} /></button><button className="chat-mobile-close" onClick={() => setMobileSidebar(false)} aria-label="Đóng"><Icon name="close" size={19} /></button></div>
          </div>
          <button className="new-chat-btn" onClick={createChat} title="Cuộc trò chuyện mới"><span>＋</span><b>Cuộc trò chuyện mới</b></button>
          <div className="chat-sidebar-search"><Icon name="search" size={15} /><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Tìm kiếm cuộc trò chuyện" /><span className="sidebar-search-shortcut">⌘K</span></div>
          <div className="chat-history-label">LỊCH SỬ</div>
          <div className="chat-history">{visibleChats.length ? visibleChats.map((chat) => <div className={`chat-history-item ${chat.id === activeId ? "active" : ""}`} key={chat.id}><button onClick={() => selectChat(chat.id)} title={chat.title}><Icon name="message" size={15} /><span>{chat.title}</span></button><button className="history-delete" onClick={() => deleteChat(chat.id)} aria-label="Xóa"><Icon name="more" size={16} /></button></div>) : <div className="chat-history-empty">Chưa có cuộc trò chuyện.</div>}</div>
          <div className="chat-sidebar-bottom"><div className="rag-note"><span><Icon name="shield" size={15} /></span><div><b>Trợ lý pháp luật</b><small>Tra cứu dựa trên dữ liệu pháp luật lâm nghiệp</small></div></div></div>
        </aside>

        <section className="chat-main">
          <header className="chat-topbar">
            <button className="chat-menu-btn" onClick={() => setMobileSidebar(true)} aria-label="Mở menu"><Icon name="menu" size={21} /></button>
            <div className="chat-top-title"><span className="top-ai-mark"><Icon name="bot" size={18} /></span><div><b>Trợ lý pháp luật</b><small><i className="status-online" /> Đang sẵn sàng</small></div></div>
            <div className="chat-top-actions">
              <button className="ai-theme-btn" onClick={() => setTheme((v) => v === "light" ? "dark" : "light")} title={theme === "light" ? "Bật giao diện tối" : "Bật giao diện sáng"}><Icon name={theme === "light" ? "moon" : "sun"} size={16} /></button>
              <div className="chat-mode-wrap"><button className="chat-mode-btn" onClick={() => setShowModes((v) => !v)}>{mode}<span>⌄</span></button>{showModes && <div className="chat-mode-menu">{modes.map((m) => <button key={m} className={m === mode ? "selected" : ""} onClick={() => { setMode(m); setShowModes(false); }}>{m}{m === mode && <span>✓</span>}</button>)}</div>}</div>
            </div>
          </header>

          <div className="chat-scroll">
            <div className={`chat-content ${hasMessages ? "has-messages" : ""}`}>
              {!hasMessages && <div className="chat-welcome-v2"><div className="welcome-orbit"><div className="welcome-mark"><Icon name="scale" size={30} /></div></div><div className="welcome-eyebrow"><Icon name="spark" size={13}/> LÂM LUẬT · AI LEGAL ASSISTANT</div><h1>Xin chào, tôi có thể giúp gì?</h1><p>Tra cứu văn bản, giải thích điều khoản và biến những quy định khó hiểu thành câu trả lời dễ tiếp cận.</p><div className="welcome-pills"><span><Icon name="book" size={13}/> Có căn cứ pháp lý</span><span><Icon name="search" size={13}/> Tìm theo ngôn ngữ tự nhiên</span><span><Icon name="shield" size={13}/> Ưu tiên nguồn pháp luật</span></div><div className="suggestion-grid-v2">{suggestions.map((s) => <button key={s.title} onClick={() => submit(null, s.text)}><span className="suggestion-icon"><Icon name={s.icon} size={18} /></span><span className="suggestion-copy"><b>{s.title}</b><small>{s.text}</small></span><Icon name="arrow" size={15} /></button>)}</div></div>}
              {messages.map((m, i) => <div key={i} className={`chat-message ${m.role} ${m.error ? "message-error" : ""}`}>
                {m.role === "assistant" && <div className="message-avatar"><Icon name="scale" size={15} /></div>}
                <div className="message-body">
                  {m.role === "assistant" && <div className="message-label"><span>Lâm Luật AI</span><small>Trợ lý pháp luật</small></div>}
                  <div className="message-text"><MarkdownMessage text={m.text} /></div>
                  {m.sources?.length > 0 && <div className="source-box legal-citation"><div className="source-title"><Icon name="book" size={14} /> Căn cứ & nguồn tham khảo</div>{m.sources.slice(0, 5).map((s, j) => <div className="source-item" key={j}><span className="source-index">{j + 1}</span><span>{typeof s === "string" ? s : s.title || s.name || s.article || JSON.stringify(s)}</span></div>)}</div>}
                  {m.role === "assistant" && !loading && !m.error && (
                    <>
                      <div className="message-actions">
                        <button onClick={() => copyMessage(m.text, i)}><Icon name="copy" size={14} /> {copied === i ? "Đã sao chép" : "Sao chép"}</button>
                        <button onClick={() => retry(i)}><Icon name="refresh" size={14} /> Thử lại</button>
                      </div>
                      {i === messages.length - 1 && (
                        <div className="followup-row">
                          <span>Hỏi tiếp</span>
                          {followups.map((f) => <button key={f} onClick={() => submit(null, f)}>{f}</button>)}
                        </div>
                      )}
                    </>
                  )}
                  {m.role === "assistant" && m.error && !loading && (
                    <div className="message-actions">
                      <button onClick={() => submit(null, m.retryText || [...messages.slice(0, i)].reverse().find((x) => x.role === "user")?.text || "")}><Icon name="refresh" size={14} /> Thử gửi lại</button>
                    </div>
                  )}
                </div>
              </div>)}
              {loading && <div className="chat-message assistant"><div className="message-avatar"><Icon name="scale" size={15} /></div><div className="message-body"><div className="message-label"><span>Lâm Luật AI</span><small>Đang suy nghĩ</small></div><div className="ai-thinking"><span>Đang phân tích câu hỏi</span><i /><i /><i /></div></div></div>}
              <div ref={endRef} />
            </div>
          </div>

          <div className="chat-composer-area">{documentContext && <div className="chat-context-note"><Icon name="book" size={14}/> Đang hỏi về văn bản: <b>{documentContext}</b><button type="button" onClick={() => setSearchParams((current) => { const next = new URLSearchParams(current); next.delete("document"); return next; })} aria-label="Bỏ ngữ cảnh văn bản">×</button></div>}<form className="chat-composer-v2" onSubmit={submit}><button type="button" className="composer-add" title="Tính năng đính kèm" onClick={() => alert("Đính kèm văn bản sẽ được kết nối với API tài liệu ở bước tiếp theo.")}>＋</button><textarea ref={textareaRef} rows="1" value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={handleKeyDown} placeholder={`Hỏi về ${mode.toLowerCase()}...`} disabled={loading} /><button className="send-btn-v2" type="submit" disabled={!input.trim() || loading} aria-label="Gửi câu hỏi"><Icon name="arrow-up" size={17} /></button></form><div className="composer-tools"><span>Enter gửi · Shift + Enter xuống dòng</span><span>Kiểm chứng với văn bản hiện hành trước khi áp dụng</span></div></div>
        </section>
      </div>
    </div>
  );
}
