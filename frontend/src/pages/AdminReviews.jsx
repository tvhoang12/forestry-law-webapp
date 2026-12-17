import React, { useEffect, useState } from "react";
import AdminLayout, { AdminAlert } from "../components/admin/AdminLayout";
import { getAdminNewsProposals, reviewNewsProposal } from "../features/news/api/newsApi";
import { getAdminDocumentProposals, reviewDocumentProposal } from "../features/documents/api/documentsApi";
import { apiErrorText } from "../utils/apiErrors";

const arr = (r) => (Array.isArray(r) ? r : r?.data || r?.items || []);

export default function AdminReviews() {
  const [activeTab, setActiveTab] = useState("news");
  const [filterStatus, setFilterStatus] = useState("pending");
  const [newsProposals, setNewsProposals] = useState([]);
  const [docProposals, setDocProposals] = useState([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const [actionItem, setActionItem] = useState(null);
  const [actionType, setActionType] = useState(null);
  const [reviewNote, setReviewNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadProposals = async () => {
    setLoading(true);
    setMsg("");
    setError("");
    try {
      const [newsRes, docRes] = await Promise.allSettled([
        getAdminNewsProposals({ status: filterStatus }),
        getAdminDocumentProposals({ status: filterStatus }),
      ]);

      const errors = [];
      if (newsRes.status === "fulfilled") {
        setNewsProposals(arr(newsRes.value));
      } else {
        setNewsProposals([]);
        errors.push(`Không tải được đề xuất tin tức: ${apiErrorText(newsRes.reason, "Không rõ nguyên nhân.")}`);
      }
      if (docRes.status === "fulfilled") {
        setDocProposals(arr(docRes.value));
      } else {
        setDocProposals([]);
        errors.push(`Không tải được đề xuất văn bản: ${apiErrorText(docRes.reason, "Không rõ nguyên nhân.")}`);
      }
      if (errors.length) setError(errors.join(" "));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProposals();
  }, [filterStatus]);

  const handleOpenAction = (item, type) => {
    setActionItem(item);
    setActionType(type);
    setReviewNote(
      type === "approve"
        ? "Nội dung đạt chuẩn quy định, đồng ý phê duyệt lên cổng thông tin."
        : "Nội dung chưa đầy đủ hoặc không phù hợp quy định biên tập."
    );
  };

  const handleConfirmReview = async () => {
    if (!actionItem || !actionType) return;
    setSubmitting(true);
    setError("");
    setMsg("");

    try {
      if (activeTab === "news") {
        const res = await reviewNewsProposal(actionItem.id, {
          action: actionType,
          reviewNote,
        });
        setMsg(res?.message || (actionType === "approve" ? "Đã duyệt bài viết." : "Đã từ chối bài viết."));
      } else {
        const res = await reviewDocumentProposal(actionItem.id, {
          action: actionType,
          reviewNote,
        });
        setMsg(res?.message || (actionType === "approve" ? "Đã duyệt văn bản tài liệu." : "Đã từ chối văn bản."));
      }

      setActionItem(null);
      setActionType(null);
      await loadProposals();
    } catch (err) {
      setError(apiErrorText(err, "Lỗi khi xử lý xét duyệt."));
    } finally {
      setSubmitting(false);
    }
  };

  const currentList = activeTab === "news" ? newsProposals : docProposals;
  const pendingNewsCount = newsProposals.filter((p) => p.status === "pending").length;
  const pendingDocCount = docProposals.filter((p) => p.status === "pending").length;
  const totalPending = pendingNewsCount + pendingDocCount;

  const statusMeta = {
    pending: { label: "Chờ duyệt", tone: "lva-badge-warn" },
    approved: { label: "Đã duyệt", tone: "lva-badge-ok" },
    rejected: { label: "Đã từ chối", tone: "lva-badge-rose" },
  };
  const formatDateTime = (value) => {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? "—" : `${date.toLocaleDateString("vi-VN")} ${date.toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}`;
  };
  const tabs = [
    { id: "news", label: "Tin tức", count: pendingNewsCount },
    { id: "documents", label: "Tài liệu", count: pendingDocCount },
  ];

  return (
    <AdminLayout icon="check" title="Xét duyệt đề xuất" description="Duyệt bài viết và tài liệu do người dùng gói PRO / MAX gửi lên."
      actions={totalPending > 0 && <span className="lva-badge lva-badge-warn">{totalPending} mục chờ duyệt</span>}>
      <AdminAlert tone="success">{msg}</AdminAlert>
      <AdminAlert>{error}</AdminAlert>

      <div className="lva-toolbar">
        <div className="lva-tabs" role="tablist" aria-label="Loại đề xuất">
          {tabs.map((tab) => (
            <button key={tab.id} type="button" role="tab" aria-selected={activeTab === tab.id} onClick={() => setActiveTab(tab.id)}>
              {tab.label}
              {tab.count > 0 && <span className="lva-badge lva-badge-warn">{tab.count}</span>}
            </button>
          ))}
        </div>
        <div className="lva-filter">
          <label htmlFor="review-status">Trạng thái</label>
          <select id="review-status" className="lva-select-sm" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)}>
            <option value="pending">Chờ duyệt</option>
            <option value="approved">Đã duyệt</option>
            <option value="rejected">Đã từ chối</option>
            <option value="all">Tất cả</option>
          </select>
          <button type="button" className="lva-btn lva-btn-secondary lva-btn-sm" onClick={loadProposals} disabled={loading}>
            {loading ? "Đang tải…" : "Tải lại"}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="lva-empty" role="status">Đang tải danh sách đề xuất…</div>
      ) : currentList.length === 0 ? (
        <div className="lva-empty">
          <b>Không có đề xuất nào</b>
          <span>Không có mục nào ở trạng thái “{statusMeta[filterStatus]?.label || "Tất cả"}”.</span>
        </div>
      ) : (
        <div className="lva-stack">
          {currentList.map((item) => {
            const status = statusMeta[item.status] || { label: item.status, tone: "" };
            return (
              <article key={item.id} className="lva-card lva-proposal">
                <div className="lva-proposal-head">
                  <div>
                    <div className="lva-proposal-meta">
                      <span className={`lva-badge ${status.tone}`}>{status.label}</span>
                      <span>{item.categoryName || item.fileType?.toUpperCase() || "Tài liệu"}</span>
                      <span aria-hidden="true">·</span>
                      <span>Gửi {formatDateTime(item.createdAt)}</span>
                    </div>
                    <h3>{item.title}</h3>
                    <div className="lva-proposal-meta">
                      <span>Người gửi: <b>{item.submittedByName || `User #${item.submittedBy}`}</b></span>
                      <span className="lva-badge lva-badge-info">PRO / MAX</span>
                    </div>
                  </div>
                  {item.status === "pending" ? (
                    <div className="lva-actions">
                      <button type="button" className="lva-btn lva-btn-ok lva-btn-sm" onClick={() => handleOpenAction(item, "approve")}>Duyệt</button>
                      <button type="button" className="lva-btn lva-btn-soft lva-btn-sm" onClick={() => handleOpenAction(item, "reject")}>Từ chối</button>
                    </div>
                  ) : (
                    <div className="lva-reviewed">
                      <div>Xét duyệt bởi Admin #{item.reviewedBy || 1}</div>
                      {item.reviewedAt && <small>{new Date(item.reviewedAt).toLocaleDateString("vi-VN")}</small>}
                    </div>
                  )}
                </div>

                <div className="lva-proposal-body">
                  {activeTab === "news" ? (
                    <div dangerouslySetInnerHTML={{ __html: item.content }} />
                  ) : (
                    <>
                      <p>{item.description || "Không có mô tả chi tiết."}</p>
                      {item.fileUrl && <p>Tệp đính kèm: <a href={item.fileUrl} target="_blank" rel="noopener noreferrer">{item.fileUrl}</a></p>}
                    </>
                  )}
                </div>

                {item.reviewNote && <div className="lva-review-note"><b>Ghi chú xét duyệt:</b> {item.reviewNote}</div>}
              </article>
            );
          })}
        </div>
      )}

      {actionItem && (
        <div className="lva-dialog-scrim" onClick={(e) => { if (e.target === e.currentTarget && !submitting) setActionItem(null); }}>
          <div className="lva-dialog" role="dialog" aria-modal="true" aria-labelledby="review-dialog-title">
            <h2 id="review-dialog-title">{actionType === "approve" ? "Duyệt và xuất bản?" : "Từ chối đề xuất?"}</h2>
            <p>Đề xuất: <b>“{actionItem.title}”</b></p>
            <label className="lva-field">
              Ghi chú gửi người đề xuất
              <textarea rows={4} autoFocus value={reviewNote} onChange={(e) => setReviewNote(e.target.value)} placeholder="Nhập lý do hoặc lời nhắn cho người dùng…" />
            </label>
            <div className="lva-actions">
              <button type="button" className="lva-btn lva-btn-secondary" onClick={() => setActionItem(null)} disabled={submitting}>Hủy</button>
              <button type="button" className={`lva-btn${actionType === "approve" ? " lva-btn-ok" : ""}`} onClick={handleConfirmReview} disabled={submitting}>
                {submitting ? "Đang xử lý…" : actionType === "approve" ? "Duyệt và xuất bản" : "Từ chối"}
              </button>
            </div>
          </div>
        </div>
      )}
    </AdminLayout>
  );
}
