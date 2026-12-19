import { workspaceName } from "../workspaceBrand";
import React, { useEffect, useRef } from "react";
import { Link } from "react-router-dom";
import ChatIcon from "./ChatIcon";
import { documentCode, normalizeSearch, useLibraryDocuments } from "../../documents/documentsModel";

const documentNumber = /\d+(?:\/\d{4})?\/[\p{L}\d]+(?:-[\p{L}\d]+)*/u;

function normalizeSource(source) {
  const data = typeof source === "string" ? { title: source } : source || {};
  const raw = data.title || data.name || data.article;
  const label = typeof raw === "string" && raw.trim() ? raw.trim() : "Tài liệu tham chiếu";
  const match = label.match(/^(.+?)\s+\(([^()]+)\)$/);
  const document = typeof data.documentTitle === "string" ? data.documentTitle : match?.[2];
  const title = match?.[1] || label;
  const lookup = data.code || document?.match(documentNumber)?.[0] || label.match(documentNumber)?.[0] || document;
  const url = typeof data.url === "string" && /^https?:\/\/[^\s]+$/i.test(data.url) ? data.url : "";
  return { title, document, lookup, url, documentId: data.documentId, file: data.file, page: data.page, kind: data.kind, excerpt: typeof data.excerpt === "string" ? data.excerpt : "" };
}

export function ChatSourceButtons({ sources, onSelect }) {
  return (
    <div className="moc-source-strip" aria-label="Nguồn của câu trả lời">
      <button type="button" className="moc-source-summary" onClick={(event) => onSelect(0, event.currentTarget)}>
        <ChatIcon name="layers" size={16} /> Căn cứ pháp lý <span>{sources.length}</span>
      </button>
      {sources.slice(0, 2).map((source, index) => (
        <button type="button" className="moc-source-chip" key={index} onClick={(event) => onSelect(index, event.currentTarget)}>
          <span>{index + 1}</span> {normalizeSource(source).title}
        </button>
      ))}
    </div>
  );
}

export default function ChatSources({ sources, selected, onSelect, onClose, onNavigate, onAsk, asSheet }) {
  const { documents: libraryDocuments } = useLibraryDocuments();
  const dialogRef = useRef(null);
  const closeRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (dialog && !dialog.open) dialog.showModal();
    closeRef.current?.focus({ preventScroll: true });
    return () => {
      if (dialog?.open) dialog.close();
    };
  }, [asSheet]);

  const content = (
    <>
      <header className="moc-sources-header">
        <div>
          <h2 id="moc-source-heading">Căn cứ pháp lý</h2>
          <p>{sources.length} căn cứ của câu trả lời</p>
        </div>
        <button type="button" ref={closeRef} className="moc-icon-button" aria-label="Đóng căn cứ pháp lý" onClick={onClose}>
          <ChatIcon name="close" size={20} />
        </button>
      </header>
      <ol className="moc-sources-list">
        {sources.map((value, index) => {
          const source = normalizeSource(value);
          const matches = source.lookup ? libraryDocuments.filter((doc) => normalizeSearch(documentCode(doc)) === normalizeSearch(source.lookup)) : [];
          const local = libraryDocuments.find((doc) => doc.id === source.documentId) || (matches.length === 1 ? matches[0] : null);
          const parameters = new URLSearchParams();
          if (local?.files?.some((file) => file.id === source.file)) parameters.set("file", source.file);
          if (Number.isInteger(source.page) && source.page > 0) parameters.set("page", source.page);
          const location = local ? `/documents/${encodeURIComponent(local.id)}${parameters.size ? `?${parameters}` : ""}` : "";
          const expanded = selected === index;
          const detailId = `moc-source-detail-${index}`;
          return (
            <li key={index} className={expanded ? "is-expanded" : ""}>
              <button type="button" className="moc-source-row" aria-expanded={expanded} aria-controls={detailId}
                onClick={() => onSelect(expanded ? null : index)}>
                <span className="moc-source-number">{index + 1}</span>
                <span><strong>{source.title}</strong>{source.document && <small>{source.document}</small>}{source.kind && <small className="moc-source-kind">{source.kind}</small>}</span>
                <ChatIcon name="down" size={16} />
              </button>
              <div id={detailId} className="moc-source-detail" hidden={!expanded}>
                {source.excerpt && <blockquote>{source.excerpt}</blockquote>}
                {local ? (
                  <Link to={location} onClick={onNavigate}>Đọc trong {workspaceName}{source.page ? ` · Trang ${source.page}` : ""} <ChatIcon name="arrow" size={16} /></Link>
                ) : source.url ? (
                  <a href={source.url} target="_blank" rel="noreferrer">Mở văn bản gốc <ChatIcon name="arrowUpRight" size={16} /></a>
                ) : (
                  <Link to={source.lookup ? `/documents?q=${encodeURIComponent(source.lookup)}` : "/documents"} onClick={onNavigate}>
                    {source.lookup ? "Tìm trong kho văn bản" : "Mở kho văn bản"} <ChatIcon name="arrowUpRight" size={16} />
                  </Link>
                )}
                {local && source.url && <a href={source.url} target="_blank" rel="noreferrer">Nguồn công bố <ChatIcon name="arrowUpRight" size={16} /></a>}
                <button className="moc-source-ask" type="button" onClick={() => onAsk(source.title, source.document)}>
                  <ChatIcon name="message" size={16} /> Hỏi tiếp về căn cứ này
                </button>
              </div>
            </li>
          );
        })}
      </ol>
    </>
  );

  return asSheet ? (
    <dialog ref={dialogRef} className="moc-sources moc-source-sheet" aria-labelledby="moc-source-heading"
      onCancel={(event) => { event.preventDefault(); onClose(); }}>
      {content}
    </dialog>
  ) : (
    <aside className="moc-sources" aria-labelledby="moc-source-heading">{content}</aside>
  );
}
