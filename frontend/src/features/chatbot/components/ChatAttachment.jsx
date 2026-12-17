import React, { useEffect, useRef, useState } from "react";
import { ACCEPTED_ATTACHMENTS, CAMERA_IMAGE_TYPES, isAttachmentImage } from "../readAttachment";
import ChatIcon from "./ChatIcon";
import "./ChatAttachment.css";

const photoTypes = CAMERA_IMAGE_TYPES.split(",");
const fileSizeFormat = new Intl.NumberFormat("vi-VN", { maximumFractionDigits: 1 });

function fileSizeLabel(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  const megabytes = bytes >= 1024 * 1024;
  return `${fileSizeFormat.format(bytes / (megabytes ? 1024 * 1024 : 1024))} ${megabytes ? "MB" : "KB"}`;
}

export function AttachmentDetails({ attachment, progress, error, onRemove }) {
  const file = attachment.originalFile;
  const extension = attachment.name.match(/\.([a-z\d]{1,6})$/i)?.[1].toLowerCase();
  const photo = Boolean(file && isAttachmentImage(file));
  const mime = photo
    ? photoTypes.find((type) => type === file.type) || `image/${extension === "jpg" ? "jpeg" : extension}`
    : extension === "pdf" && attachment.text ? "application/pdf" : "";
  const [preview, setPreview] = useState(null);

  useEffect(() => {
    if (!file || !mime) return undefined;
    const url = URL.createObjectURL(file.slice(0, file.size, mime));
    setPreview({ file, url });
    return () => URL.revokeObjectURL(url);
  }, [file, mime]);

  const url = preview && mime && preview.file === file ? preview.url : "";
  const meta = [extension?.toUpperCase(), fileSizeLabel(attachment.size)].filter(Boolean).join(" · ");
  return (
    <div className="moc-file-card" role="group" aria-label="Tệp đính kèm">
      <div className="moc-file-card-main">
        <span className="moc-file-card-icon" aria-hidden="true">
          {photo && url ? <img src={url} alt="" /> : <ChatIcon name="file" size={22} />}
        </span>
        <div className="moc-file-card-info">
          <strong title={attachment.name}>{attachment.name}</strong>
          {progress ? (
            <small className="moc-file-card-progress" role="status"><i aria-hidden="true" />{progress}</small>
          ) : meta && <small className="moc-attachment-meta">{meta}</small>}
        </div>
        {url && attachment.text && (
          <a className="moc-file-card-action" href={url} target="_blank" rel="noreferrer"
            aria-label={`Mở tệp ${attachment.name}`} title="Mở tệp">
            <ChatIcon name="arrowUpRight" size={18} />
          </a>
        )}
        {onRemove && (
          <button type="button" className="moc-file-card-action" onClick={onRemove}
            aria-label={progress ? "Hủy đọc tệp" : "Bỏ tệp đính kèm"} title={progress ? "Hủy đọc tệp" : "Bỏ tệp"}>
            <ChatIcon name="close" size={18} />
          </button>
        )}
      </div>
      {error && <small className="moc-file-card-note moc-attachment-warning" role="alert">{error}</small>}
      {attachment.partial && <small className="moc-file-card-note moc-attachment-meta">Mộc chỉ đọc được một phần tài liệu.</small>}
      {attachment.text && !onRemove && (
        <details className="moc-sent-attachment">
          <summary>Nội dung đã đọc <ChatIcon name="down" size={14} /></summary>
          <pre>{attachment.text}</pre>
        </details>
      )}
    </div>
  );
}

export default function ChatAttachment({ onClose, onSelect }) {
  const dialog = useRef(null);
  const picker = useRef(null);
  const camera = useRef(null);

  useEffect(() => {
    if (!dialog.current.open) dialog.current.showModal();
  }, []);

  function fromPicker(event) {
    const file = event.currentTarget.files?.[0];
    if (file) onSelect(file);
  }

  return (
    <dialog ref={dialog} className="moc-session-dialog moc-attachment-dialog" aria-labelledby="moc-attachment-title" onClose={onClose}>
      <div className="moc-attachment-content">
        <header className="moc-guide-header">
          <div className="moc-page-icon"><ChatIcon name="paperclip" size={24} /></div>
          <div>
            <h2 id="moc-attachment-title">Đính kèm tài liệu</h2>
            <p>Mộc sẽ đọc và đối chiếu ngay khi bạn chọn tệp.</p>
          </div>
        </header>
        <input hidden type="file" ref={picker} accept={ACCEPTED_ATTACHMENTS} onChange={fromPicker} aria-label="Tệp đính kèm" />
        <input hidden type="file" ref={camera} accept="image/*" capture="environment" onChange={fromPicker} aria-label="Ảnh chụp văn bản" />
        <div className="moc-attachment-options">
          <button type="button" onClick={() => picker.current.click()} autoFocus>
            <ChatIcon name="file" size={20} />
            <span><strong>Chọn tệp</strong><small>PDF, DOCX, TXT hoặc JPG, PNG, WebP</small></span>
          </button>
          <button type="button" onClick={() => camera.current.click()}>
            <ChatIcon name="camera" size={20} />
            <span><strong>Chụp ảnh</strong><small>Dùng camera trên điện thoại</small></span>
          </button>
        </div>
        <p className="moc-attachment-meta">Tối đa 20 MB. Tệp được đọc trên thiết bị và phần chữ nhận dạng được gửi vào cuộc trò chuyện.</p>
        <div className="moc-dialog-actions">
          <button type="button" onClick={() => dialog.current.close()}>Đóng</button>
        </div>
      </div>
    </dialog>
  );
}
