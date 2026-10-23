import React, { useEffect, useRef, useState } from "react";
import Icon from "./Icon";

const tools = [
  { label: "Đậm", icon: "bold", command: "bold" },
  { label: "Nghiêng", icon: "italic", command: "italic" },
  { label: "Gạch chân", icon: "underline", command: "underline" },
  { label: "Gạch ngang", icon: "strikethrough", command: "strikeThrough" },
  { label: "Danh sách dấu chấm", icon: "list", command: "insertUnorderedList" },
  { label: "Danh sách đánh số", icon: "list-ordered", command: "insertOrderedList" },
  { label: "Trích dẫn", icon: "quote", command: "formatBlock", value: "blockquote" },
];

export default function RichTextEditor({ value = "", onChange, disabled = false }) {
  const editorRef = useRef(null);
  const [wordCount, setWordCount] = useState(0);
  const [activeBlock, setActiveBlock] = useState("p");
  const [fontSize, setFontSize] = useState("16px");

  useEffect(() => {
    const el = editorRef.current;
    if (el && el.innerHTML !== value) {
      const looksLikeRichText = /<\/?(p|h[2-4]|ul|ol|li|strong|b|em|i|blockquote|a|br)\b/i.test(String(value || ""));
      if (looksLikeRichText) el.innerHTML = value || "";
      else el.textContent = value || "";
    }
    const text = el?.innerText || "";
    setWordCount(text.trim() ? text.trim().split(/\s+/).length : 0);
  }, [value]);

  const update = () => {
    const el = editorRef.current;
    if (!el) return;
    onChange?.(el.innerHTML);
    const text = el.innerText || "";
    setWordCount(text.trim() ? text.trim().split(/\s+/).length : 0);
  };

  const run = (command, arg = null) => {
    if (disabled) return;
    editorRef.current?.focus();
    document.execCommand(command, false, arg);
    update();
  };

  const changeBlock = (tag) => {
    setActiveBlock(tag);
    run("formatBlock", tag);
  };

  const addLink = () => {
    const url = window.prompt("Nhập đường dẫn liên kết (https://...):");
    if (!url) return;
    if (!/^https?:\/\//i.test(url)) { window.alert("Liên kết cần bắt đầu bằng http:// hoặc https://"); return; }
    run("createLink", url);
  };

  return (
    <section className={`rte ${disabled ? "rte-disabled" : ""}`} aria-label="Trình soạn thảo nội dung bài báo">
      <div className="rte-toolbar">
        <div className="rte-tool-group">
          <select aria-label="Kiểu đoạn" value={activeBlock} disabled={disabled} onChange={(e) => changeBlock(e.target.value)}>
            <option value="p">Đoạn văn</option><option value="h2">Tiêu đề lớn</option><option value="h3">Tiêu đề nhỏ</option><option value="h4">Tiêu đề phụ</option>
          </select>
          <select aria-label="Cỡ chữ" value={fontSize} disabled={disabled} onChange={(e) => { setFontSize(e.target.value); run("fontSize", "3"); const fonts = editorRef.current?.querySelectorAll("font[size='3']"); fonts?.forEach((font) => { font.removeAttribute("size"); font.style.fontSize = e.target.value; }); update(); }}>
            <option value="14px">14</option><option value="16px">16</option><option value="18px">18</option><option value="20px">20</option><option value="24px">24</option>
          </select>
        </div>
        <div className="rte-divider" />
        <div className="rte-tool-group">
          {tools.slice(0, 4).map((tool) => <button type="button" key={tool.command} title={tool.label} aria-label={tool.label} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => run(tool.command)}><Icon name={tool.icon} size={16} /></button>)}
        </div>
        <div className="rte-divider" />
        <div className="rte-tool-group">
          <button type="button" title="Chèn liên kết" aria-label="Chèn liên kết" disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={addLink}><Icon name="link" size={16} /></button>
          {tools.slice(4).map((tool) => <button type="button" key={tool.command} title={tool.label} aria-label={tool.label} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => run(tool.command, tool.value || null)}><Icon name={tool.icon} size={16} /></button>)}
          <button type="button" title="Căn trái" aria-label="Căn trái" disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => run("justifyLeft")}><Icon name="align-left" size={16} /></button>
          <button type="button" title="Căn giữa" aria-label="Căn giữa" disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => run("justifyCenter")}><Icon name="align-center" size={16} /></button>
          <button type="button" title="Xóa định dạng" aria-label="Xóa định dạng" disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={() => run("removeFormat")}><Icon name="remove-format" size={16} /></button>
        </div>
      </div>
      <div className="rte-paper-wrap">
        <div className="rte-paper-label"><span>BẢN THẢO BÀI BÁO</span><span>Định dạng nội dung</span></div>
        <div ref={editorRef} className="rte-editable" contentEditable={!disabled} suppressContentEditableWarning role="textbox" aria-label="Nội dung bài báo" aria-multiline="true" data-placeholder="Bắt đầu viết nội dung bài báo tại đây…" onInput={update} onKeyUp={update} onPaste={() => setTimeout(update, 0)} />
      </div>
      <div className="rte-footer"><span><Icon name="file-text" size={13} /> {wordCount} từ</span><span>Nhấn Enter để tạo đoạn mới</span></div>
    </section>
  );
}
