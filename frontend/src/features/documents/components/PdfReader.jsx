import React, { useEffect, useRef, useState } from "react";
import { AnnotationMode, TextLayer } from "pdfjs-dist";
import ChatIcon from "../../chatbot/components/ChatIcon";
import { normalizeSearch } from "../documentsModel";
import { openPdf } from "../pdfRuntime";
import "./PdfReader.css";

function ReaderButton({ icon, label, onClick, disabled }) {
  return <button type="button" className="moc-icon-button" title={label} aria-label={label} onClick={onClick} disabled={disabled}>
    <ChatIcon name={icon} size={16} />
  </button>;
}

function PdfPage({ pdf, page, stage, zoom, term }) {
  const sheet = useRef(null);
  const layers = useRef(null);
  const [width, setWidth] = useState(0);
  const [renderState, setRenderState] = useState("loading");
  const [searchable, setSearchable] = useState(false);

  useEffect(() => {
    const element = stage.current;
    if (!element) return undefined;
    const update = () => setWidth(Math.max(0, element.clientWidth - (element.clientWidth < 500 ? 16 : 40)));
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => observer.disconnect();
  }, [stage]);

  useEffect(() => {
    const element = sheet.current;
    if (!width || !element) return undefined;
    let active = true;
    let renderTask;
    let textTask;
    setRenderState("loading");
    setSearchable(false);

    async function render() {
      const current = await pdf.getPage(page);
      if (!active) return;
      const original = current.getViewport({ scale: 1 });
      const scale = Math.min(4, (width / original.width) * zoom / 100);
      const viewport = current.getViewport({ scale });
      const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(12000000 / (viewport.width * viewport.height)));
      const canvas = document.createElement("canvas");
      const text = document.createElement("div");
      canvas.width = Math.ceil(viewport.width * ratio);
      canvas.height = Math.ceil(viewport.height * ratio);
      canvas.setAttribute("aria-hidden", "true");
      text.className = "moc-pdf-text";
      renderTask = current.render({
        canvas,
        viewport,
        transform: [ratio, 0, 0, ratio, 0, 0],
        annotationMode: AnnotationMode.DISABLE,
      });
      await renderTask.promise;
      if (!active) return;
      element.style.width = `${viewport.width}px`;
      element.style.height = `${viewport.height}px`;
      element.style.setProperty("--total-scale-factor", String(viewport.scale * viewport.userUnit));
      element.replaceChildren(canvas, text);
      setRenderState("ready");

      textTask = new TextLayer({ textContentSource: current.streamTextContent(), container: text, viewport });
      await textTask.render();
      if (!active) return;
      layers.current = textTask.textDivs;
      setSearchable(true);
    }

    render().catch(() => {
      if (active) setRenderState((current) => current === "ready" ? current : "error");
    });

    return () => {
      active = false;
      renderTask?.cancel();
      textTask?.cancel();
      layers.current = null;
    };
  }, [pdf, page, width, zoom]);

  useEffect(() => {
    if (!searchable) return;
    for (const run of layers.current ?? []) {
      run.classList.toggle("moc-pdf-hit", Boolean(term && normalizeSearch(run.textContent).includes(term)));
    }
  }, [searchable, term]);

  return <>
    {renderState === "loading" && <div className="moc-pdf-progress" role="status">Đang dựng trang {page}…</div>}
    {renderState === "error" && <div className="moc-pdf-progress" role="alert">Trang này không hiển thị được. Bạn có thể chuyển trang hoặc tải PDF.</div>}
    <div ref={sheet} className="moc-pdf-sheet" aria-label={`Trang ${page}`} hidden={renderState === "error"} />
  </>;
}

async function readPdfIndex(pdf, searchIndexUrl) {
  if (searchIndexUrl) {
    const index = await fetch(searchIndexUrl).then((response) => response.ok ? response.json() : null).catch(() => null);
    if (Array.isArray(index) && index.length === pdf.numPages) return { pages: index.map(normalizeSearch), ocr: true };
  }
  const pages = [];
  for (let number = 1; number <= pdf.numPages; number += 1) {
    const page = await pdf.getPage(number);
    const text = await page.getTextContent();
    pages.push(normalizeSearch(text.items.map((item) => item.str || "").join(" ")));
  }
  return { pages, ocr: false };
}

