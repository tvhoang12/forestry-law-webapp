import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  sendMessage,
  getChatSessions,
  createChatSession,
  getChatSession,
  deleteChatSession,
  updateChatSession,
} from "../api/chatbotApi";
import { useSearchParams } from "react-router-dom";
import { useSessionUser } from "../../../services/session";
import { apiErrorLabel, apiErrorText } from "../../../utils/apiErrors";

const STORAGE_KEY = "lam-luat-ai-chats-v2";

const suggestions = [
  {
    title: "Tra cứu quy định rừng đặc dụng",
    text: "Quy định về bảo vệ và các hoạt động được phép trong rừng đặc dụng là gì?",
  },
  {
    title: "Tóm tắt Luật Lâm nghiệp",
    text: "Hãy tóm tắt những điểm cốt lõi và thẩm quyền quản lý trong Luật Lâm nghiệp 2017.",
  },
  {
    title: "Điều kiện khai thác lâm sản",
    text: "Hồ sơ và điều kiện để hộ gia đình khai thác gỗ rừng trồng được quy định như thế nào?",
  },
  {
    title: "Thủ tục chuyển đổi mục đích sử dụng",
    text: "Nghị định 91/2024 sửa đổi quy định gì về chuyển mục đích sử dụng rừng sang mục đích khác?",
  },
];

const followups = [
  "Giải thích nội dung này một cách đơn giản, dễ hiểu",
  "Cho tôi một ví dụ tình huống áp dụng thực tế",
  "Có điều khoản hoặc thông tư nào hướng dẫn chi tiết không?",
];

const makeChat = () => ({
  id: Date.now().toString(),
  title: "Cuộc trò chuyện mới",
  messages: [],
  updatedAt: Date.now(),
});

function extractResponse(r) {
  const value =
    r?.response ??
    r?.answer ??
    r?.message ??
    r?.data?.response ??
    r?.data?.answer ??
    r?.data?.message;
  return typeof value === "string" ? value : JSON.stringify(value ?? r);
}

