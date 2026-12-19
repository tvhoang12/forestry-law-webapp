import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  sendMessage,
  streamMessage,
  getChatSessions,
  createChatSession,
  getChatSession,
  deleteChatSession,
  updateChatSession,
} from "../api/chatbotApi";
import { buildChatMessage, CHAT_MESSAGE_LIMIT, parseChatMessage } from "../api/chatbotMessage";
import { Link, useLocation, useNavigate, useOutlet, useSearchParams } from "react-router-dom";
import { useSessionUser } from "../../../services/session";
import { apiErrorLabel } from "../../../utils/apiErrors";
import ChatIcon from "../components/ChatIcon";
import ChatWelcome, { ChatSuggestions } from "../components/ChatWelcome";
import ChatSources, { ChatSourceButtons } from "../components/ChatSources";
import QuestionGuide from "../components/QuestionGuide";
import ChatProcedure from "../components/ChatProcedure";
import ChatAttachment, { AttachmentDetails } from "../components/ChatAttachment";
import { MAX_ATTACHMENT_SIZE, readAttachment } from "../readAttachment";
import { attachedDocumentLookup, isDemoAcknowledgment, noReferenceAnswer, procedureMode, verifiedAnswer } from "../forestryGuides";
import { dateInVietnam, getValidityIndex, needsValidity, validityAnswer } from "../documentValidity";
import { isDemoWorkspace, workspaceLogo, workspaceName } from "../workspaceBrand";
import { SavedDocumentsProvider } from "../../documents/components/SavedDocuments";
import { loadLibraryDocuments } from "../../documents/documentsModel";
import avatar from "../assets/moc-scout-avatar.webp";
import "./Chatbot.css";
import "./Workspace.css";

const modes = ["Tra cứu pháp luật", procedureMode, "Phân tích điều khoản", "Tóm tắt văn bản", "Giải thích dễ hiểu"];
const defaultTitle = "Cuộc trò chuyện mới";
const attachmentQuestion = "Đối chiếu tài liệu này với quy định lâm nghiệp và dẫn căn cứ áp dụng.";

const followups = [
  ["Giải thích đơn giản hơn", "Giải thích nội dung này một cách đơn giản, dễ hiểu"],
  ["Cho ví dụ thực tế", "Cho tôi một ví dụ tình huống áp dụng thực tế"],
  ["Tìm văn bản hướng dẫn", "Có điều khoản hoặc thông tư nào hướng dẫn chi tiết không?"],
];

const makeChat = () => ({
  id: Date.now().toString(),
  title: defaultTitle,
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

function demoAnswer(question, context, attachment, validity, evaluatedAt, previous) {
  const status = validityAnswer(validity, question, context, attachment?.text, evaluatedAt ? dateInVietnam(evaluatedAt) : undefined, previous);
  if (status) return status;
  const answer = verifiedAnswer(question, context);
  if (!attachment) return answer || noReferenceAnswer;
  const draft = attachment.text;
  const evidence = attachedDocumentLookup(question, draft) || answer || verifiedAnswer(question, draft) || verifiedAnswer(draft);
  return {
    ...(evidence || { limited: true }),
    text: evidence
      ? `### Đối chiếu tài liệu\n\nMộc tìm được các căn cứ sau từ nội dung tài liệu và câu hỏi.\n\n${evidence.text}`
      : "### Chưa tìm thấy căn cứ cho tài liệu này\n\nMộc đã đọc tệp. Bạn có thể hỏi cụ thể về số hiệu, điều khoản, yêu cầu hồ sơ hoặc thời hạn cần kiểm tra.",
  };
}

function displayAnswer(text, sources, question, context, preview, attachment, validity, evaluatedAt, previous) {
  if (preview || isDemoAcknowledgment(text)) return demoAnswer(question, context, attachment, validity, evaluatedAt, previous);
  return { text, sources };
}

function answerForClipboard({ text, procedure, sources = [] }) {
  const parts = [text];
  if (procedure) {
    const steps = procedure.steps.map(([title, description], index) => `${index + 1}. ${title} — ${description}`);
    parts.push(procedure.title, steps.join("\n"), procedure.note, procedure.question);
  }
  if (sources.length) {
    const references = sources.map((source, index) => {
      const name = typeof source === "string" ? source : [source?.title, source?.documentTitle].filter(Boolean).join(" · ");
      return `[${index + 1}] ${name}${source?.url ? ` · ${source.url}` : ""}`;
    });
    parts.push(references.join("\n"));
  }
  return parts.filter(Boolean).join("\n\n");
}

function toChatMessages(history, validity) {
  let question = "";
  let context = "";
  let previous = "";
  let attachment;
  return history.map((message) => {
    const assistant = /assistant|bot/i.test(message.role || message.sender || "");
    const text = message.text || message.content || message.message || "";
    if (assistant) {
      return { role: "assistant", ...displayAnswer(text, extractSources(message), question, context, message.preview === true, attachment, validity, message.createdAt, previous) };
    }
    const parsed = parseChatMessage(text);
    previous = [question, context, attachment?.text].filter(Boolean).join(" ");
    question = parsed.question;
    context = parsed.documentContext;
    attachment = parsed.attachment;
    return { role: "user", text: question, attachment };
  });
}

function readSessionId(response) {
  const session = response?.data || response?.session || response;
  const id = session?.id || session?._id || session?.sessionId;
  return id ? String(id) : "";
}

/** Lỗi của lượt hỏi đáp, hiện trong bong bóng trả lời */
const streamStages = {
  routing: "Mộc đang đọc câu hỏi…",
  retrieving: "Mộc đang tìm điều luật liên quan…",
  drafting: "Mộc đang soạn câu trả lời…",
  auditing: "Mộc đang kiểm tra lại trích dẫn…",
};

function chatErrorText(error) {
  const label = apiErrorLabel(error, "LỖI KHI GỬI CÂU HỎI");
  return `**${label}**\n\n${error?.message || "Không rõ nguyên nhân."}`;
}

/** Danh sách phiên từ GET /chatbot/sessions (chưa kèm tin nhắn) */
function toRemoteChats(response, validity) {
  const source = response?.data ?? response;
  const records = Array.isArray(source)
    ? source
    : source?.items || source?.sessions || source?.results || source?.data;
  if (!Array.isArray(records)) {
    throw new Error("Máy chủ trả danh sách phiên trò chuyện không đúng định dạng.");
  }
  return records
    .map((session) => ({
      id: String(session.id || session._id || session.sessionId || ""),
      title: session.title || session.name || defaultTitle,
      updatedAt: new Date(
        session.updatedAt || session.updated_at || session.createdAt || Date.now()
      ).getTime(),
      messages: toChatMessages(session.messages || session.history || [], validity),
      remote: true,
    }))
    .filter((chat) => chat.id);
}

function renderInline(text, keyPrefix, onCitation) {
  const parts = String(text || "").split(
    /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|\*[^*]+\*|_[^_]+_|\[[^\]]+\]\([^\)]+\)|\[\d+\])/g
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
    const citation = part.match(/^\[(\d+)\]$/);
    const open = citation && onCitation?.(Number(citation[1]) - 1);
    if (open) return (
      <button key={key} type="button" className="moc-inline-citation" aria-label={`Mở căn cứ ${citation[1]}`}
        onClick={(event) => open(event.currentTarget)}>{citation[1]}</button>
    );
    return <React.Fragment key={key}>{part}</React.Fragment>;
  });
}

