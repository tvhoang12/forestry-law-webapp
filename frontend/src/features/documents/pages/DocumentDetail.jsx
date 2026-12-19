import React, { lazy, Suspense, useEffect, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import ChatIcon from "../../chatbot/components/ChatIcon";
import { getDocumentById } from "../api/documentsApi";
import { recordDocumentHistory } from "../../account/api/userDataApi";
import { getSessionUser } from "../../../services/session";
import { documentCode, documentDate, documentDescription, documentFiles, documentTitle, documentType, getLibraryDocuments, toLibraryDocument } from "../documentsModel";
import { SaveDocumentButton, useSavedDocuments } from "../components/SavedDocuments";
import "./DocumentReader.css";

const PdfReader = lazy(() => import("../components/PdfReader"));

const documentQuestions = [
  ["Tóm tắt văn bản", "Tóm tắt phạm vi điều chỉnh và đối tượng áp dụng của văn bản này. Nêu điều, khoản cho từng ý."],
  ["Tìm điều khoản", "Những điều khoản nào trong văn bản này quy định về điều kiện, hồ sơ hoặc thủ tục? Hãy nêu rõ điều và khoản."],
  ["Kiểm tra hiệu lực", "Văn bản này còn hiệu lực không? Nếu đã hết hiệu lực hoặc được sửa đổi, hãy tìm văn bản đang áp dụng và nêu điều khoản chuyển tiếp."],
];

export default function DocumentDetail() {
  const { id } = useParams();
  const { state } = useLocation();
  const [params, setParams] = useSearchParams();
  const cached = getLibraryDocuments().find((document) => document.id === id || String(document.dbId) === id);
  const [result, setResult] = useState(null);
  const [reload, setReload] = useState(0);
  const { notice } = useSavedDocuments();

  useEffect(() => {
    let active = true;
    getDocumentById(id)
      .then((response) => {
        if (!active) return;
        const row = response?.data ?? response;
        const item = row?.id != null ? toLibraryDocument(row) : null;
        setResult({ id, reload, item });
        if (item?.dbId && getSessionUser()?.id) recordDocumentHistory(item.dbId).catch(() => {});
      })
      .catch((error) => { if (active) setResult({ id, reload, error: error.message || "Không tải được văn bản." }); });
    return () => { active = false; };
  }, [id, reload]);

  const loaded = result?.id === id && result.reload === reload;
  const doc = (loaded ? result?.item : null) || cached;
  const ready = Boolean(doc) || loaded;
  const libraryPath = typeof state?.librarySearch === "string" && state.librarySearch.startsWith("?")
    ? `/documents${state.librarySearch}` : "/documents";
  const back = <Link className="moc-back-link" to={libraryPath}><ChatIcon name="arrowLeft" size={16} /> Kho văn bản</Link>;

  if (!ready) return (
    <div className="moc-library">{back}
      <div role="status" className="moc-library-meta">Đang tải văn bản…</div>
      <div className="moc-skeleton" aria-hidden="true"><i /><i /><i /></div>
    </div>
  );

  if (!doc) return (
    <div className="moc-library">{back}
      <div className="moc-library-empty" role="alert">
        <ChatIcon name="info" size={24} />
        <h1>Không mở được văn bản</h1>
        <p>{result?.error || "Kho văn bản chưa có tài liệu này."}</p>
        <button type="button" className="moc-secondary-action" onClick={() => setReload((value) => value + 1)}>Thử lại</button>
      </div>
    </div>
  );

  const title = documentTitle(doc);
  const code = documentCode(doc);
  const context = code && !title.includes(code) ? `${title} (${code})` : title;
  const files = documentFiles(doc);
  const file = files.find((item) => item.id === params.get("file")) || files[0];
  const requestedPage = Number(params.get("page"));
  const pageNumber = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const source = doc.officialUrl || doc.catalogUrl || file?.sourceUrl;
  const meta = [
    ["Số hiệu", code],
    ["Cơ quan ban hành", doc.issuer || doc.issuedBy || doc.authority],
    ["Ngày ban hành", documentDate(doc.issueDate)],
    ["Ngày hiệu lực", documentDate(doc.effectiveDate)],
    ["Địa phương", doc.province],
    ["Chủ đề", doc.topic],
    ["Phạm vi", doc.jurisdiction],
    ["Ngôn ngữ", doc.language],
  ].filter(([, value]) => value);

  const chooseFile = (value) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value === files[0]?.id) next.delete("file");
      else next.set("file", value);
      next.delete("page");
      return next;
    }, { replace: true, state });
  };

  const changePage = (value) => {
    setParams((current) => {
      const next = new URLSearchParams(current);
      if (value === 1) next.delete("page");
      else next.set("page", String(value));
      return next;
    }, { replace: true, state });
  };

  const fileSelector = files.length > 1 ? (
    <select aria-label="Bản văn bản hoặc phụ lục" value={file.id} onChange={(event) => chooseFile(event.target.value)}>
      {files.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
    </select>
  ) : null;

  return (
    <section className="moc-library moc-document-reader" aria-labelledby="moc-document-title">
      <div className="moc-reader-nav">{back}<SaveDocumentButton doc={doc} /></div>
      {notice && <p className="moc-alert" role="alert">{notice}</p>}
      <header className="moc-page-heading moc-document-heading">
        <div className="moc-doc-meta"><span>{documentType(doc)}</span>{code && <b>{code}</b>}</div>
        <h1 id="moc-document-title">{title}</h1>
      </header>

      <div className="moc-reader-layout">
        {file && file.isPdf !== false ? (
          <Suspense fallback={<div className="moc-pdf-placeholder" role="status">Đang tải trình đọc PDF…</div>}>
            <PdfReader key={file.url} file={file} pageNumber={pageNumber} onPageChange={changePage} fileSelector={fileSelector} />
          </Suspense>
        ) : (
          <div className="moc-pdf-placeholder" role="status">
            <ChatIcon name="file" size={24} />
            <strong>{file ? "Tài liệu này chưa có bản PDF" : "Chưa có tệp để đọc"}</strong>
            {file && <a className="moc-secondary-action" href={file.url} download>Tải tài liệu</a>}
          </div>
        )}

        <aside className="moc-reader-aside" aria-label="Thông tin và thao tác với văn bản">
          <section className="moc-reader-card">
            <h2>Thông tin văn bản</h2>
            {meta.length > 0 && <dl>
              {meta.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>}
            {documentDescription(doc) && <p>{documentDescription(doc)}</p>}
            {source && <a href={source} target="_blank" rel="noreferrer">Nguồn công bố <ChatIcon name="arrowUpRight" size={16} /></a>}
          </section>
          <section className="moc-reader-card moc-reader-chat" aria-labelledby="moc-document-ask-title">
            <h2 id="moc-document-ask-title"><ChatIcon name="message" size={16} /> Hỏi Mộc về văn bản</h2>
            <div className="moc-document-prompts">
              {documentQuestions.map(([label, question]) => (
                <Link className="moc-secondary-action" to={`/chatbot?${new URLSearchParams({ document: context })}`}
                  state={{ documentPrompt: question, chatMode: label === "Tóm tắt văn bản" ? "Tóm tắt văn bản" : "Tra cứu pháp luật" }} key={label}>
                  {label} <ChatIcon name="arrow" size={16} />
                </Link>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </section>
  );
}