function toSourceList(value) {
  if (Array.isArray(value)) return value;
  if (typeof value === "string" && value.trim()) {
    try {
      const parsed = JSON.parse(value);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
}

// The backend returns the cited articles as `references` (and stores them as the
// JSON string `contextReferences`); older payloads used `sources`.
function extractSources(r) {
  const candidates = [
    r?.references,
    r?.sources,
    r?.contextReferences,
    r?.data?.references,
    r?.data?.sources,
    r?.context?.sources,
    r?.data?.context?.sources,
  ];
  for (const candidate of candidates) {
    const list = toSourceList(candidate);
    if (list.length) return list;
  }
  return [];
}

function toChatMessages(history) {
  return history.map((message) => ({
    role:
      String(message.role || message.sender || "user")
        .toLowerCase()
        .includes("assistant") ||
        String(message.role || message.sender || "").toLowerCase().includes("bot")
        ? "assistant"
        : "user",
    text: message.text || message.content || message.message || "",
    sources: extractSources(message),
  }));
}

function readSessionId(response) {
  const session = response?.data || response?.session || response;
  const id = session?.id || session?._id || session?.sessionId;
  return id ? String(id) : "";
}

/**
 * Lỗi của lượt hỏi đáp, hiện trong bong bóng trả lời. Giữ mã lỗi và thông báo thật của máy chủ, ví dụ
 * 503 CHAT_PERSIST_FAILED (câu hỏi chưa lưu, chưa gọi AI) hay 500 CHAT_PERSIST_FAILED (câu trả lời
 * không lưu được nên bị hủy, chưa trừ token).
 */
function chatErrorText(error) {
  const label = apiErrorLabel(error, "LỖI KHI GỬI CÂU HỎI");
  return `**${label}**\n\n${error?.message || "Không rõ nguyên nhân."}`;
}

function loadChats() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function renderInline(text, keyPrefix = "inline") {
  const parts = String(text || "").split(
    /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|\[[^\]]+\]\([^\)]+\))/g
  );
  return parts.map((part, i) => {
    if (!part) return null;
    const key = `${keyPrefix}-${i}`;
    if (/^`[^`]+`$/.test(part))
      return (
        <code key={key} className="md-inline-code">
          {part.slice(1, -1)}
        </code>
      );
    if (/^\*\*[^*]+\*\*$/.test(part) || /^__[^_]+__$/.test(part))
      return <strong key={key}>{part.slice(2, -2)}</strong>;
    if (/^\*[^*]+\*$/.test(part) || /^_[^_]+_$/.test(part))
      return <em key={key}>{part.slice(1, -1)}</em>;
    const link = part.match(/^\[([^\]]+)\]\(([^\)]+)\)$/);
    if (link)
      return (
        <a
          key={key}
          href={/^(https?:\/\/|mailto:)/i.test(link[2]) ? link[2] : "#"}
          target="_blank"
          rel="noreferrer"
        >
          {link[1]}
        </a>
      );
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

function MarkdownMessage({ text }) {
  const source = String(text || "")
    .replace(/\r\n/g, "\n")
    .trim();
  if (!source) return null;
  const lines = source.split("\n"),
    blocks = [];
  let paragraph = [],
    list = null,
    code = null;
  const flushParagraph = () => {
    if (!paragraph.length) return;
    const content = paragraph.join(" ").trim();
    if (content)
      blocks.push(
        <p key={`p-${blocks.length}`}>{renderInline(content, `p-${blocks.length}`)}</p>
      );
    paragraph = [];
  };
  const flushList = () => {
    if (!list?.items?.length) return;
    const Tag = list.type === "ol" ? "ol" : "ul";
    blocks.push(
      <Tag key={`list-${blocks.length}`} className="md-list">
        {list.items.map((item, i) => (
          <li key={i}>{renderInline(item, `li-${i}`)}</li>
        ))}
      </Tag>
    );
    list = null;
  };
  const flushCode = () => {
    if (code === null) return;
    blocks.push(
      <pre key={`code-${blocks.length}`} className="md-code">
        <code>{code.join("\n")}</code>
      </pre>
    );
    code = null;
  };

  lines.forEach((line) => {
    const trimmed = line.trim();
    if (/^```/.test(trimmed)) {
      flushParagraph();
      flushList();
      if (code === null) code = [];
      else flushCode();
      return;
    }
    if (code !== null) {
      code.push(line);
      return;
    }
    if (!trimmed) {
      flushParagraph();
      flushList();
      return;
    }
    const heading = trimmed.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      flushParagraph();
      flushList();
      const Tag = `h${Math.min(heading[1].length, 4)}`;
      blocks.push(
        <Tag key={`h-${blocks.length}`}>{renderInline(heading[2], `h-${blocks.length}`)}</Tag>
      );
      return;
    }
    if (/^[-*_]{3,}$/.test(trimmed)) {
      flushParagraph();
      flushList();
      blocks.push(<hr key={`hr-${blocks.length}`} />);
      return;
    }
    const unordered = trimmed.match(/^[-*+]\s+(.+)$/),
      ordered = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (unordered || ordered) {
      flushParagraph();
      const type = unordered ? "ul" : "ol";
      if (!list || list.type !== type) {
        flushList();
        list = { type, items: [] };
      }
      list.items.push((unordered || ordered)[1]);
      return;
    }
    const quote = trimmed.match(/^>\s?(.*)$/);
    if (quote) {
      flushParagraph();
      flushList();
      blocks.push(
        <blockquote key={`q-${blocks.length}`}>
          {renderInline(quote[1], `q-${blocks.length}`)}
        </blockquote>
      );
      return;
    }
    paragraph.push(trimmed);
  });
  flushParagraph();
  flushList();
  flushCode();
  return <div className="markdown-message">{blocks}</div>;
}