function MarkdownMessage({ text, onCitation }) {
  const source = String(text || "")
    .replace(/\r\n/g, "\n")
    .trim();
  if (!source) return null;
  const lines = source.split("\n"),
    blocks = [];
  let paragraph = [],
    list = null,
    code = null;
  const inline = (value, key) => renderInline(value, key, onCitation);
  const flushParagraph = () => {
    if (!paragraph.length) return;
    const content = paragraph.join(" ").trim();
    if (content)
      blocks.push(
        <p key={`p-${blocks.length}`}>{inline(content, `p-${blocks.length}`)}</p>
      );
    paragraph = [];
  };
  const flushList = () => {
    if (!list?.items?.length) return;
    const Tag = list.type === "ol" ? "ol" : "ul";
    blocks.push(
      <Tag key={`list-${blocks.length}`} className="md-list">
        {list.items.map((item, i) => (
          <li key={i}>{inline(item, `li-${i}`)}</li>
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
        <Tag key={`h-${blocks.length}`}>{inline(heading[2], `h-${blocks.length}`)}</Tag>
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
          {inline(quote[1], `q-${blocks.length}`)}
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

function SessionDialog({ action, onClose, onSave }) {
  const dialog = useRef(null);
  const [title, setTitle] = useState(action.chat.title);
  const [saving, setSaving] = useState(false);
  const rename = action.type === "edit";

  useEffect(() => {
    dialog.current.showModal();
  }, []);

  async function confirm(event) {
    event.preventDefault();
    if (saving || (rename && !title.trim())) return;
    setSaving(true);
    await onSave(action, title.trim());
    dialog.current?.close();
  }

  return (
    <dialog className="moc-session-dialog" ref={dialog} onClose={onClose}
      onCancel={(event) => { if (saving) event.preventDefault(); }} aria-labelledby="moc-dialog-title">
      <form onSubmit={confirm}>
        <h2 id="moc-dialog-title">{rename ? "Đổi tên cuộc trò chuyện" : "Xóa cuộc trò chuyện?"}</h2>
        {rename ? (
          <label className="moc-dialog-field">
            Tên cuộc trò chuyện
            <input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={100} disabled={saving} autoFocus required />
          </label>
        ) : (
          <p>Toàn bộ tin nhắn trong «{action.chat.title}» sẽ bị xóa.</p>
        )}
        <div className="moc-dialog-actions">
          <button type="button" onClick={() => dialog.current.close()} disabled={saving} autoFocus={!rename}>Hủy</button>
          <button type="submit" className={rename ? "moc-dialog-save" : "moc-dialog-delete"} disabled={saving || (rename && !title.trim())}>
            {saving ? "Đang xử lý…" : rename ? "Lưu tên" : "Xóa cuộc trò chuyện"}
          </button>
        </div>
      </form>
    </dialog>
  );
}

export default function Chatbot() {
  const location = useLocation();
  const navigate = useNavigate();
  const path = location.pathname.replace(/\/+$/, "");
  const isChatView = path === "/chatbot";
  const isLibraryView = /^\/documents(?:\/|$)/.test(path);
  const isAccountView = path === "/chatbot/tai-khoan";
  const isNewsView = /^\/news(?:\/|$)/.test(path);
  const isPlansView = /^\/(?:pricing|subscription|payment)(?:\/|$)/.test(path);
  const isPageView = isLibraryView || isAccountView || isNewsView || isPlansView;
  const secondaryTitle = isLibraryView ? "Kho văn bản" : isNewsView ? "Tin tức" : isPlansView ? "Gói dịch vụ" : ({
    "/register": "Đăng ký",
    "/verify-code": "Xác minh",
    "/login": "Đăng nhập",
    "/forgot-password": "Khôi phục tài khoản",
    "/reset-password": "Đặt mật khẩu",
    "/set-password": "Đặt mật khẩu",
  })[path] || "Tài khoản";
  const [searchParams, setSearchParams] = useSearchParams();
  const lastChatSearch = useRef(isChatView ? location.search : "");
  const chatPath = `/chatbot${isChatView ? location.search : lastChatSearch.current}`;
  const outlet = useOutlet({ chatPath });
  const documentContext = isChatView ? searchParams.get("document") || "" : new URLSearchParams(lastChatSearch.current).get("document") || "";
  const sessionUser = useSessionUser();
  const sessionUserId = sessionUser?.id ?? null;
  // Phiên chat chỉ sống trong bộ nhớ của trang; nguồn duy nhất là cơ sở dữ liệu phía máy chủ
  const [chats, setChats] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [messagesLoadingId, setMessagesLoadingId] = useState(null);
  const [input, setInput] = useState(() => location.state?.chatDraft || "");
  const [attachment, setAttachment] = useState(null);
  const [validity, setValidity] = useState(null);
  const [attachmentDialog, setAttachmentDialog] = useState(false);
  const [readingFile, setReadingFile] = useState(null);
  const [composerError, setComposerError] = useState("");
  const [loading, setLoading] = useState(false);
  const [streaming, setStreaming] = useState(null);
  const streamRef = useRef({ text: "", frame: 0, controller: null });
  const [mobileSidebar, setMobileSidebar] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mode, setMode] = useState(() => modes.includes(location.state?.chatMode) ? location.state.chatMode : modes[0]);
  const [sourceView, setSourceView] = useState(null);
  const [questionGuide, setQuestionGuide] = useState(false);
  const [sourceSheet, setSourceSheet] = useState(() => window.matchMedia("(max-width: 1100px)").matches);
  const [creating, setCreating] = useState(false);
  const [sessionAction, setSessionAction] = useState(null);
  const [loginRequired, setLoginRequired] = useState(false);
  const [copied, setCopied] = useState(null);
  const [search, setSearch] = useState("");
  const [remoteList, setRemoteList] = useState({ status: "idle", error: null });
  const [sessionsReload, setSessionsReload] = useState(0);
  const [sessionError, setSessionError] = useState(null);
  const workspaceRef = useRef(null);
  const scrollRef = useRef(null);
  const secondaryScrollRef = useRef(null);
  const guideTriggerRef = useRef(null);
  const attachmentTriggerRef = useRef(null);
  const attachmentReadRef = useRef(null);
  const currentChatRef = useRef(null);
  const textareaRef = useRef(null);
  const sidebarTriggerRef = useRef(null);
  const sidebarCloseRef = useRef(null);
  const sidebarCollapseRef = useRef(null);
  const sidebarExpandRef = useRef(null);
  const sourceTriggerRef = useRef(null);
  const returningWithDraft = useRef(Boolean(location.state?.chatDraft || documentContext));
  // Tài khoản sở hữu dữ liệu đang hiển thị: phản hồi về muộn của tài khoản cũ sẽ bị bỏ qua
  const ownerRef = useRef(sessionUserId);

  useEffect(() => {
    if (isDemoWorkspace) getValidityIndex().then(setValidity);
  }, []);

  useEffect(() => () => attachmentReadRef.current?.abort(), []);
  useEffect(() => { loadLibraryDocuments().catch(() => {}); }, []);

  const stopReadingAttachment = () => {
    attachmentReadRef.current?.abort();
    attachmentReadRef.current = null;
    setReadingFile(null);
  };

  const clearAttachment = () => {
    stopReadingAttachment();
    setAttachment(null);
    setAttachmentDialog(false);
    setComposerError("");
  };

  useLayoutEffect(() => {
    currentChatRef.current = activeId;
  }, [activeId]);

  const activeChat = useMemo(
    () => chats.find((c) => c.id === activeId) || null,
    [chats, activeId]
  );
  const messages = activeChat?.messages || [];
  const visibleSources = sourceView && messages[sourceView.turn]?.sources;
  const hasMessages = messages.length > 0;
  const isLoadingHistory = Boolean(activeId && messagesLoadingId === activeId);
  const visibleChats = useMemo(
    () =>
      chats
        .filter((c) => c.title.toLocaleLowerCase("vi").includes(search.trim().toLocaleLowerCase("vi")))
        .slice(0, 30),
    [chats, search]
  );

  const updateChat = (id, updater) =>
    setChats((prev) => prev.map((c) => (c.id === id ? updater(c) : c)));

  /** Đọc toàn bộ tin nhắn của một phiên từ GET /chatbot/sessions/:id */
  const loadSessionMessages = async (id) => {
    const owner = ownerRef.current;
    setMessagesLoadingId(id);
    try {
      const [response, index] = await Promise.all([getChatSession(id), isDemoWorkspace ? getValidityIndex() : null]);
      if (ownerRef.current !== owner) return;
      const session = response?.data || response?.session || response;
      const history = session?.messages || session?.history || session?.chatHistory;
      if (!Array.isArray(history)) {
        throw new Error("Máy chủ trả phiên trò chuyện không kèm danh sách tin nhắn.");
      }
      updateChat(id, (chat) => ({
        ...chat,
        title: session.title || chat.title,
        messages: toChatMessages(history, index || undefined),
      }));
    } catch (error) {
      if (ownerRef.current !== owner) return;
      if (error?.status === 403 || error?.status === 404) {
        // Phiên không thuộc tài khoản này hoặc đã bị xóa: bỏ khỏi danh sách
        setChats((prev) => prev.filter((chat) => chat.id !== id));
        setActiveId((current) => (current === id ? null : current));
      }
      setSessionError({ action: "Không tải được nội dung phiên trò chuyện từ máy chủ", error });
    } finally {
      setMessagesLoadingId((current) => (current === id ? null : current));
    }
  };

  const hasReadingFile = Boolean(readingFile);
  useEffect(() => {
    const scroll = scrollRef.current;
    if (!scroll) return;
    if (!hasMessages) {
      if (hasReadingFile) scroll.querySelector(".moc-composer .moc-file-card")?.scrollIntoView({ block: "nearest" });
      else scroll.scrollTop = 0;
      return;
    }
    const lastAnswer = scroll.querySelector(".moc-turn:last-of-type.moc-turn-assistant");
    const prior = lastAnswer?.previousElementSibling;
    const fileTurn = prior?.matches(".moc-turn.has-attachment")
      ? prior : scroll.querySelector(".moc-turn-user.has-attachment:last-of-type");
    const target = fileTurn || (!loading && lastAnswer);
    scroll.scrollTop = target
      ? scroll.scrollTop + target.getBoundingClientRect().top - scroll.getBoundingClientRect().top - 16
      : scroll.scrollHeight;
  }, [activeId, messages.length, loading, hasMessages, hasReadingFile, isChatView]);

  useEffect(() => {
    if (secondaryScrollRef.current) secondaryScrollRef.current.scrollTop = 0;
    setMobileSidebar(false);
  }, [path]);

  useLayoutEffect(() => {
    if (!isChatView) {
      stopReadingAttachment();
      setAttachmentDialog(false);
      return;
    }
    lastChatSearch.current = location.search;
    const documentPrompt = location.state?.documentPrompt;
    const restoredDraft = documentPrompt || location.state?.chatDraft;
    if (!restoredDraft) return;
    setInput(restoredDraft);
    setLoginRequired(false);
    setSourceView(null);
    returningWithDraft.current = true;
    if (documentPrompt) {
      setActiveId(null);
      clearAttachment();
    }
    if (modes.includes(location.state?.chatMode)) setMode(location.state.chatMode);
  }, [isChatView, location.key, location.search, location.state]);

  useEffect(() => {
    const previousTitle = document.title;
    document.title = `${workspaceName} | ${isChatView ? "Tra cứu pháp luật lâm nghiệp" : secondaryTitle}`;
    return () => { document.title = previousTitle; };
  }, [isChatView, secondaryTitle]);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 1100px)");
    const update = (event) => setSourceSheet(event.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const viewport = window.visualViewport;
    const workspace = workspaceRef.current;
    if (!viewport || !workspace) return undefined;
    const resize = () => {
      const height = viewport.scale === 1 ? `${Math.floor(viewport.height)}px` : "100%";
      workspace.style.setProperty("--moc-visible-height", height);
    };
    resize();
    viewport.addEventListener("resize", resize);
    return () => viewport.removeEventListener("resize", resize);
  }, []);

  const openSources = (turn, selected, trigger) => {
    sourceTriggerRef.current = trigger;
    setSourceView({ turn, selected });
  };

  const closeSources = () => {
    setSourceView(null);
    requestAnimationFrame(() => sourceTriggerRef.current?.focus());
  };

  const closeSidebar = () => {
    setMobileSidebar(false);
    requestAnimationFrame(() => sidebarTriggerRef.current?.focus());
  };

  useEffect(() => {
    if (!mobileSidebar) return undefined;
    const desktopLayout = window.matchMedia("(min-width: 901px)");
    const closeOnDesktop = (event) => {
      if (event.matches) setMobileSidebar(false);
    };
    desktopLayout.addEventListener("change", closeOnDesktop);
    const focus = requestAnimationFrame(() => sidebarCloseRef.current?.focus());
    const handleEscape = (event) => {
      if (event.key === "Escape" && !event.defaultPrevented && !sessionAction) closeSidebar();
    };
    document.addEventListener("keydown", handleEscape);
    return () => {
      cancelAnimationFrame(focus);
      desktopLayout.removeEventListener("change", closeOnDesktop);
      document.removeEventListener("keydown", handleEscape);
    };
  }, [mobileSidebar, sessionAction]);

  // Mỗi lần tải trang, đổi tài khoản hoặc bấm "Tải lại": bỏ hết dữ liệu đang hiển thị và đọc lại từ máy chủ
  useEffect(() => {
    const previousOwner = ownerRef.current;
    ownerRef.current = sessionUserId;
    setChats([]);
    setActiveId(null);
    setMessagesLoadingId(null);
    setSessionError(null);
    setSessionAction(null);
    setLoginRequired(false);
    setSearch("");
    setSourceView(null);
    if (previousOwner && previousOwner !== sessionUserId) {
      setInput("");
      clearAttachment();
    }
    if (!sessionUserId) {
      setRemoteList({ status: "idle", error: null });
      return undefined;
    }
    let alive = true;
    setRemoteList({ status: "loading", error: null });
    Promise.all([getChatSessions(), isDemoWorkspace ? getValidityIndex() : null])
      .then(([response, index]) => {
        if (!alive) return;
        const remoteChats = toRemoteChats(response, index || undefined);
        setChats(remoteChats);
        setRemoteList({ status: "loaded", error: null });
        if (remoteChats.length && !returningWithDraft.current && !input.trim() && !documentContext && !attachment) {
          setActiveId(remoteChats[0].id);
          loadSessionMessages(remoteChats[0].id);
        }
        returningWithDraft.current = false;
      })
      .catch((error) => {
        if (alive) setRemoteList({ status: "error", error });
      });
    return () => {
      alive = false;
    };
    // loadSessionMessages chỉ đọc ownerRef nên không cần là phụ thuộc
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionUserId, sessionsReload]);

  const createChat = async () => {
    if (creating) return;
    stopReadingAttachment();
    const owner = ownerRef.current;
    setSessionError(null);
    setLoginRequired(false);
    setSourceView(null);
    let chat = null;
    if (sessionUserId) {
      setCreating(true);
      try {
        const response = await createChatSession({ title: defaultTitle });
        if (ownerRef.current !== owner) return;
        const remoteId = readSessionId(response);
        if (!remoteId) throw new Error("Máy chủ không trả về mã phiên trò chuyện mới.");
        const session = response?.data || response?.session || response;
        chat = { ...makeChat(), id: remoteId, title: session?.title || defaultTitle, remote: true };
      } catch (error) {
        if (ownerRef.current === owner) {
          setSessionError({ action: "Không tạo được cuộc trò chuyện mới", error });
          setMobileSidebar(false);
        }
        return;
      } finally {
        setCreating(false);
      }
    }
    if (chat) setChats((prev) => [chat, ...prev]);
    setActiveId(chat?.id ?? null);
    setInput("");
    clearAttachment();
    setSearch("");
    setMobileSidebar(false);
    if (!isChatView) navigate("/chatbot");
    setTimeout(() => textareaRef.current?.focus(), 50);
  };

  const selectChat = (id) => {
    setSourceView(null);
    setActiveId(id);
    if (mobileSidebar) closeSidebar();
    setInput("");
    clearAttachment();
    setLoginRequired(false);
    setSessionError(null);
    if (!isChatView) navigate("/chatbot");
    const selected = chats.find((chat) => chat.id === id);
    if (selected?.remote) loadSessionMessages(id);
  };

  const saveSessionAction = async ({ chat, type }, title) => {
    const { id, remote } = chat;
    const rename = type === "edit";
    const owner = ownerRef.current;
    setSessionError(null);
    try {
      if (remote) {
        if (rename) await updateChatSession(id, { title });
        else await deleteChatSession(id);
      }
    } catch (error) {
      if (ownerRef.current !== owner) return;
      if (rename || error?.status !== 404) {
        setSessionError({ action: rename ? "Không đổi được tên cuộc trò chuyện" : "Không xóa được cuộc trò chuyện", error });
        setMobileSidebar(false);
        return;
      }
    }
    if (ownerRef.current !== owner) return;
    if (rename) {
      updateChat(id, (item) => ({ ...item, title }));
      return;
    }
    setChats((prev) => prev.filter((c) => c.id !== id));
    if (id === activeId) {
      clearAttachment();
      const next = chats.find((c) => c.id !== id);
      setActiveId(next?.id || null);
      if (next?.remote) loadSessionMessages(next.id);
    }
  };

  const submit = async (e, preset, attached = attachment) => {
    e?.preventDefault();
    const text = (preset ?? input).trim();
    if (!text || loading || attachmentReadRef.current || isLoadingHistory || creating || remoteList.status === "loading" || (isDemoWorkspace && !validity)) return;
    const automatic = Boolean(attached && text === attachmentQuestion);
    const lookupContext = automatic ? "" : documentContext;
    if (attached) {
      const excess = buildChatMessage(text, { mode, documentContext: lookupContext, attachment: attached }).length - CHAT_MESSAGE_LIMIT;
      if (excess > 0) {
        const excerpt = attached.text.slice(0, Math.max(0, attached.text.length - excess - 32)).trimEnd();
        if (!excerpt) {
          setInput(text);
          setAttachment(attached);
          setComposerError("Câu hỏi quá dài để gửi cùng tài liệu. Hãy rút ngắn câu hỏi rồi gửi lại.");
          return;
        }
        attached = { ...attached, text: excerpt, partial: true };
      }
    }
    let chatId = activeId;
    const existing = chats.find((chat) => chat.id === chatId);
    const lastUser = existing?.messages.findLast((message) => message.role === "user");
    const priorQuestion = [lastUser?.text, lastUser?.attachment?.text].filter(Boolean).join(" ");
    let local;
    if (isDemoWorkspace && !sessionUserId) local = demoAnswer(text, lookupContext, attached, validity, undefined, priorQuestion);
    else if (!attached && !needsValidity(`${text} ${documentContext}`) && (!sessionUserId || (mode === procedureMode && !existing?.remote && !isDemoWorkspace))) {
      local = verifiedAnswer(text, documentContext);
    }
    if (!sessionUserId && !local) {
      setInput(text);
      setAttachment(attached);
      setLoginRequired(true);
      return;
    }
    setLoginRequired(false);
    setSessionError(null);
    const owner = ownerRef.current;
    const shouldName = !existing || existing.title === defaultTitle;
    const questionTitle = (automatic ? `Đối chiếu ${attached.name}` : text).slice(0, 60).trim();
    const turn = { role: "user", text, attachment: attached };
    if (!existing) {
      const chat = {
        ...makeChat(),
        title: questionTitle,
        messages: [turn],
      };
      setChats((prev) => [chat, ...prev]);
      setActiveId(chat.id);
      chatId = chat.id;
    } else {
      updateChat(chatId, (c) => ({
        ...c,
        updatedAt: Date.now(),
        messages: [...c.messages, turn],
      }));
    }
    setInput("");
    clearAttachment();
    if (local) {
      updateChat(chatId, (chat) => ({ ...chat, messages: [...chat.messages, { role: "assistant", ...local, local: true }] }));
      return;
    }

    setLoading(true);
    try {
      let remoteSessionId = existing?.remote ? chatId : "";
      if (!remoteSessionId) {
        const response = await createChatSession({ title: shouldName ? questionTitle : existing.title });
        if (ownerRef.current !== owner) return;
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
      const payload = { mode, documentContext: lookupContext, attachment: attached, sessionId: remoteSessionId || undefined };
      const live = streamRef.current;
      const controller = new AbortController();
      live.controller = controller;
      live.text = "";
      let gotEvent = false;
      const flush = () => {
        live.frame = 0;
        if (ownerRef.current === owner) setStreaming((current) => current && { ...current, text: live.text });
      };
      setStreaming({ chatId, text: "", stage: "routing" });
      let r;
      try {
        r = await streamMessage(text, payload, {
          signal: controller.signal,
          onEvent: (event, data) => {
            gotEvent = true;
            if (event === "status") setStreaming((current) => current && { ...current, stage: data?.stage || current.stage });
            else if (event === "replace") live.text = "";
            else if (event === "token") live.text += data?.text || "";
            else return;
            if (!live.frame) live.frame = requestAnimationFrame(flush);
          },
        });
      } catch (streamError) {
        const unsupported = !gotEvent && streamError?.name !== "AbortError" && (!streamError?.status || [404, 405].includes(streamError.status));
        if (!unsupported) throw streamError;
        r = await sendMessage(text, payload);
      }
      if (ownerRef.current !== owner) return;
      updateChat(chatId, (c) => ({
        ...c,
        updatedAt: Date.now(),
        messages: [
          ...c.messages,
          { role: "assistant", ...displayAnswer(r?.preview ? "" : extractResponse(r), extractSources(r), text, lookupContext, r?.preview === true, attached, validity, undefined, priorQuestion) },
        ],
      }));
      if (existing?.remote && shouldName) {
        try {
          await updateChatSession(chatId, { title: questionTitle });
          if (ownerRef.current === owner) updateChat(chatId, (chat) => ({ ...chat, title: questionTitle }));
        } catch (error) {
          if (ownerRef.current === owner) setSessionError({ action: "Không đổi được tên phiên trò chuyện trên máy chủ", error });
        }
      }
    } catch (caught) {
      if (ownerRef.current !== owner) return;
      const err = caught?.name === "AbortError" ? new Error("Bạn đã dừng câu trả lời này.") : caught;
      if (currentChatRef.current === chatId) {
        setInput(text);
        setAttachment(attached);
      }
      updateChat(chatId, (c) => ({
        ...c,
        updatedAt: Date.now(),
        messages: [
          ...c.messages,
          {
            role: "assistant",
            error: true,
            text: chatErrorText(err),
          },
        ],
      }));
    } finally {
      const live = streamRef.current;
      if (live.frame) cancelAnimationFrame(live.frame);
      live.frame = 0;
      live.controller = null;
      setStreaming(null);
      setLoading(false);
    }
  };

  const stopStreaming = () => streamRef.current.controller?.abort();

  const selectAttachment = async (file) => {
    stopReadingAttachment();
    const controller = new AbortController();
    attachmentReadRef.current = controller;
    const { signal } = controller;
    const selected = {
      name: file.name.slice(0, 180) || "Tài liệu đính kèm",
      size: file.size,
      originalFile: file.size <= MAX_ATTACHMENT_SIZE ? file : undefined,
    };
    setAttachmentDialog(false);
    setAttachment(null);
    setComposerError("");
    setReadingFile({ ...selected, progress: "Đang đọc tệp…" });
    let result;
    try {
      result = await readAttachment(file, signal, (progress) => {
        if (!signal.aborted) setReadingFile({ ...selected, progress });
      });
    } catch (problem) {
      if (!signal.aborted) {
        const message = problem.message || "";
        attachmentReadRef.current = null;
        setReadingFile({
          ...selected,
          error: /^(Chọn tệp|Không tìm thấy chữ)/.test(message)
            ? message : "Chưa đọc được tệp này. Hãy thử lại với tệp khác hoặc ảnh rõ hơn.",
        });
      }
      return;
    }
    if (signal.aborted) return;
    attachmentReadRef.current = null;
    setReadingFile(null);
    submit(null, input.trim() || attachmentQuestion, { ...selected, ...result });
  };

  const retry = (index) => {
    const previousUser = [...messages.slice(0, index)]
      .reverse()
      .find((m) => m.role === "user");
    if (previousUser) submit(null, previousUser.text, previousUser.attachment ?? null);
  };

  const copyMessage = async (text, index) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(index);
      setTimeout(() => setCopied(null), 1400);
    } catch { }
  };

  const handleKeyDown = (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit(e);
    }
  };

  const selectSuggestion = (text, asProcedure = false) => {
    if (asProcedure) setMode(procedureMode);
    setInput(text);
    setLoginRequired(false);
    textareaRef.current?.focus();
  };

  const applyQuestionGuide = (text) => {
    setQuestionGuide(false);
    if (text) {
      selectSuggestion(text);
      requestAnimationFrame(() => textareaRef.current?.focus());
    } else {
      requestAnimationFrame(() => guideTriggerRef.current?.focus());
    }
  };

  const askAboutCitation = (title, document) => {
    setSourceView(null);
    if (document) setSearchParams((current) => {
      const next = new URLSearchParams(current);
      next.set("document", document);
      return next;
    }, { replace: true });
    selectSuggestion(`Hãy giải thích căn cứ ${title}${document ? ` (${document})` : ""} và nêu rõ trường hợp áp dụng. Dẫn điều, khoản cụ thể.`);
    requestAnimationFrame(() => textareaRef.current?.focus());
  };

  const empty = !hasMessages && !isLoadingHistory;
  const latest = messages.at(-1);
  const nextQuestions = latest?.followups || (latest?.procedure || latest?.local || latest?.limited ? [] : followups);
  const composerDisabled = loading || Boolean(readingFile?.progress) || isLoadingHistory || creating || remoteList.status === "loading" || (isDemoWorkspace && !validity);
  const loginState = { chatDraft: input, chatDocument: documentContext, chatMode: mode };
  const loginAddress = "/login?next=chatbot";
  const accountName = [sessionUser?.firstName, sessionUser?.lastName].filter(Boolean).join(" ") ||
    sessionUser?.fullName || sessionUser?.username || "Tài khoản";
  const composer = (
    <div className="moc-composer">
      {documentContext && (
        <div className="moc-context">
          <ChatIcon name="file" size={16} />
          <span>Văn bản đang hỏi <strong>{documentContext}</strong></span>
          <button type="button" className="moc-icon-button" aria-label="Bỏ văn bản khỏi ngữ cảnh"
            onClick={() => setSearchParams((current) => {
              const next = new URLSearchParams(current);
              next.delete("document");
              return next;
            })}
          ><ChatIcon name="close" size={16} /></button>
        </div>
      )}
      <form className="moc-composer-form" onSubmit={submit}>
        <div className="moc-composer-head">
          <label className="moc-composer-label" htmlFor="moc-question">Câu hỏi cho Mộc</label>
          <div className="moc-composer-tools">
            <button type="button" className="moc-guide-trigger moc-attachment-trigger" ref={attachmentTriggerRef} disabled={composerDisabled}
              onClick={() => setAttachmentDialog(true)} aria-haspopup="dialog"><ChatIcon name="paperclip" size={16} /> Đính kèm</button>
            <button type="button" className="moc-guide-trigger" ref={guideTriggerRef} disabled={composerDisabled}
              onClick={() => setQuestionGuide(true)} aria-haspopup="dialog"><ChatIcon name="sliders" size={16} /> Thêm tình huống</button>
          </div>
        </div>
        {(readingFile || attachment) && (
          <AttachmentDetails attachment={readingFile || attachment} progress={readingFile?.progress} error={readingFile?.error}
            onRemove={() => {
              clearAttachment();
              requestAnimationFrame(() => textareaRef.current?.focus());
            }} />
        )}
        <textarea id="moc-question" ref={textareaRef} rows={2} value={input}
          onChange={(event) => {
            setInput(event.target.value);
            setComposerError("");
          }}
          onPaste={(event) => {
            if (event.clipboardData.getData("text/plain")) return;
            const image = Array.from(event.clipboardData.files).find((file) => file.type.startsWith("image/"));
            if (image) {
              event.preventDefault();
              selectAttachment(image);
            }
          }}
          onKeyDown={handleKeyDown}
          placeholder={attachment ? "Ví dụ: Hồ sơ trong tài liệu này còn thiếu gì?" : "Ví dụ: Khai thác rừng trồng cần hồ sơ gì?"}
          aria-describedby={loginRequired ? "moc-login-notice" : undefined}
          disabled={composerDisabled}
        />
        {composerError && <p className="moc-attachment-warning" role="alert">{composerError}</p>}
        <div className="moc-composer-actions">
          <label className="moc-mode">
            <ChatIcon name="search" size={16} />
            <select value={mode} onChange={(event) => setMode(event.target.value)} disabled={composerDisabled} aria-label="Chế độ trả lời">
              {modes.map((item) => <option key={item}>{item}</option>)}
            </select>
            <ChatIcon name="down" size={16} />
          </label>
          <div className="moc-submit-group">
            <span className="moc-shortcut"><kbd>Enter</kbd> để gửi</span>
            <button type="submit" className="moc-send" disabled={!input.trim() || composerDisabled}>
              <span>{loading ? "Đang tra cứu…" : "Gửi câu hỏi"}</span>
              <ChatIcon name="send" size={16} />
            </button>
          </div>
        </div>
        {loginRequired && (
          <p id="moc-login-notice" className="moc-login-notice" role="status">
            <ChatIcon name="info" size={16} />
            <span><Link to={loginAddress} state={loginState}>Đăng nhập</Link> để gửi câu hỏi này.</span>
          </p>
        )}
      </form>
    </div>
  );

  return (
    <div className="moc-workspace" ref={workspaceRef}>
      {mobileSidebar && (
        <button type="button" className="moc-backdrop" aria-label="Đóng lịch sử trò chuyện" onClick={closeSidebar} tabIndex={-1} />
      )}
      <aside id="moc-history" aria-label="Cuộc trò chuyện"
        className={["moc-sidebar", mobileSidebar && "is-drawer-open", sidebarCollapsed && "is-collapsed"].filter(Boolean).join(" ")}
      >
        <div className="moc-sidebar-top">
          <Link className="moc-brand" to={chatPath}>
            <span className="moc-brand-mark"><img src={workspaceLogo} width="34" height="34" alt="" /></span>
            <div className="moc-sidebar-brand"><strong>{workspaceName}</strong><span>Luật lâm nghiệp</span></div>
          </Link>
          <button type="button" ref={sidebarCollapseRef} className="moc-icon-button moc-collapse-button"
            onClick={() => {
              setSidebarCollapsed(true);
              requestAnimationFrame(() => sidebarExpandRef.current?.focus());
            }}
            title="Thu gọn thanh bên" aria-label="Thu gọn thanh bên"
          ><ChatIcon name="panel" size={20} /></button>
          <button type="button" ref={sidebarCloseRef} className="moc-icon-button moc-drawer-close"
            onClick={closeSidebar} aria-label="Đóng lịch sử"
          ><ChatIcon name="close" size={20} /></button>
        </div>

        <button type="button" className="moc-new-session" onClick={createChat} disabled={creating || loading || remoteList.status === "loading"}>
          <ChatIcon name="plus" size={20} /> {creating ? "Đang tạo cuộc trò chuyện…" : "Cuộc trò chuyện mới"}
        </button>
        <nav className="moc-nav" aria-label={`Không gian ${workspaceName}`}>
          <Link className="moc-library-link" to={chatPath} aria-current={isChatView ? "page" : undefined}>
            <ChatIcon name="message" size={20} /> Hỏi Mộc
          </Link>
          <Link className="moc-library-link" to="/documents" aria-current={isLibraryView ? "page" : undefined}>
            <ChatIcon name="book" size={20} /> Kho văn bản
          </Link>
          <Link className="moc-library-link" to="/news" aria-current={isNewsView ? "page" : undefined}>
            <ChatIcon name="news" size={20} /> Tin tức
          </Link>
          <Link className="moc-library-link" to="/pricing" aria-current={isPlansView ? "page" : undefined}>
            <ChatIcon name="card" size={20} /> Gói dịch vụ
          </Link>
        </nav>

        <div className="moc-history">
          <h2>Lịch sử trò chuyện</h2>
          <label className="moc-history-search">
            <ChatIcon name="search" size={16} />
            <input type="search" value={search} onChange={(event) => setSearch(event.target.value)}
              placeholder="Tìm cuộc trò chuyện" aria-label="Tìm cuộc trò chuyện" />
          </label>
          {remoteList.status === "loading" && <p className="moc-history-hint" role="status">Đang tải lịch sử…</p>}
          {remoteList.status === "error" && (
            <div className="moc-alert" role="alert">
              <strong>{apiErrorLabel(remoteList.error, "Không tải được lịch sử")}</strong>
              <p>{remoteList.error?.message}</p>
              <button type="button" onClick={() => setSessionsReload((value) => value + 1)}>Tải lại</button>
            </div>
          )}
          {visibleChats.length > 0 ? (
            <ul className="moc-history-list">
              {visibleChats.map((chat) => (
                <li key={chat.id} className={chat.id === activeId ? "is-active" : ""}>
                  <button type="button" className="moc-session" onClick={() => selectChat(chat.id)} title={chat.title}
                    aria-current={chat.id === activeId || undefined} disabled={loading || isLoadingHistory}>
                    <ChatIcon name="message" size={16} /><span>{chat.title}</span>
                  </button>
                  <button type="button" className="moc-icon-button moc-session-action"
                    onClick={() => setSessionAction({ type: "edit", chat })} aria-label={`Đổi tên: ${chat.title}`} title="Đổi tên"
                    disabled={loading || messagesLoadingId === chat.id}><ChatIcon name="edit" size={16} /></button>
                  <button type="button" className="moc-icon-button moc-session-action"
                    onClick={() => setSessionAction({ type: "delete", chat })} aria-label={`Xóa: ${chat.title}`} title="Xóa cuộc trò chuyện"
                    disabled={loading || messagesLoadingId === chat.id}><ChatIcon name="trash" size={16} /></button>
                </li>
              ))}
            </ul>
          ) : remoteList.status === "loading" || remoteList.status === "error" ? null : (
            <p className="moc-history-hint">
              {search.trim() ? "Không tìm thấy cuộc trò chuyện." : "Các cuộc trò chuyện đã lưu sẽ hiện ở đây."}
            </p>
          )}
        </div>

        <div className="moc-sidebar-footer">
          <Link className="moc-account" to={sessionUserId ? "/chatbot/tai-khoan" : loginAddress}
            state={sessionUserId ? undefined : loginState} aria-current={isAccountView ? "page" : undefined}>
            <span className="moc-account-icon"><ChatIcon name="user" size={20} /></span>
            <span><strong>{sessionUserId ? accountName : "Đăng nhập"}</strong>
              <small>{sessionUserId ? "Tài khoản của bạn" : "Để lưu lịch sử trò chuyện"}</small></span>
            <ChatIcon name="arrowUpRight" size={16} />
          </Link>
        </div>
      </aside>

      <section className={isChatView && empty ? "moc-canvas is-welcome" : "moc-canvas"} aria-label={isChatView ? "Hỏi đáp pháp luật lâm nghiệp" : secondaryTitle}
        inert={mobileSidebar ? "" : undefined}
      >
        <header className="moc-toolbar">
          <div className="moc-toolbar-title">
            <button type="button" ref={sidebarTriggerRef} className="moc-icon-button moc-history-toggle"
              aria-label="Mở lịch sử trò chuyện" aria-controls="moc-history" aria-expanded={mobileSidebar}
              title="Lịch sử trò chuyện" onClick={() => setMobileSidebar(true)}
            ><ChatIcon name="panel" size={24} /></button>
            {sidebarCollapsed && (
              <button type="button" ref={sidebarExpandRef} className="moc-icon-button moc-desktop-expand"
                aria-label="Mở lịch sử trò chuyện" aria-controls="moc-history" aria-expanded={false} title="Lịch sử trò chuyện"
                onClick={() => {
                  setSidebarCollapsed(false);
                  requestAnimationFrame(() => sidebarCollapseRef.current?.focus());
                }}
              ><ChatIcon name="panel" size={24} /></button>
            )}
            <span className="moc-mobile-title"><img src={workspaceLogo} width="22" height="22" alt="" /><span>{isChatView ? workspaceName : secondaryTitle}</span></span>
            <span className="moc-desktop-title">{isChatView ? "Tra cứu pháp luật" : secondaryTitle}</span>
          </div>
          <div className="moc-toolbar-actions">
            {isChatView ? (
              <Link className="moc-toolbar-link" to={sessionUserId ? "/documents" : loginAddress}
                state={sessionUserId ? undefined : loginState}>
                <ChatIcon name={sessionUserId ? "book" : "user"} size={16} />
                <span>{sessionUserId ? "Kho văn bản" : "Đăng nhập"}</span>
              </Link>
            ) : <Link className="moc-toolbar-link" to={chatPath}><ChatIcon name="arrowLeft" size={16} /> <span>Về hỏi Mộc</span></Link>}
          </div>
        </header>

        {isChatView ? <>
        <div className="moc-scroll" ref={scrollRef}>
          <div className="moc-thread">
            {sessionError && (
              <div className="moc-alert" role="alert">
                <strong>{sessionError.action}</strong>
                <p>{sessionError.error?.message}</p>
              </div>
            )}
            {empty && (
              <>
                <ChatWelcome />
                {composer}
                <ChatSuggestions onSuggest={selectSuggestion} disabled={composerDisabled} />
              </>
            )}
            {isLoadingHistory && !hasMessages && (
              <div className="moc-pending" role="status">
                <span>Đang tải cuộc trò chuyện…</span>
                <div className="moc-skeleton" aria-hidden="true"><i /><i /><i /></div>
              </div>
            )}
            {messages.map((message, index) => {
              const onCitation = (sourceIndex) => message.sources?.[sourceIndex]
                ? (trigger) => openSources(index, sourceIndex, trigger)
                : undefined;
              return (
                <article key={index} className={[
                  "moc-turn", `moc-turn-${message.role}`, message.error && "has-error",
                  message.attachment && "has-attachment", message.attachment && message.text === attachmentQuestion && "attachment-only",
                ].filter(Boolean).join(" ")}>
                  <header className="moc-turn-header">
                    {message.role === "assistant" && <span className="moc-avatar"><img src={avatar} alt="" width="36" height="36" /></span>}
                    <strong>{message.role === "assistant" ? "Mộc" : "Bạn"}</strong>
                  </header>
                  <div className="moc-turn-body">
                    {message.role === "assistant" ? (
                      <div className="moc-answer-text">
                        <MarkdownMessage text={message.text} onCitation={onCitation} />
                        {message.procedure && (
                          <ChatProcedure procedure={message.procedure} renderInline={(value, key) => renderInline(value, key, onCitation)} />
                        )}
                      </div>
                    ) : <>
                      {message.attachment && <AttachmentDetails attachment={message.attachment} />}
                      {(!message.attachment || message.text !== attachmentQuestion) && <p>{message.text}</p>}
                    </>}
                    {message.sources?.length > 0 && (
                      <ChatSourceButtons sources={message.sources} onSelect={(sourceIndex, trigger) => openSources(index, sourceIndex, trigger)} />
                    )}
                    {message.role === "assistant" && !loading && (
                      <div className="moc-turn-actions">
                        {!message.error && (
                          <button type="button" onClick={() => copyMessage(answerForClipboard(message), index)}>
                            <ChatIcon name={copied === index ? "check" : "copy"} size={16} />
                            <span aria-live="polite">{copied === index ? "Đã sao chép" : "Sao chép"}</span>
                          </button>
                        )}
                        {message.error && <button type="button" onClick={() => retry(index)}>
                          <ChatIcon name="retry" size={16} /> Gửi lại câu hỏi
                        </button>}
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
            {loading && streaming?.chatId === activeId && streaming.text ? (
              <article className="moc-turn moc-turn-assistant is-streaming" aria-busy="true">
                <header className="moc-turn-header">
                  <span className="moc-avatar"><img src={avatar} alt="" width="36" height="36" /></span>
                  <strong>Mộc</strong>
                </header>
                <div className="moc-turn-body">
                  <div className="moc-answer-text"><MarkdownMessage text={streaming.text} /></div>
                  <div className="moc-turn-actions">
                    <span role="status">{streamStages[streaming.stage] || streamStages.drafting}</span>
                    <button type="button" onClick={stopStreaming}>Dừng</button>
                  </div>
                </div>
              </article>
            ) : loading && (
              <div className="moc-pending" role="status">
                <div className="moc-turn-header">
                  <span className="moc-avatar"><img src={avatar} alt="" width="36" height="36" /></span>
                  <span>{(streaming && streamStages[streaming.stage]) || "Mộc đang tra cứu văn bản…"}</span>
                  {streaming && <button type="button" className="moc-stop" onClick={stopStreaming}>Dừng</button>}
                </div>
                <div className="moc-skeleton" aria-hidden="true"><i /><i /><i /></div>
              </div>
            )}
            {!loading && latest?.role === "assistant" && !latest.error && nextQuestions.length > 0 && (
              <div className="moc-followups" aria-label="Câu hỏi tiếp theo">
                {nextQuestions.map(([label, text]) => (
                  <button type="button" key={text} onClick={() => selectSuggestion(text, Boolean(latest.followups))}>
                    {label} <ChatIcon name="arrowUpRight" size={16} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
        {!empty && <div className="moc-composer-dock">{composer}</div>}
        <footer className="moc-footnote">
          <ChatIcon name="info" size={16} />
          <span>{isDemoWorkspace ? "Môi trường thử nghiệm · Dùng thông tin giả định." : "Đối chiếu câu trả lời với văn bản chính thức trước khi áp dụng."}</span>
        </footer>
        </> : (
          <div ref={secondaryScrollRef} className={`moc-scroll moc-secondary-view${isPageView ? "" : " moc-auth-view"}`}>
            {isLibraryView ? (
              <SavedDocumentsProvider key={sessionUserId ?? "guest"} userId={sessionUserId}>
                {outlet}
              </SavedDocumentsProvider>
            ) : outlet}
          </div>
        )}
      </section>

      {isChatView && visibleSources?.length > 0 && (
        <ChatSources sources={visibleSources} selected={sourceView.selected}
          onSelect={(selected) => setSourceView({ ...sourceView, selected })}
          onNavigate={() => setSourceView(null)} onAsk={askAboutCitation}
          onClose={closeSources} asSheet={sourceSheet} />
      )}
      {isChatView && questionGuide && <QuestionGuide draft={input} onApply={applyQuestionGuide} />}
      {isChatView && attachmentDialog && (
        <ChatAttachment onClose={() => {
          setAttachmentDialog(false);
          requestAnimationFrame(() => attachmentTriggerRef.current?.focus());
        }} onSelect={selectAttachment} />
      )}
      {sessionAction && (
        <SessionDialog action={sessionAction} onClose={() => setSessionAction(null)} onSave={saveSessionAction} />
      )}
    </div>
  );
}