function ReaderWorkspace({ pdf, pageNumber, onPageChange, file, fileSelector }) {
  const stage = useRef(null);
  const index = useRef(null);
  const searchRequest = useRef(0);
  const page = Math.min(pdf.numPages, Math.max(1, pageNumber));
  const [pageEntry, setPageEntry] = useState(null);
  const [zoom, setZoom] = useState(100);
  const [query, setQuery] = useState("");
  const [searchState, setSearchState] = useState(null);

  useEffect(() => () => { searchRequest.current += 1; }, []);

  function selectPage(number) {
    const next = Math.min(pdf.numPages, Math.max(1, number));
    if (!Number.isSafeInteger(next)) return;
    setPageEntry(null);
    if (next !== page) {
      stage.current?.scrollTo({ top: 0 });
      onPageChange(next);
    }
  }

  function jump(event) {
    event.preventDefault();
    const desired = Number(pageEntry);
    if (Number.isSafeInteger(desired) && desired > 0) selectPage(desired);
    else setPageEntry(null);
  }

  async function search(event) {
    event.preventDefault();
    const term = normalizeSearch(query);
    if (!term) return;
    const request = ++searchRequest.current;
    setSearchState({ busy: true });
    if (!index.current) {
      index.current = readPdfIndex(pdf, file.searchIndexUrl).catch((error) => {
        index.current = null;
        throw error;
      });
    }
    try {
      const { pages, ocr } = await index.current;
      if (request !== searchRequest.current) return;
      const hits = pages.flatMap((text, position) => text.includes(term) ? [position + 1] : []);
      setSearchState({ hits, term, ocr, empty: !pages.some(Boolean) });
      if (hits.length) selectPage(hits.find((hit) => hit >= page) ?? hits[0]);
    } catch {
      if (request === searchRequest.current) setSearchState({ failed: true });
    }
  }

  function moveHit(direction) {
    const hits = searchState?.hits;
    if (!hits?.length) return;
    const target = direction === 1 ? hits.find((hit) => hit > page) : hits.findLast((hit) => hit < page);
    selectPage(target ?? (direction === 1 ? hits[0] : hits.at(-1)));
  }

  const result = searchState?.busy ? "Đang tìm trong văn bản…" : searchState?.failed ? "Chưa tìm được. Hãy thử lại." :
    searchState?.empty ? "Tệp này chưa có lớp chữ để tìm kiếm." :
    searchState?.hits?.length ? `Tìm thấy ở ${searchState.hits.length} trang${searchState.ocr ? " · nhận dạng bản scan" : ""}` :
    searchState ? "Không tìm thấy từ khóa." : "";

  return <div className="moc-pdf-viewer">
    <div className="moc-pdf-toolbar">
      <div className="moc-pdf-toolbar-row">
        <div className="moc-pdf-toolbar-file"><ChatIcon name="file" size={16} />{fileSelector ?? <strong>{file.label}</strong>}</div>
        <a className="moc-pdf-download" href={file.url} download={file.filename || true}>
          <ChatIcon name="download" size={16} /> <span>Tải PDF</span>
        </a>
      </div>
      <div className="moc-pdf-toolbar-row moc-pdf-controls">
        <div className="moc-pdf-navigation" aria-label="Điều hướng trang">
          <ReaderButton icon="previous" label="Trang trước" disabled={page <= 1} onClick={() => selectPage(page - 1)} />
          <form onSubmit={jump}>
            <input key={page} value={pageEntry ?? String(page)} inputMode="numeric" aria-label="Số trang"
              onFocus={(event) => event.target.select()} onChange={(event) => setPageEntry(event.target.value.replace(/\D/g, ""))}
              onBlur={() => setPageEntry(null)} size={String(pdf.numPages).length + 1} />
            <span>/ {pdf.numPages}</span>
          </form>
          <ReaderButton icon="next" label="Trang sau" disabled={page >= pdf.numPages} onClick={() => selectPage(page + 1)} />
        </div>
        <div className="moc-pdf-zoom" aria-label="Tỷ lệ hiển thị">
          <ReaderButton icon="minus" label="Thu nhỏ" disabled={zoom <= 75} onClick={() => setZoom((value) => Math.max(75, value - 25))} />
          <button type="button" className="moc-pdf-reset" onClick={() => setZoom(100)} title="Vừa chiều rộng" aria-label="Vừa chiều rộng">
            {zoom}%
          </button>
          <ReaderButton icon="plus" label="Phóng to" disabled={zoom >= 250} onClick={() => setZoom((value) => Math.min(250, value + 25))} />
        </div>
        <form className="moc-pdf-search" onSubmit={search}>
          <input type="search" value={query} aria-label="Tìm trong PDF" placeholder="Tìm trong PDF"
            onChange={(event) => {
              searchRequest.current += 1;
              setQuery(event.target.value);
              setSearchState(null);
            }} />
          <button type="submit" className="moc-icon-button" title="Tìm từ khóa" aria-label="Tìm từ khóa" disabled={!normalizeSearch(query) || searchState?.busy}>
            <ChatIcon name="search" size={16} />
          </button>
        </form>
      </div>
      {result && <div className="moc-pdf-result">
        <span role="status">{result}</span>
        {searchState?.hits?.length > 1 && <>
          <ReaderButton icon="previous" label="Kết quả trước" onClick={() => moveHit(-1)} />
          <ReaderButton icon="next" label="Kết quả sau" onClick={() => moveHit(1)} />
        </>}
      </div>}
    </div>
    <div className="moc-pdf-stage" ref={stage} tabIndex={0} aria-label="Trang PDF"
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        selectPage(page + (event.key === "ArrowLeft" ? -1 : 1));
      }}>
      <PdfPage pdf={pdf} page={page} stage={stage} zoom={zoom} term={searchState?.term || ""} />
    </div>
  </div>;
}

export default function PdfReader({ file, pageNumber, onPageChange, fileSelector }) {
  const [load, setLoad] = useState(null);
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    let active = true;
    const task = openPdf({
      url: file.url,
      rangeChunkSize: 262144,
    });
    task.promise
      .then((pdf) => { if (active) setLoad({ pdf }); })
      .catch(() => { if (active) setLoad({ error: true }); });
    return () => {
      active = false;
      task.destroy().catch(() => {});
    };
  }, [file.url, retry]);

  if (!load) return <div className="moc-pdf-placeholder" role="status">Đang mở PDF…</div>;
  if (load.error) return <div className="moc-pdf-placeholder" role="alert">
    <ChatIcon name="info" size={24} />
    <strong>Chưa mở được PDF</strong>
    <div>{fileSelector}</div>
    <div className="moc-pdf-recovery">
      <button className="moc-secondary-action" type="button" onClick={() => { setLoad(null); setRetry((value) => value + 1); }}>Thử lại</button>
      <a className="moc-secondary-action" href={file.url} download={file.filename || true}>Tải PDF</a>
    </div>
  </div>;

  return <ReaderWorkspace pdf={load.pdf} file={file} pageNumber={pageNumber} onPageChange={onPageChange} fileSelector={fileSelector} />;
}