export default function Chatbot() {
  const [searchParams, setSearchParams] = useSearchParams();
  const documentContext = searchParams.get("document") || "";
  // Đăng nhập hay chưa do phiên máy chủ xác nhận (cookie HttpOnly), không dựa vào token lưu ở trình duyệt.
  const sessionUserId = useSessionUser()?.id ?? null;
  const [chats, setChats] = useState(loadChats);
  const [activeId, setActiveId] = useState(() => loadChats()[0]?.id || null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mode, setMode] = useState("Tra cứu pháp luật");
  const [copied, setCopied] = useState(null);
  const [search, setSearch] = useState("");
  // Danh sách phiên trên máy chủ (chỉ khi đã đăng nhập): "idle" | "loading" | "loaded" | "error".
  // Lỗi (vd. 503 CHAT_STORAGE_UNAVAILABLE) được hiện ra, không coi như danh sách rỗng.
  const [remoteList, setRemoteList] = useState({ status: "idle", error: null });
  const [sessionsReload, setSessionsReload] = useState(0);
  // Lỗi khi tạo, mở hoặc đổi tên phiên: { action, error }
  const [sessionError, setSessionError] = useState(null);
  const endRef = useRef(null);
  const textareaRef = useRef(null);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeId) || null,
    [chats, activeId]
  );
  const messages = activeChat?.messages || [];
  const hasMessages = messages.length > 0;
  const visibleChats = useMemo(
    () =>
      chats
        .filter((c) => c.title.toLowerCase().includes(search.toLowerCase()))
        .slice(0, 30),
    [chats, search]
  );

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
  }, [chats]);

  useEffect(() => {
    if (hasMessages) {
      endRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  }, [messages.length, loading, hasMessages]);

  useEffect(() => {
    if (!sessionUserId) {
      setRemoteList({ status: "idle", error: null });
      return undefined;
    }
    let alive = true;
    setRemoteList({ status: "loading", error: null });
    getChatSessions()
      .then((response) => {
        if (!alive) return;
        const source = response?.data ?? response;
        const records = Array.isArray(source)
          ? source
          : source?.items || source?.sessions || source?.results || source?.data;
        if (!Array.isArray(records)) {
          throw new Error("Máy chủ trả danh sách phiên trò chuyện không đúng định dạng.");
        }
        const remoteChats = records
          .map((session) => ({
            id: String(session.id || session._id || session.sessionId || ""),
            title: session.title || session.name || "Cuộc trò chuyện mới",
            updatedAt: new Date(
              session.updatedAt || session.updated_at || session.createdAt || Date.now()
            ).getTime(),
            messages: toChatMessages(session.messages || session.history || []),
            remote: true,
          }))
          .filter((chat) => chat.id);
        if (remoteChats.length) {
          setChats((localChats) => {
            const localOnly = localChats.filter(
              (chat) => !remoteChats.some((remote) => remote.id === chat.id)
            );
            return [...remoteChats, ...localOnly];
          });
          setActiveId((current) => current || remoteChats[0].id);
        }
        setRemoteList({ status: "loaded", error: null });
      })
      .catch((error) => {
        if (alive) setRemoteList({ status: "error", error });
      });
    return () => {
      alive = false;
    };
  }, [sessionUserId, sessionsReload]);

  const createChat = async () => {
    setSessionError(null);
    let chat = makeChat();
    if (sessionUserId) {
      // Đã đăng nhập: phiên phải được tạo trên máy chủ; lỗi thì báo, không tạo cuộc trò chuyện chỉ có ở trình duyệt.
      try {
        const response = await createChatSession({ title: chat.title });
        const remoteId = readSessionId(response);
        if (!remoteId) throw new Error("Máy chủ không trả về mã phiên trò chuyện mới.");
        const session = response?.data || response?.session || response;
        chat = { ...chat, id: remoteId, title: session?.title || chat.title, remote: true };
      } catch (error) {
        setSessionError({ action: "Không tạo được cuộc trò chuyện mới", error });
        return;
      }
    }
    setChats((prev) => [chat, ...prev]);
    setActiveId(chat.id);
    setInput("");
    setMobileSidebar(false);
    setTimeout(() => textareaRef.current?.focus(), 50);
  };

  const selectChat = async (id) => {
    setActiveId(id);
    setMobileSidebar(false);
    setInput("");
    setSessionError(null);
    const selected = chats.find((chat) => chat.id === id);
    if (selected?.remote) {
      try {
        const response = await getChatSession(id);
        const session = response?.data || response?.session || response;
        const history = session?.messages || session?.history || session?.chatHistory;
        if (!Array.isArray(history)) {
          throw new Error("Máy chủ trả phiên trò chuyện không kèm danh sách tin nhắn.");
        }
        updateChat(id, (chat) => ({
          ...chat,
          title: session.title || chat.title,
          messages: toChatMessages(history),
        }));
      } catch (error) {
        // 503 CHAT_STORAGE_UNAVAILABLE, 500 CHAT_DATA_INVALID, 403, 404...: nội dung đang hiện là bản lưu trên trình duyệt.
        setSessionError({ action: "Không tải được nội dung phiên trò chuyện từ máy chủ", error });
      }
    }
  };

  const deleteChat = async (id) => {
    const chat = chats.find((item) => item.id === id);
    if (chat?.remote) {
      try {
        await deleteChatSession(id);
      } catch (error) {
        window.alert(`Không thể xóa phiên chat trên máy chủ: ${apiErrorText(error, "Lỗi không rõ.")}`);
        return;
      }
    }
    setChats((prev) => prev.filter((c) => c.id !== id));
    if (id === activeId) {
      setActiveId(chats.find((c) => c.id !== id)?.id || null);
    }
  };

  const updateChat = (id, updater) =>
    setChats((prev) => prev.map((c) => (c.id === id ? updater(c) : c)));

  const submit = async (e, preset) => {
    e?.preventDefault();
    const text = (preset ?? input).trim();
    if (!text || loading) return;
    setSessionError(null);
    let chatId = activeId;
    const existing = chats.find((chat) => chat.id === chatId);
    if (!existing) {
      const chat = {
        ...makeChat(),
        title: text.slice(0, 42),
        messages: [{ role: "user", text }],
      };
      setChats((prev) => [chat, ...prev]);
      setActiveId(chat.id);
      chatId = chat.id;
    } else {
      updateChat(chatId, (c) => ({
        ...c,
        title: c.messages.length ? c.title : text.slice(0, 42),
        updatedAt: Date.now(),
        messages: [...c.messages, { role: "user", text }],
      }));
    }
    setInput("");
    setLoading(true);
    try {
      let remoteSessionId = existing?.remote ? chatId : "";
      if (!remoteSessionId && sessionUserId) {
        // Cuộc trò chuyện chưa có trên máy chủ: tạo phiên trước. Lịch sử hội thoại gửi cho AI do máy
        // chủ đọc từ phiên đã lưu, trình duyệt không gửi lịch sử. Tạo phiên lỗi thì báo lỗi, không gửi câu hỏi.
        const response = await createChatSession({ title: text.slice(0, 60) });
        const createdId = readSessionId(response);
        if (!createdId) throw new Error("Máy chủ không trả về mã phiên trò chuyện mới.");
        const localId = chatId;
        setChats((prev) =>
          prev.map((c) => (c.id === localId ? { ...c, id: createdId, remote: true } : c))
        );
        setActiveId((current) => (current === localId ? createdId : current));
        chatId = createdId;
        remoteSessionId = createdId;
      }
      const r = await sendMessage(text, {
        mode,
        documentContext,
        sessionId: remoteSessionId || undefined,
      });
      updateChat(chatId, (c) => ({
        ...c,
        updatedAt: Date.now(),
        messages: [
          ...c.messages,
          {
            role: "assistant",
            text: extractResponse(r),
            sources: extractSources(r),
          },
        ],
      }));
      if (existing?.remote && !existing.messages.length && existing.title === "Cuộc trò chuyện mới") {
        updateChatSession(chatId, { title: text.slice(0, 60) }).catch((error) =>
          setSessionError({ action: "Không đổi được tên phiên trò chuyện trên máy chủ", error })
        );
      }
    } catch (err) {
      updateChat(chatId, (c) => ({
        ...c,
        updatedAt: Date.now(),
        messages: [
          ...c.messages,
          {
            role: "assistant",
            error: true,
            retryText: text,
            text: chatErrorText(err),
          },
        ],
      }));
    } finally {
      setLoading(false);
    }
  };

  const retry = (index) => {
    const previousUser = [...messages.slice(0, index)]
      .reverse()
      .find((m) => m.role === "user");
    if (previousUser) submit(null, previousUser.text);
  };

  const copyMessage = async (text, index) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(index);
      setTimeout(() => setCopied(null), 1400);
    } catch { }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      submit(e);
    }
  };

  const modes = [
    "Tra cứu pháp luật",
    "Phân tích điều khoản",
    "Tóm tắt văn bản",
    "Giải thích dễ hiểu",
  ];

  return (
    <div className="chat-workbench">
      <div className="chat-layout">
        {/* Mobile Backdrop */}
        {mobileSidebar && (
          <button
            className="chat-backdrop"
            aria-label="Đóng danh sách cuộc trò chuyện"
            onClick={() => setMobileSidebar(false)}
          />
        )}

        {/* Sidebar */}
        <aside
          className={`chat-sidebar ${mobileSidebar ? "open" : ""} ${sidebarCollapsed ? "collapsed" : ""
            }`}
        >
          <div className="chat-sidebar-head">
            <div className="chat-brand-info">
              <span className="brand-badge">LÂM LUẬT AI</span>
              <span className="brand-sub">Trợ lý Pháp lý</span>
            </div>
            <div className="chat-sidebar-actions">
              <button
                type="button"
                className="chat-btn-ghost"
                onClick={() => setSidebarCollapsed((v) => !v)}
                title={sidebarCollapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
                aria-label="Thu gọn hoặc mở rộng"
              >
                {sidebarCollapsed ? "→" : "←"}
              </button>
              <button
                type="button"
                className="chat-btn-ghost mobile-only"
                onClick={() => setMobileSidebar(false)}
                aria-label="Đóng"
              >
                ×
              </button>
            </div>
          </div>

          <div className="chat-sidebar-new">
            <button type="button" className="new-session-btn" onClick={createChat}>
              <span>+ Cuộc trò chuyện mới</span>
            </button>
          </div>


          <div className="chat-sidebar-filter">
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm kiếm phiên trò chuyện..."
              aria-label="Tìm kiếm lịch sử"
              className="font-mono"
            />
          </div>

          <div className="chat-history-container">
            <div className="chat-history-header-row font-mono">
              <span className="chat-history-header">LỊCH SỬ  TƯ VẤN</span>
              {visibleChats.length > 0 && (
                <span className="chat-history-count num font-mono">({visibleChats.length})</span>
              )}
            </div>
            <div className="chat-sessions-list">
              {remoteList.status === "loading" && (
                <div className="chat-empty-hint font-mono">ĐANG TẢI LỊCH SỬ TỪ MÁY CHỦ…</div>
              )}
              {remoteList.status === "error" && (
                <div className="alert error font-mono" role="alert">
                  <strong>{apiErrorLabel(remoteList.error, "KHÔNG TẢI ĐƯỢC LỊCH SỬ TRÒ CHUYỆN")}</strong>
                  <div>{remoteList.error?.message}</div>
                  <button
                    type="button"
                    className="alert-retry-btn font-mono"
                    onClick={() => setSessionsReload((value) => value + 1)}
                  >
                    TẢI LẠI
                  </button>
                </div>
              )}
              {visibleChats.length ? (
                visibleChats.map((chat) => (
                  <div
                    key={chat.id}
                    className={`session-item ${chat.id === activeId ? "active" : ""}`}
                  >
                    <button
                      type="button"
                      className="session-select-btn"
                      onClick={() => selectChat(chat.id)}
                      title={chat.title}
                    >
                      <span className="session-title">{chat.title}</span>
                    </button>
                    <button
                      type="button"
                      className="session-del-btn font-mono"
                      onClick={() => deleteChat(chat.id)}
                      title="Xóa phiên này"
                      aria-label="Xóa phiên"
                    >
                      XÓA
                    </button>
                  </div>
                ))
              ) : remoteList.status === "loading" || remoteList.status === "error" ? null : (
                <div className="chat-empty-hint font-mono">CHƯA CÓ LỊCH SỬ THAM VẤN</div>
              )}
            </div>
          </div>

          <div className="chat-sidebar-footnote font-mono">
            <p>
              CƠ SỞ DỮ LIỆU ĐỐI CHIẾU: LUẬT LÂM NGHIỆP 16/2017/QH14 VÀ HỆ THỐNG VĂN BẢN QUY PHẠM HIỆN HÀNH
            </p>
          </div>
        </aside>

        {/* Main Conversation Canvas */}
        <section className="chat-canvas">
          {sidebarCollapsed && (
            <button
              type="button"
              className="expand-sidebar-pill font-mono"
              onClick={() => setSidebarCollapsed(false)}
              title="Mở thanh bên"
              aria-label="Mở thanh bên"
            >
              LỊCH SỬ PHIÊN
            </button>
          )}

          <button
            type="button"
            className="mobile-sidebar-toggle-btn mobile-only font-mono"
            onClick={() => setMobileSidebar(true)}
            aria-label="Mở danh sách trò chuyện"
          >
            LỊCH SỬ PHIÊN
          </button>

          {/* Conversation Scroll Space */}
          <div className="chat-scroll-space">
            <div className="chat-thread-container">
              {sessionError && (
                <div className="alert error font-mono" role="alert">
                  <strong>
                    {sessionError.action} · {apiErrorLabel(sessionError.error, "LỖI")}
                  </strong>
                  <div>{sessionError.error?.message}</div>
                </div>
              )}
              {!hasMessages && (
                <div className="chat-welcome-box">
                  <div className="welcome-doc-tag font-mono">KHÔNG GIAN LÀM VIỆC TƯ VẤN PHÁP LUẬT</div>
                  <h1 className="welcome-title chat-serif-head">Cố vấn Pháp luật Lâm nghiệp</h1>
                  <p className="welcome-subtitle">
                    Tra cứu và đối soát căn cứ pháp luật lâm nghiệp.
                  </p>

                  <div className="welcome-pillars">
                    <div className="pillar-cell">
                      <b className="chat-serif-head">Dẫn chiếu điều khoản</b>
                      <span>Trích dẫn chính xác số hiệu văn bản (16/2017/QH14) và điều luật áp dụng</span>
                    </div>
                    <div className="pillar-cell">
                      <b className="chat-serif-head">Ngôn ngữ tự nhiên</b>
                      <span>Giải thích dễ hiểu, tường minh theo ngữ cảnh thực tiễn thực hiện</span>
                    </div>
                    <div className="pillar-cell">
                      <b className="chat-serif-head">Cập nhật liên tục</b>
                      <span>Đối chiếu quy định, nghị định và thông tư hướng dẫn mới nhất</span>
                    </div>
                  </div>

                  <div className="suggestions-headline font-mono">GỢI Ý CHUYÊN ĐỀ PHÁP LÝ THƯỜNG GẶP</div>
                  <div className="suggestions-grid">
                    {suggestions.map((s) => (
                      <button
                        key={s.title}
                        className="suggestion-tile"
                        onClick={() => submit(null, s.text)}
                      >
                        <strong className="tile-title chat-serif-head">{s.title}</strong>
                        <span className="tile-desc">{s.text}</span>
                        <span className="tile-action font-mono whitespace-nowrap">CHỌN CHUYÊN ĐỀ</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Message List */}
              {messages.map((m, i) => (
                <div
                  key={i}
                  className={`chat-bubble-row ${m.role} ${m.error ? "has-error" : ""}`}
                >
                  <div className="bubble-card">
                    <div className="bubble-header font-mono">
                      <span className="bubble-author font-mono">
                        {m.role === "assistant" ? "LÂM LUẬT AI · CỐ VẤN PHÁP LÝ" : "NGƯỜI DÙNG TRA CỨU"}
                      </span>
                      {m.role === "assistant" && (
                        <span className="bubble-role font-mono">HỒ SƠ TƯ VẤN</span>
                      )}
                    </div>

                    <div className="bubble-body">
                      <MarkdownMessage text={m.text} />
                    </div>

                    {/* Sources / Citations */}
                    {m.sources?.length > 0 && (
                      <div className="legal-sources-box">
                        <div className="sources-head font-mono">
                          <span>CĂN CỨ PHÁP LÝ &amp; TRÍCH LỤC VĂN BẢN QUY PHẠM ({m.sources.length}):</span>
                        </div>
                        <ol className="sources-list">
                          {m.sources.slice(0, 5).map((s, j) => {
                            const raw = typeof s === "string" ? s : s.title || s.name || s.article || JSON.stringify(s);
                            return (
                              <li key={j} className="source-row">
                                <span className="source-text chat-serif-head">{raw}</span>
                              </li>
                            );
                          })}
                        </ol>
                      </div>
                    )}

                    {/* Action Footnotes */}
                    {m.role === "assistant" && !loading && !m.error && (
                      <div className="bubble-footer font-mono">
                        <div className="bubble-actions font-mono">
                          <button
                            className="bubble-action-btn font-mono"
                            onClick={() => copyMessage(m.text, i)}
                          >
                            {copied === i ? "ĐÃ SAO CHÉP" : "SAO CHÉP CÂU TRẢ LỜI"}
                          </button>
                          <button
                            className="bubble-action-btn font-mono"
                            onClick={() => retry(i)}
                          >
                            THỬ LẠI TRUY VẤN
                          </button>
                        </div>

                        {i === messages.length - 1 && (
                          <div className="followup-strip font-mono">
                            <span className="followup-label font-mono">CÂU HỎI TIẾP THEO:</span>
                            <div className="followup-buttons">
                              {followups.map((f) => (
                                <button
                                  key={f}
                                  className="followup-pill font-mono"
                                  onClick={() => submit(null, f)}
                                >
                                  {f}
                                </button>
                              ))}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {m.role === "assistant" && m.error && !loading && (
                      <div className="bubble-footer font-mono">
                        <button
                          className="bubble-action-btn retry-btn font-mono"
                          onClick={() =>
                            submit(
                              null,
                              m.retryText ||
                              [...messages.slice(0, i)]
                                .reverse()
                                .find((x) => x.role === "user")?.text ||
                              ""
                            )
                          }
                        >
                          THỬ GỬI LẠI CÂU HỎI
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              ))}

              {/* Loading State */}
              {loading && (
                <div className="chat-bubble-row assistant loading-row">
                  <div className="bubble-card">
                    <div className="bubble-header font-mono">
                      <span className="bubble-author font-mono">LÂM LUẬT AI</span>
                      <span className="bubble-role font-mono">ĐANG XỬ LÝ</span>
                    </div>
                    <div className="ai-analysing-notice font-mono">
                      <span>ĐANG TRA CỨU DỮ LIỆU VĂN BẢN PHÁP LUẬT VÀ PHÂN TÍCH…</span>
                    </div>
                  </div>
                </div>
              )}

              <div ref={endRef} />
            </div>
          </div>

          {/* Composer Input Area */}
          <div className="chat-composer-box">
            {documentContext && (
              <div className="composer-context-bar">
                <span>
                  Ngữ cảnh văn bản đang mở: <b>{documentContext}</b>
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setSearchParams((current) => {
                      const next = new URLSearchParams(current);
                      next.delete("document");
                      return next;
                    })
                  }
                  aria-label="Xóa ngữ cảnh"
                  className="font-mono"
                >
                  BỎ NGỮ CẢNH
                </button>
              </div>
            )}

            <form className="composer-form" onSubmit={submit}>
              <textarea
                ref={textareaRef}
                rows={2}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder={`Nhập câu hỏi pháp luật lâm nghiệp (chế độ: ${mode})…`}
                disabled={loading}
              />
              <div className="composer-bar-bottom font-mono">
                <span className="composer-hint font-mono">
                  ENTER: GỬI TRUY VẤN · SHIFT + ENTER: XUỐNG DÒNG
                </span>
                <button
                  type="submit"
                  className="send-query-btn font-mono"
                  disabled={!input.trim() || loading}
                >
                  {loading ? "ĐANG PHẢN HỒI…" : "GỬI YÊU CẦU TRA CỨU"}
                </button>
              </div>
            </form>

            <div className="composer-disclaimer font-mono">
              <span>
                *CĂN CỨ PHÁP LÝ DO AI CUNG CẤP NHẰM MỤC ĐÍCH HỖ TRỢ TRA CỨU VÀ ĐỐI CHIẾU VĂN BẢN. VUI LÒNG ĐỐI CHIẾU VỚI CÔNG BÁO VÀ VĂN BẢN CHÍNH THỨC TRƯỚC KHI ÁP DỤNG THỰC TẾ.
              </span>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}