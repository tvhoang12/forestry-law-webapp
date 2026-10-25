import React, { useEffect, useRef, useState, useCallback } from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Underline from "@tiptap/extension-underline";
import TextAlign from "@tiptap/extension-text-align";
import Image from "@tiptap/extension-image";
import { Table, TableRow, TableCell, TableHeader } from "@tiptap/extension-table";
import Placeholder from "@tiptap/extension-placeholder";
import Icon from "./Icon";
import { uploadNewsImage } from "../features/news/api/newsApi";

export default function TipTapEditor({
  value = "",
  onChange,
  disabled = false,
  placeholder = "Bắt đầu viết nội dung bài báo tại đây (hỗ trợ copy-paste ảnh trực tiếp)...",
}) {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState("");
  const [wordCount, setWordCount] = useState(0);
  const fileInputRef = useRef(null);

  // Upload file helper
  const uploadAndInsertImage = useCallback(async (file, editorInstance) => {
    if (!file || !editorInstance) return;
    if (!file.type.startsWith("image/")) {
      setUploadError("Chỉ chấp nhận file định dạng hình ảnh (PNG, JPG, WEBP, GIF, SVG).");
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setUploadError(`Ảnh “${file.name}” vượt quá dung lượng 10 MB.`);
      return;
    }

    try {
      setIsUploading(true);
      setUploadError("");
      const res = await uploadNewsImage(file);
      const imageUrl = res?.url || res?.data?.url;
      if (imageUrl) {
        editorInstance
          .chain()
          .focus()
          .setImage({ src: imageUrl, alt: file.name || "Ảnh bài báo" })
          .run();
      } else {
        throw new Error("Không nhận được đường dẫn ảnh từ server.");
      }
    } catch (err) {
      setUploadError(err.message || "Lỗi tải ảnh lên server.");
    } finally {
      setIsUploading(false);
    }
  }, []);

  const editor = useEditor({
    editable: !disabled,
    extensions: [
      StarterKit.configure({
        heading: {
          levels: [1, 2, 3],
        },
        bulletList: {
          keepMarks: true,
          keepAttributes: false,
        },
        orderedList: {
          keepMarks: true,
          keepAttributes: false,
        },
      }),
      Underline,
      TextAlign.configure({
        types: ["heading", "paragraph"],
        alignments: ["left", "center", "right", "justify"],
      }),
      Image.configure({
        inline: false,
        allowBase64: true,
        HTMLAttributes: {
          class: "editor-embedded-image",
        },
      }),
      Table.configure({
        resizable: true,
        HTMLAttributes: {
          class: "editor-table",
        },
      }),
      TableRow,
      TableHeader,
      TableCell,
      Placeholder.configure({
        placeholder,
      }),
    ],
    content: value || "",
    onUpdate: ({ editor: ed }) => {
      const html = ed.getHTML();
      onChange?.(html);
      const text = ed.getText() || "";
      setWordCount(text.trim() ? text.trim().split(/\s+/).length : 0);
    },
    editorProps: {
      handlePaste: (view, event) => {
        if (disabled) return false;
        const items = Array.from(event.clipboardData?.items || []);
        const imageItems = items.filter((item) => item.type.startsWith("image/"));
        if (imageItems.length > 0) {
          event.preventDefault();
          imageItems.forEach((item) => {
            const file = item.getAsFile();
            if (file) {
              uploadAndInsertImage(file, editor);
            }
          });
          return true;
        }
        return false;
      },
      handleDrop: (view, event, slice, moved) => {
        if (disabled) return false;
        if (!moved && event.dataTransfer?.files?.length) {
          const files = Array.from(event.dataTransfer.files);
          const imageFiles = files.filter((f) => f.type.startsWith("image/"));
          if (imageFiles.length > 0) {
            event.preventDefault();
            imageFiles.forEach((file) => {
              uploadAndInsertImage(file, editor);
            });
            return true;
          }
        }
        return false;
      },
    },
  });

  // Synchronize external value changes (e.g. form reset, edit different article)
  useEffect(() => {
    if (editor && value !== editor.getHTML()) {
      editor.commands.setContent(value || "", false);
      const text = editor.getText() || "";
      setWordCount(text.trim() ? text.trim().split(/\s+/).length : 0);
    }
  }, [value, editor]);

  // Synchronize disabled state
  useEffect(() => {
    if (editor) {
      editor.setEditable(!disabled);
    }
  }, [disabled, editor]);

  if (!editor) {
    return null;
  }

  // Formatting helpers
  const setLink = () => {
    if (disabled) return;
    const previousUrl = editor.getAttributes("link").href;
    const url = window.prompt("Nhập đường dẫn liên kết (https://...):", previousUrl || "https://");
    if (url === null) return;
    if (url === "") {
      editor.chain().focus().extendMarkRange("link").unsetLink().run();
      return;
    }
    if (!/^https?:\/\//i.test(url)) {
      window.alert("Liên kết cần bắt đầu bằng http:// hoặc https://");
      return;
    }
    editor.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
  };

  const handleManualImageUpload = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      uploadAndInsertImage(file, editor);
    }
    e.target.value = "";
  };

  const getHeadingLevel = () => {
    if (editor.isActive("heading", { level: 1 })) return "1";
    if (editor.isActive("heading", { level: 2 })) return "2";
    if (editor.isActive("heading", { level: 3 })) return "3";
    return "p";
  };

  const handleBlockChange = (val) => {
    if (val === "p") {
      editor.chain().focus().setParagraph().run();
    } else {
      const level = parseInt(val, 10);
      editor.chain().focus().toggleHeading({ level }).run();
    }
  };

  return (
    <section className={`rte tiptap-editor-wrap ${disabled ? "rte-disabled" : ""}`} aria-label="Trình soạn thảo văn bản Tiptap">
      {/* Uploading Banner */}
      {isUploading && (
        <div className="rte-upload-banner">
          <span className="rte-upload-spinner" />
          <span>Đang tải và xử lý hình ảnh dán lên máy chủ...</span>
        </div>
      )}

      {/* Error alert */}
      {uploadError && (
        <div className="rte-error-banner">
          <span>{uploadError}</span>
          <button type="button" onClick={() => setUploadError("")}>✕</button>
        </div>
      )}

      {/* Modern Word/LibreOffice Toolbar */}
      <div className="rte-toolbar">
        {/* Undo / Redo */}
        <div className="rte-tool-group">
          <button
            type="button"
            title="Hoàn tác (Ctrl+Z)"
            disabled={disabled || !editor.can().undo()}
            onClick={() => editor.chain().focus().undo().run()}
          >
            <Icon name="undo" size={15} />
          </button>
          <button
            type="button"
            title="Làm lại (Ctrl+Y)"
            disabled={disabled || !editor.can().redo()}
            onClick={() => editor.chain().focus().redo().run()}
          >
            <Icon name="redo" size={15} />
          </button>
        </div>

        <div className="rte-divider" />

        {/* Headings & Paragraph */}
        <div className="rte-tool-group">
          <select
            aria-label="Kiểu đoạn"
            value={getHeadingLevel()}
            disabled={disabled}
            onChange={(e) => handleBlockChange(e.target.value)}
          >
            <option value="p">Đoạn văn thường</option>
            <option value="1">Tiêu đề lớn (H1)</option>
            <option value="2">Tiêu đề vừa (H2)</option>
            <option value="3">Tiêu đề nhỏ (H3)</option>
          </select>
        </div>

        <div className="rte-divider" />

        {/* Text Formats */}
        <div className="rte-tool-group">
          <button
            type="button"
            title="Đậm (Ctrl+B)"
            className={editor.isActive("bold") ? "active" : ""}
            disabled={disabled}
            onClick={() => editor.chain().focus().toggleBold().run()}
          >
            <Icon name="bold" size={15} />
          </button>
          <button
            type="button"
            title="Nghiêng (Ctrl+I)"
            className={editor.isActive("italic") ? "active" : ""}
            disabled={disabled}
            onClick={() => editor.chain().focus().toggleItalic().run()}
          >
            <Icon name="italic" size={15} />
          </button>
          <button
            type="button"
            title="Gạch chân (Ctrl+U)"
            className={editor.isActive("underline") ? "active" : ""}
            disabled={disabled}
            onClick={() => editor.chain().focus().toggleUnderline().run()}
          >
            <Icon name="underline" size={15} />
          </button>
          <button
            type="button"
            title="Gạch ngang"
            className={editor.isActive("strike") ? "active" : ""}
            disabled={disabled}
            onClick={() => editor.chain().focus().toggleStrike().run()}
          >
            <Icon name="strikethrough" size={15} />
          </button>
        </div>

        <div className="rte-divider" />

        {/* Alignment */}
        <div className="rte-tool-group">
          <button
            type="button"
            title="Căn trái"
            className={editor.isActive({ textAlign: "left" }) ? "active" : ""}
            disabled={disabled}
            onClick={() => editor.chain().focus().setTextAlign("left").run()}
          >
            <Icon name="align-left" size={15} />
          </button>
          <button
            type="button"
            title="Căn giữa"
            className={editor.isActive({ textAlign: "center" }) ? "active" : ""}
            disabled={disabled}
            onClick={() => editor.chain().focus().setTextAlign("center").run()}
          >
            <Icon name="align-center" size={15} />
          </button>
          <button
            type="button"
            title="Căn phải"
            className={editor.isActive({ textAlign: "right" }) ? "active" : ""}
            disabled={disabled}
            onClick={() => editor.chain().focus().setTextAlign("right").run()}
          >
            <Icon name="align-right" size={15} />
          </button>
          <button
            type="button"
            title="Căn đều 2 bên (Justify)"
            className={editor.isActive({ textAlign: "justify" }) ? "active" : ""}
            disabled={disabled}
            onClick={() => editor.chain().focus().setTextAlign("justify").run()}
          >
            <Icon name="align-justify" size={15} />
          </button>
        </div>

        <div className="rte-divider" />

        {/* Lists & Quotes */}
        <div className="rte-tool-group">
          <button
            type="button"
            title="Danh sách dấu chấm"
            className={editor.isActive("bulletList") ? "active" : ""}
            disabled={disabled}
            onClick={() => editor.chain().focus().toggleBulletList().run()}
          >
            <Icon name="list" size={15} />
          </button>
          <button
            type="button"
            title="Danh sách đánh số"
            className={editor.isActive("orderedList") ? "active" : ""}
            disabled={disabled}
            onClick={() => editor.chain().focus().toggleOrderedList().run()}
          >
            <Icon name="list-ordered" size={15} />
          </button>
          <button
            type="button"
            title="Trích dẫn"
            className={editor.isActive("blockquote") ? "active" : ""}
            disabled={disabled}
            onClick={() => editor.chain().focus().toggleBlockquote().run()}
          >
            <Icon name="quote" size={15} />
          </button>
          <button
            type="button"
            title="Chèn liên kết"
            className={editor.isActive("link") ? "active" : ""}
            disabled={disabled}
            onClick={setLink}
          >
            <Icon name="link" size={15} />
          </button>
        </div>

        <div className="rte-divider" />

        {/* Tables */}
        <div className="rte-tool-group">
          <button
            type="button"
            title="Chèn bảng (3x3)"
            className={editor.isActive("table") ? "active" : ""}
            disabled={disabled}
            onClick={() => editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()}
          >
            <Icon name="table" size={15} />
          </button>
          {editor.isActive("table") && (
            <>
              <button
                type="button"
                className="rte-btn-sub"
                title="Thêm dòng"
                disabled={disabled}
                onClick={() => editor.chain().focus().addRowAfter().run()}
              >
                +Dòng
              </button>
              <button
                type="button"
                className="rte-btn-sub"
                title="Xóa dòng"
                disabled={disabled}
                onClick={() => editor.chain().focus().deleteRow().run()}
              >
                -Dòng
              </button>
              <button
                type="button"
                className="rte-btn-sub"
                title="Thêm cột"
                disabled={disabled}
                onClick={() => editor.chain().focus().addColumnAfter().run()}
              >
                +Cột
              </button>
              <button
                type="button"
                className="rte-btn-sub"
                title="Xóa cột"
                disabled={disabled}
                onClick={() => editor.chain().focus().deleteColumn().run()}
              >
                -Cột
              </button>
              <button
                type="button"
                className="rte-btn-sub rte-btn-danger"
                title="Xóa bảng"
                disabled={disabled}
                onClick={() => editor.chain().focus().deleteTable().run()}
              >
                Xóa bảng
              </button>
            </>
          )}
        </div>

        <div className="rte-divider" />

        {/* Image Actions */}
        <div className="rte-tool-group">
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: "none" }}
            onChange={handleManualImageUpload}
          />
          <button
            type="button"
            className="rte-insert-image-btn"
            title="Chọn ảnh từ máy tính hoặc Copy/Paste ảnh trực tiếp vào nội dung"
            disabled={disabled || isUploading}
            onClick={() => fileInputRef.current?.click()}
          >
            <Icon name="image" size={16} />
            <span>Chèn ảnh</span>
          </button>
        </div>
      </div>

      {/* Editor Canvas (Paper Mode) */}
      <div className="rte-paper-wrap">
        <div className="rte-paper-label">
          <span>BẢN THẢO BÀI BÁO (TIPTAP ENGINE)</span>
          <span className="rte-paste-hint">
            <Icon name="spark" size={12} /> Hỗ trợ <b>Ctrl+V</b> dán ảnh trực tiếp từ Clipboard / Word
          </span>
        </div>
        <div className="rte-tiptap-container">
          <EditorContent editor={editor} />
        </div>
      </div>

      {/* Status Bar */}
      <div className="rte-footer">
        <div className="rte-footer-left">
          <span><Icon name="file-text" size={13} /> {wordCount} từ</span>
          <span>•</span>
          <span>{editor.storage?.characterCount ? `${editor.storage.characterCount.characters()} ký tự` : "Soạn thảo chuẩn WYSIWYG"}</span>
        </div>
        <div className="rte-footer-right">
          <span>Hỗ trợ kéo thả ảnh, bảng biểu và phím tắt chuẩn Word</span>
        </div>
      </div>
    </section>
  );
}
