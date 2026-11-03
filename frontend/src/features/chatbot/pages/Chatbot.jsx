import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  sendMessage,
  getChatSessions,
  createChatSession,
  getChatSession,
  deleteChatSession,
  updateChatSession,
} from "../api/chatbotApi";
import {
  sendMessage,
  getChatSessions,
  createChatSession,
  getChatSession,
  deleteChatSession,
  updateChatSession,
} from "../api/chatbotApi";
import { useSearchParams } from "react-router-dom";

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
  const value =
    r?.response ??
    r?.answer ??
    r?.message ??
    r?.data?.response ??
    r?.data?.answer ??
    r?.data?.message;
  return typeof value === "string" ? value : JSON.stringify(value ?? r);
}


function extractSources(r) {
  const sources =
    r?.sources ?? r?.data?.sources ?? r?.context?.sources ?? r?.data?.context?.sources;
  const sources =
    r?.sources ?? r?.data?.sources ?? r?.context?.sources ?? r?.data?.context?.sources;
  return Array.isArray(sources) ? sources : [];
}


function loadChats() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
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
    const heading = trimmed.match(/^(#{1,4})\s+(.+)$/);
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
  flushParagraph();
  flushList();
  flushCode();
  return <div className="markdown-message">{blocks}</div>;
}

export default function Chatbot() {
  const [searchParams, setSearchParams] = useSearchParams();
  const documentContext = searchParams.get("document") || "";
  const [chats, setChats] = useState(loadChats);
  const [activeId, setActiveId] = useState(() => loadChats()[0]?.id || null);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mode, setMode] = useState("Tra cứu pháp luật");
  const [showModes, setShowModes] = useState(false);
  const [copied, setCopied] = useState(null);
  const [search, setSearch] = useState("");
  const endRef = useRef(null);
  const textareaRef = useRef(null);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeId) || null,
    [chats, activeId]
  );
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
        .slice(0, 25),
    [chats, search]
  );

  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(chats));
  }, [chats]);

  useEffect(() => {
    const token = localStorage.getItem("token");
    if (!token || token.startsWith("demo-")) return;
    let alive = true;
    getChatSessions()
      .then((response) => {
        const source = response?.data ?? response;
        const records = Array.isArray(source)
          ? source
          : source?.items || source?.sessions || source?.results || source?.data || [];
        if (!alive || !Array.isArray(records) || !records.length) return;
        const remoteChats = records
          .map((session) => ({
            id: String(session.id || session._id || session.sessionId || ""),
            title: session.title || session.name || "Cuộc trò chuyện mới",
            updatedAt: new Date(
              session.updatedAt || session.updated_at || session.createdAt || Date.now()
            ).getTime(),
            messages: (session.messages || session.history || []).map((message) => ({
              role:
                String(message.role || message.sender || "user")
                  .toLowerCase()
                  .includes("assistant") ||
                  String(message.role || message.sender || "").toLowerCase().includes("bot")
                  ? "assistant"
                  : "user",
              text: message.text || message.content || message.message || "",
              sources: message.sources || [],
            })),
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
      })
      .catch(() => { });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, loading]);

  const createChat = async () => {
    const token = localStorage.getItem("token");
    let chat = makeChat();
    if (token && !token.startsWith("demo-")) {
      try {
        const response = await createChatSession({ title: chat.title });
        const session = response?.data || response?.session || response;
        const remoteId = session?.id || session?._id || session?.sessionId;
        if (remoteId)
          chat = {
            ...chat,
            id: String(remoteId),
            title: session.title || chat.title,
            remote: true,
          };
      } catch { }
      if (remoteId)
        chat = {
          ...chat,
          id: String(remoteId),
          title: session.title || chat.title,
          remote: true,
        };
    } catch { }
  }
  setChats((prev) => [chat, ...prev]);
  setActiveId(chat.id);
  setInput("");
  setMobileSidebar(false);
  setTimeout(() => textareaRef.current?.focus(), 50);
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
  setActiveId(id);
  setMobileSidebar(false);
  setInput("");
  const selected = chats.find((chat) => chat.id === id);
  if (selected?.remote) {
    try {
      const response = await getChatSession(id);
      const session = response?.data || response?.session || response;
      const history = session?.messages || session?.history || session?.chatHistory;
      if (Array.isArray(history)) {
        updateChat(id, (chat) => ({
          ...chat,
          title: session.title || chat.title,
          messages: history.map((message) => ({
            role:
              String(message.role || message.sender || "user")
                .toLowerCase()
                .includes("assistant") ||
                String(message.role || message.sender || "").toLowerCase().includes("bot")
                ? "assistant"
                : "user",
            text: message.text || message.content || message.message || "",
            sources: message.sources || [],
          })),
        }));
      }
    } catch { }
  }
};


const deleteChat = async (id) => {
  const chat = chats.find((item) => item.id === id);
  if (chat?.remote) {
    try {
      await deleteChatSession(id);
    } catch (error) {
      window.alert(`Không thể xóa phiên chat trên máy chủ: ${error.message}`);
      return;
    }
    try {
      await deleteChatSession(id);
    } catch (error) {
      window.alert(`Không thể xóa phiên chat trên máy chủ: ${error.message}`);
      return;
    }
  }
  setChats((prev) => prev.filter((c) => c.id !== id));
  if (id === activeId) {
    setActiveId(chats.find((c) => c.id !== id)?.id || null);
  }
  setChats((prev) => prev.filter((c) => c.id !== id));
  if (id === activeId) {
    setActiveId(chats.find((c) => c.id !== id)?.id || null);
  }
};

const updateChat = (id, updater) =>
  setChats((prev) => prev.map((c) => (c.id === id ? updater(c) : c)));

const updateChat = (id, updater) =>
  setChats((prev) => prev.map((c) => (c.id === id ? updater(c) : c)));

const submit = async (e, preset) => {
  e?.preventDefault();
  const text = (preset ?? input).trim();
  if (!text || loading) return;
  e?.preventDefault();
  const text = (preset ?? input).trim();
  if (!text || loading) return;
  let chatId = activeId;
  let createdRemoteSession = false;
  if (!chatId) {
    let chat = {
      ...makeChat(),
      title: text.slice(0, 42),
      messages: [{ role: "user", text }],
    };
    let chat = {
      ...makeChat(),
      title: text.slice(0, 42),
      messages: [{ role: "user", text }],
    };
    const token = localStorage.getItem("token");
    if (token && !token.startsWith("demo-")) {
      try {
        const response = await createChatSession({ title: text.slice(0, 60) });
        const session = response?.data || response?.session || response;
        const remoteId = session?.id || session?._id || session?.sessionId;
        if (remoteId) {
          chat = { ...chat, id: String(remoteId), remote: true };
          createdRemoteSession = true;
        }
      } catch { }
      if (remoteId) {
        chat = { ...chat, id: String(remoteId), remote: true };
        createdRemoteSession = true;
      }
    } catch { }
  }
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
  const currentChat = chats.find((chat) => chat.id === chatId);
  const r = await sendMessage(text, {
    mode,
    documentContext,
    sessionId: currentChat?.remote || createdRemoteSession ? chatId : undefined,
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
  const r = await sendMessage(text, {
    mode,
    documentContext,
    sessionId: currentChat?.remote || createdRemoteSession ? chatId : undefined,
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
  const updatedChat = chats.find((chat) => chat.id === chatId);
  if (
    (updatedChat?.remote || createdRemoteSession) &&
    (!updatedChat?.messages.length || updatedChat?.title === "Cuộc trò chuyện mới")
  ) {
    updateChatSession(chatId, { title: text.slice(0, 60) }).catch(() => { });
    if (
      (updatedChat?.remote || createdRemoteSession) &&
      (!updatedChat?.messages.length || updatedChat?.title === "Cuộc trò chuyện mới")
    ) {
      updateChatSession(chatId, { title: text.slice(0, 60) }).catch(() => { });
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
          text: `Không thể kết nối với máy chủ AI. ${err?.message || "Vui lòng thử lại sau ít phút."}`,
        },
      ],
    }));
  } finally {
    setLoading(false);
  }
  updateChat(chatId, (c) => ({
    ...c,
    updatedAt: Date.now(),
    messages: [
      ...c.messages,
      {
        role: "assistant",
        error: true,
        retryText: text,
        text: `Không thể kết nối với máy chủ AI. ${err?.message || "Vui lòng thử lại sau ít phút."}`,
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
        className={`chat-sidebar ${mobileSidebar ? "open" : ""} ${sidebarCollapsed ? "collapsed" : ""}`}
      >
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
              className={`chat-sidebar ${mobileSidebar ? "open" : ""} ${sidebarCollapsed ? "collapsed" : ""}`}
            >
              <div className="chat-sidebar-head">
                <div className="chat-brand-info">
                  <span className="brand-badge">LÂM LUẬT AI</span>
                  <span className="brand-sub">Trợ lý Pháp lý</span>
                </div>
                <div className="chat-sidebar-actions">
                  <button
                    className="chat-btn-ghost"
                    onClick={() => setSidebarCollapsed((v) => !v)}
                    title={sidebarCollapsed ? "Mở rộng thanh bên" : "Thu gọn thanh bên"}
                    aria-label="Thu gọn hoặc mở rộng"
                  >
                    {sidebarCollapsed ? "→" : "←"}
                  </button>
                  <button
                    className="chat-btn-ghost mobile-only"
                    onClick={() => setMobileSidebar(false)}
                    aria-label="Đóng"
                  >
                    ×
                  </button>
                </div>
              </div>

              <div className="chat-sidebar-new">
                <button className="new-session-btn" onClick={createChat}>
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
                />
              </div>

              <div className="chat-history-container">
                <span className="chat-history-header">LỊCH SỬ THAM VẤN</span>
                <div className="chat-sessions-list">
                  {visibleChats.length ? (
                    visibleChats.map((chat) => (
                      <div
                        key={chat.id}
                        className={`session-item ${chat.id === activeId ? "active" : ""}`}
                      >
                        <button
                          className="session-select-btn"
                          onClick={() => selectChat(chat.id)}
                          title={chat.title}
                        >
                          <span className="session-title">{chat.title}</span>
                        </button>
                        <button
                          className="session-del-btn"
                          onClick={() => deleteChat(chat.id)}
                          title="Xóa phiên này"
                          aria-label="Xóa phiên"
                        >
                          ×
                        </button>
                      </div>
                    ))
                  ) : (
                    <div className="chat-empty-hint">Chưa có lịch sử trò chuyện.</div>
                  )}
                </div>
              </div>

              <div className="chat-sidebar-footnote">
                <p>
                  Dữ liệu đối chiếu từ Luật Lâm nghiệp 2017 và các văn bản quy phạm hiện hành.
                </p>
              </div>
            </aside>

            {/* Main Conversation Canvas */}
            <section className="chat-canvas">
              {/* Top Control Bar */}
              <header className="chat-top-header">
                <div className="top-left-controls">
                  <button
                    className="mobile-menu-trigger"
                    onClick={() => setMobileSidebar(true)}
                    aria-label="Mở danh sách trò chuyện"
                  >
                    ☰
                  </button>
                  <div className="current-mode-indicator">
                    <span className="mode-dot" />
                    <span className="mode-status">Hệ thống sẵn sàng</span>
                  </div>
                </div>

                <div className="top-right-controls">
                  <div className="mode-dropdown-wrap">
                    <button
                      className="mode-dropdown-trigger"
                      onClick={() => setShowModes((v) => !v)}
                      aria-expanded={showModes}
                    >
                      <span>Chế độ: <b>{mode}</b></span>
                      <span className="dropdown-caret">▾</span>
                    </button>

                    {showModes && (
                      <div className="mode-menu-list">
                        {modes.map((m) => (
                          <button
                            key={m}
                            className={m === mode ? "mode-option active" : "mode-option"}
                            onClick={() => {
                              setMode(m);
                              setShowModes(false);
                            }}
                          >
                            <span>{m}</span>
                            {m === mode && <span className="check-mark">✓</span>}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </header>

              {/* Conversation Scroll Space */}
              <div className="chat-scroll-space">
                <div className="chat-thread-container">
                  {!hasMessages && (
                    <div className="chat-welcome-box">
                      <div className="welcome-kicker">CỔNG DỮ LIỆU & TRỢ LÝ PHÁP LUẬT LÂM NGHIỆP</div>
                      <h1 className="welcome-title">Xin chào, tôi có thể giải đáp gì cho bạn?</h1>
                      <p className="welcome-subtitle">
                        Đặt câu hỏi về các điều khoản, thủ tục khai thác, chuyển đổi mục đích sử dụng hoặc trách nhiệm bảo vệ rừng.
                      </p>

                      <div className="welcome-pillars">
                        <div className="pillar-cell">
                          <b>Dẫn chiếu điều khoản</b>
                          <span>Trích dẫn số hiệu và điều luật áp dụng</span>
                        </div>
                        <div className="pillar-cell">
                          <b>Ngôn ngữ tự nhiên</b>
                          <span>Giải thích dễ hiểu theo tình huống thực tiễn</span>
                        </div>
                        <div className="pillar-cell">
                          <b>Cập nhật liên tục</b>
                          <span>Đối chiếu quy định và các nghị định mới nhất</span>
                        </div>
                      </div>

                      <div className="suggestions-headline">Gợi ý câu hỏi phổ biến:</div>
                      <div className="suggestions-grid">
                        {suggestions.map((s) => (
                          <button
                            key={s.title}
                            className="suggestion-tile"
                            onClick={() => submit(null, s.text)}
                          >
                            <strong className="tile-title">{s.title}</strong>
                            <span className="tile-desc">{s.text}</span>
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
                        <div className="bubble-header">
                          <span className="bubble-author">
                            {m.role === "assistant" ? "LÂM LUẬT AI" : "BẠN"}
                          </span>
                          {m.role === "assistant" && (
                            <span className="bubble-role">Trợ lý Pháp lý</span>
                          )}
                        </div>

                        <div className="bubble-body">
                          <MarkdownMessage text={m.text} />
                        </div>

                        {/* Sources / Citations */}
                        {m.sources?.length > 0 && (
                          <div className="legal-sources-box">
                            <div className="sources-head">
                              <span>Căn cứ pháp lý & Nguồn trích dẫn ({m.sources.length}):</span>
                            </div>
                            <ol className="sources-list">
                              {m.sources.slice(0, 5).map((s, j) => (
                                <li key={j} className="source-row">
                                  <span>
                                    {typeof s === "string"
                                      ? s
                                      : s.title || s.name || s.article || JSON.stringify(s)}
                                  </span>
                                </li>
                              ))}
                            </ol>
                          </div>
                        )}

                        {/* Action Footnotes */}
                        {m.role === "assistant" && !loading && !m.error && (
                          <div className="bubble-footer">
                            <div className="bubble-actions">
                              <button
                                className="bubble-action-btn"
                                onClick={() => copyMessage(m.text, i)}
                              >
                                {copied === i ? "✓ Đã sao chép" : "Sao chép câu trả lời"}
                              </button>
                              <button
                                className="bubble-action-btn"
                                onClick={() => retry(i)}
                              >
                                Thử lại
                              </button>
                            </div>

                            {i === messages.length - 1 && (
                              <div className="followup-strip">
                                <span className="followup-label">Câu hỏi tiếp theo:</span>
                                <div className="followup-buttons">
                                  {followups.map((f) => (
                                    <button
                                      key={f}
                                      className="followup-pill"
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
                          <div className="bubble-footer">
                            <button
                              className="bubble-action-btn retry-btn"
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
                              Thử gửi lại câu hỏi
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
                        <div className="bubble-header">
                          <span className="bubble-author">LÂM LUẬT AI</span>
                          <span className="bubble-role">Đang xử lý</span>
                        </div>
                        <div className="ai-analysing-notice">
                          <span className="pulse-indicator" />
                          <span>Đang tra cứu dữ liệu văn bản pháp luật và phân tích...</span>
                        </div>
                      </div>
                    </div>
                </div>
              )}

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
                >
                  Bỏ ngữ cảnh ×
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
                placeholder={`Nhập câu hỏi pháp luật lâm nghiệp (chế độ: ${mode})...`}
                disabled={loading}
              />
              <div className="composer-bar-bottom">
                <span className="composer-hint">
                  Nhấn Enter để gửi · Shift + Enter để xuống dòng
                </span>
                <button
                  type="submit"
                  className="send-query-btn"
                  disabled={!input.trim() || loading}
                >
                  {loading ? "Đang phản hồi..." : "Gửi câu hỏi →"}
                </button>
              </div>
            </form>

            <div className="composer-disclaimer">
              <span>
                * Thông tin do AI cung cấp nhằm mục đích tham khảo và hỗ trợ tra cứu. Vui lòng đối chiếu với văn bản pháp quy hiện hành khi giải quyết tranh chấp pháp lý.
              </span>
            </div>
          </div>
        </section>
    </div>
  </div>
);
}
