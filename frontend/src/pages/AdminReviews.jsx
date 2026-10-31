import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import { signout } from "../features/auth/api/authApi";
import { getAdminNewsProposals, reviewNewsProposal } from "../features/news/api/newsApi";
import { getAdminDocumentProposals, reviewDocumentProposal } from "../features/documents/api/documentsApi";

const arr = (r) => (Array.isArray(r) ? r : r?.data || r?.items || []);

function getUser() {
  try {
    return JSON.parse(localStorage.getItem("user") || "null");
  } catch {
    return null;
  }
}

export default function AdminReviews() {
  const navigate = useNavigate();
  const me = getUser();

  const [activeTab, setActiveTab] = useState("news"); // 'news' | 'documents'
  const [filterStatus, setFilterStatus] = useState("pending"); // 'pending' | 'approved' | 'rejected' | 'all'
  const [newsProposals, setNewsProposals] = useState([]);
  const [docProposals, setDocProposals] = useState([]);
  const [loading, setLoading] = useState(false);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  // Review modal / action state
  const [actionItem, setActionItem] = useState(null); // item being reviewed
  const [actionType, setActionType] = useState(null); // 'approve' | 'reject'
  const [reviewNote, setReviewNote] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadProposals = async () => {
    setLoading(true);
    setMsg("");
    try {
      const [newsRes, docRes] = await Promise.allSettled([
        getAdminNewsProposals({ status: filterStatus }),
        getAdminDocumentProposals({ status: filterStatus }),
      ]);

      if (newsRes.status === "fulfilled") {
        setNewsProposals(arr(newsRes.value));
      }
      if (docRes.status === "fulfilled") {
        setDocProposals(arr(docRes.value));
      }
    } catch (err) {
      setError("Không thể tải danh sách đề xuất.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadProposals();
  }, [filterStatus]);

  const logout = async () => {
    try {
      await signout();
    } catch {}
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/admin/login", { replace: true });
  };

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
      setError(err?.response?.data?.message || err?.message || "Lỗi khi xử lý xét duyệt.");
    } finally {
      setSubmitting(false);
    }
  };

  const currentList = activeTab === "news" ? newsProposals : docProposals;
  const pendingNewsCount = newsProposals.filter((p) => p.status === "pending").length;
  const pendingDocCount = docProposals.filter((p) => p.status === "pending").length;
  const totalPending = pendingNewsCount + pendingDocCount;

  return (
    <div className="admin-portal">
      {/* Sidebar */}
      <aside className="admin-sidebar">
        <div className="admin-side-brand">
          <span className="admin-side-mark">
            <Icon name="scale" size={23} />
          </span>
          <span>
            <b>LÂM LUẬT</b>
            <small>ADMIN CENTER</small>
          </span>
        </div>
        <div className="admin-side-label">QUẢN LÝ HỆ THỐNG</div>
        <Link className="admin-side-link" to="/admin">
          <Icon name="home" size={17} /> Tổng quan
        </Link>
        <Link className="admin-side-link" to="/admin/news">
          <Icon name="newspaper" size={17} /> Quản lý bài báo
        </Link>
        <Link className="admin-side-link" to="/admin/documents">
          <Icon name="document" size={17} /> Văn bản pháp luật
        </Link>
        <Link className="admin-side-link active" to="/admin/reviews">
          <Icon name="spark" size={17} />
          <span>Xét duyệt đề xuất</span>
          {totalPending > 0 && (
            <span style={{ marginLeft: "auto", background: "#ef4444", color: "#fff", fontSize: "11px", fontWeight: "700", padding: "2px 7px", borderRadius: "10px" }}>
              {totalPending}
            </span>
          )}
        </Link>
        <Link className="admin-side-link" to="/admin/api-keys">
          <Icon name="key" size={17} /> Quản lý API Key
        </Link>
        <Link className="admin-side-link" to="/admin/accounts">
          <Icon name="users" size={17} /> Quản lý tài khoản
        </Link>
        <div className="admin-side-label">TÀI KHOẢN</div>
        <div className="admin-side-user">
          <Icon name="shield" size={16} />
          <div>
            <b>Admin</b>
            <small>{me?.username || "admin"}</small>
          </div>
        </div>
        <button className="admin-side-link admin-logout" onClick={logout}>
          <Icon name="logout" size={17} /> Đăng xuất
        </button>
      </aside>

      {/* Main Content Area */}
      <main className="admin-main">
        <div className="admin-topbar">
          <div>
            <span className="eyebrow dark">CONTENT APPROVALS</span>
            <h1>Xét duyệt tin tức & tài liệu đề xuất</h1>
            <p>
              Kiểm duyệt các đề xuất bài viết và tài liệu gửi từ người dùng đăng ký gói <strong>PRO / MAX</strong>.
            </p>
          </div>
          <div className="admin-profile">
            <Icon name="user" size={18} /> {me?.username || "Admin"}
          </div>
        </div>

        {msg && <div className="alert success">{msg}</div>}
        {error && <div className="alert error">{error}</div>}

        {/* Tab & Filter Bar */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", margin: "24px 0", flexWrap: "wrap", gap: "16px" }}>
          <div style={{ display: "flex", gap: "10px" }}>
            <button
              onClick={() => setActiveTab("news")}
              style={{
                padding: "10px 20px",
                borderRadius: "8px",
                border: "none",
                fontWeight: "700",
                fontSize: "14px",
                cursor: "pointer",
                background: activeTab === "news" ? "#245c43" : "#e2e8f0",
                color: activeTab === "news" ? "#ffffff" : "#475569",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <Icon name="newspaper" size={16} />
              <span>Đề xuất Tin tức</span>
              {pendingNewsCount > 0 && (
                <span style={{ background: "#ef4444", color: "#fff", fontSize: "11px", padding: "1px 6px", borderRadius: "8px" }}>
                  {pendingNewsCount}
                </span>
              )}
            </button>
            <button
              onClick={() => setActiveTab("documents")}
              style={{
                padding: "10px 20px",
                borderRadius: "8px",
                border: "none",
                fontWeight: "700",
                fontSize: "14px",
                cursor: "pointer",
                background: activeTab === "documents" ? "#245c43" : "#e2e8f0",
                color: activeTab === "documents" ? "#ffffff" : "#475569",
                display: "flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <Icon name="document" size={16} />
              <span>Đề xuất Tài liệu Pháp luật</span>
              {pendingDocCount > 0 && (
                <span style={{ background: "#ef4444", color: "#fff", fontSize: "11px", padding: "1px 6px", borderRadius: "8px" }}>
                  {pendingDocCount}
                </span>
              )}
            </button>
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span style={{ fontSize: "13.5px", color: "#64748b", fontWeight: "600" }}>Lọc trạng thái:</span>
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              style={{ padding: "8px 14px", borderRadius: "8px", border: "1px solid #cbd5e1", fontSize: "13.5px" }}
            >
              <option value="pending">Chờ xét duyệt (Pending)</option>
              <option value="approved">Đã phê duyệt (Approved)</option>
              <option value="rejected">Đã từ chối (Rejected)</option>
              <option value="all">Tất cả trạng thái</option>
            </select>
            <button
              className="btn btn-secondary"
              onClick={loadProposals}
              title="Tải lại danh sách"
              style={{ padding: "8px 12px" }}
            >
              <Icon name="refresh" size={14} />
            </button>
          </div>
        </div>

        {/* Proposals List */}
        {loading ? (
          <div style={{ padding: "40px", textAlign: "center", color: "#64748b" }}>Đang tải danh sách đề xuất...</div>
        ) : currentList.length === 0 ? (
          <div style={{ padding: "60px 20px", textAlign: "center", background: "#fff", borderRadius: "14px", border: "1px solid #e5e7eb" }}>
            <Icon name="spark" size={32} style={{ color: "#94a3b8", marginBottom: "12px" }} />
            <h3 style={{ margin: "0 0 8px 0", color: "#334155" }}>Không có đề xuất nào</h3>
            <p style={{ margin: 0, color: "#64748b", fontSize: "14px" }}>
              Hiện không có mục nào ở trạng thái <strong>{filterStatus}</strong>.
            </p>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "18px" }}>
            {currentList.map((item) => {
              const isPending = item.status === "pending";
              const isApproved = item.status === "approved";
              const isRejected = item.status === "rejected";

              return (
                <div
                  key={item.id}
                  style={{
                    background: "#ffffff",
                    border: `1px solid ${isPending ? "#fcd34d" : isApproved ? "#bbf7d0" : "#fca5a5"}`,
                    borderRadius: "14px",
                    padding: "24px",
                    boxShadow: "0 2px 10px rgba(0,0,0,0.03)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "16px", marginBottom: "12px" }}>
                    <div>
                      <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "6px" }}>
                        <span
                          style={{
                            padding: "3px 9px",
                            borderRadius: "12px",
                            fontSize: "11px",
                            fontWeight: "700",
                            textTransform: "uppercase",
                            background: isPending ? "#fef3c7" : isApproved ? "#dcfce7" : "#fee2e2",
                            color: isPending ? "#b45309" : isApproved ? "#15803d" : "#b91c1c",
                          }}
                        >
                          {isPending ? "⏳ ĐANG CHỜ DUYỆT" : isApproved ? "✅ ĐÃ PHÊ DUYỆT" : "❌ ĐÃ TỪ CHỐI"}
                        </span>
                        <span style={{ fontSize: "12px", color: "#64748b" }}>
                          Danh mục: <strong>{item.categoryName || item.fileType?.toUpperCase() || "Tài liệu"}</strong>
                        </span>
                        <span style={{ fontSize: "12px", color: "#94a3b8" }}>•</span>
                        <span style={{ fontSize: "12px", color: "#64748b" }}>
                          Gửi ngày: {new Date(item.createdAt).toLocaleDateString("vi-VN")} {new Date(item.createdAt).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                      </div>
                      <h3 style={{ margin: "0 0 6px 0", fontSize: "18px", color: "#0f172a" }}>{item.title}</h3>
                      <div style={{ fontSize: "13px", color: "#475569" }}>
                        Người gửi: <strong style={{ color: "#0369a1" }}>{item.submittedByName || `User #${item.submittedBy}`}</strong>
                        <span style={{ marginLeft: "8px", background: "#f0f9ff", color: "#0284c7", padding: "2px 8px", borderRadius: "6px", fontSize: "11px", fontWeight: "700" }}>
                          ⭐ THÀNH VIÊN PRO / MAX
                        </span>
                      </div>
                    </div>

                    {/* Review Actions */}
                    <div style={{ display: "flex", gap: "8px", minWidth: "220px", justifyContent: "flex-end" }}>
                      {isPending ? (
                        <>
                          <button
                            onClick={() => handleOpenAction(item, "approve")}
                            style={{
                              background: "#16a34a",
                              color: "#fff",
                              border: "none",
                              padding: "8px 16px",
                              borderRadius: "8px",
                              fontWeight: "700",
                              fontSize: "13px",
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              gap: "6px",
                            }}
                          >
                            <Icon name="check" size={14} /> Duyệt xuất bản
                          </button>
                          <button
                            onClick={() => handleOpenAction(item, "reject")}
                            style={{
                              background: "#ef4444",
                              color: "#fff",
                              border: "none",
                              padding: "8px 14px",
                              borderRadius: "8px",
                              fontWeight: "700",
                              fontSize: "13px",
                              cursor: "pointer",
                              display: "flex",
                              alignItems: "center",
                              gap: "6px",
                            }}
                          >
                            <Icon name="close" size={14} /> Từ chối
                          </button>
                        </>
                      ) : (
                        <div style={{ textAlign: "right", fontSize: "12px", color: "#64748b" }}>
                          <div>Đã xét duyệt bởi Admin #{item.reviewedBy || 1}</div>
                          {item.reviewedAt && (
                            <small>{new Date(item.reviewedAt).toLocaleDateString("vi-VN")}</small>
                          )}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Content Preview */}
                  <div
                    style={{
                      background: "#f8fafc",
                      border: "1px solid #e2e8f0",
                      borderRadius: "8px",
                      padding: "14px 16px",
                      fontSize: "13.5px",
                      color: "#334155",
                      lineHeight: "1.6",
                      maxHeight: "140px",
                      overflowY: "auto",
                      margin: "12px 0",
                    }}
                  >
                    {activeTab === "news" ? (
                      <div dangerouslySetInnerHTML={{ __html: item.content }} />
                    ) : (
                      <div>
                        <p style={{ margin: "0 0 6px 0" }}>{item.description || "Không có mô tả chi tiết."}</p>
                        {item.fileUrl && (
                          <div style={{ marginTop: "8px" }}>
                            🔗 <strong>Tệp đính kèm: </strong>
                            <a href={item.fileUrl} target="_blank" rel="noopener noreferrer" style={{ color: "#0284c7" }}>
                              {item.fileUrl}
                            </a>
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Review Note Display if reviewed */}
                  {item.reviewNote && (
                    <div style={{ background: "#fffbeb", borderLeft: "3px solid #f59e0b", padding: "8px 12px", borderRadius: "4px", fontSize: "12.5px", color: "#92400e" }}>
                      <strong>Ghi chú xét duyệt:</strong> {item.reviewNote}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* Modal: Review confirmation with feedback note */}
        {actionItem && (
          <div
            style={{
              position: "fixed",
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              background: "rgba(15, 23, 42, 0.6)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              zIndex: 9999,
            }}
          >
            <div
              style={{
                background: "#ffffff",
                borderRadius: "16px",
                width: "90%",
                maxWidth: "520px",
                padding: "28px",
                boxShadow: "0 20px 40px rgba(0,0,0,0.2)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "16px" }}>
                <h3 style={{ margin: 0, fontSize: "18px", color: actionType === "approve" ? "#16a34a" : "#b91c1c" }}>
                  {actionType === "approve" ? "✅ Xác nhận phê duyệt xuất bản" : "❌ Xác nhận từ chối đề xuất"}
                </h3>
                <button
                  onClick={() => setActionItem(null)}
                  style={{ background: "none", border: "none", cursor: "pointer", color: "#64748b" }}
                >
                  <Icon name="close" size={18} />
                </button>
              </div>

              <p style={{ margin: "0 0 16px 0", fontSize: "14px", color: "#475569" }}>
                Mục đề xuất: <strong>"{actionItem.title}"</strong>
              </p>

              <label style={{ display: "block", fontSize: "13px", fontWeight: "600", color: "#334155", marginBottom: "6px" }}>
                Ghi chú / Nhận xét của Admin gửi người đề xuất:
              </label>
              <textarea
                rows={4}
                value={reviewNote}
                onChange={(e) => setReviewNote(e.target.value)}
                style={{
                  width: "100%",
                  padding: "10px 12px",
                  borderRadius: "8px",
                  border: "1px solid #cbd5e1",
                  fontSize: "13.5px",
                  boxSizing: "border-box",
                  fontFamily: "inherit",
                }}
                placeholder="Nhập lý do hoặc lời nhắn cho người dùng..."
              />

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "20px" }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setActionItem(null)}
                  disabled={submitting}
                >
                  Hủy
                </button>
                <button
                  type="button"
                  onClick={handleConfirmReview}
                  disabled={submitting}
                  style={{
                    background: actionType === "approve" ? "#16a34a" : "#ef4444",
                    color: "#ffffff",
                    border: "none",
                    padding: "10px 20px",
                    borderRadius: "8px",
                    fontWeight: "700",
                    fontSize: "14px",
                    cursor: "pointer",
                  }}
                >
                  {submitting ? "Đang xử lý..." : actionType === "approve" ? "Đồng ý phê duyệt" : "Xác nhận từ chối"}
                </button>
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  );
}

