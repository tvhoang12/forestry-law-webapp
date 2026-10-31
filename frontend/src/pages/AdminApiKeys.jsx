import { signout } from "../features/auth/api/authApi";
import React, { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Icon from "../components/Icon";
import { generateApiKey, getDeveloperApiKeys, revokeApiKey, deleteApiKey, getApiKeyLogs } from "../features/user/api/apiKeysApi";

const getMe = () => { try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; } };
const unwrap = (r) => {
  const source = r?.data ?? r;
  if (Array.isArray(source)) return source;
  const nested = source?.items || source?.keys || source?.logs || source?.results || source?.data;
  return Array.isArray(nested) ? nested : [];
};

export default function AdminApiKeys() {
  const navigate = useNavigate();
  const me = getMe();
  const developerId = String(me?.id || me?._id || me?.userId || "");
  const [keys, setKeys] = useState([]);
  const [logs, setLogs] = useState([]);
  const [payloadText, setPayloadText] = useState('{\n  "name": "Lâm Luật frontend"\n}');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [generated, setGenerated] = useState(null);
  const [tab, setTab] = useState("keys");

  const load = async () => {
    if (!developerId) { setError("Tài khoản hiện tại không có ID để truy vấn API key."); return; }
    setLoading(true); setError("");
    const [keyResult, logResult] = await Promise.allSettled([getDeveloperApiKeys(developerId), getApiKeyLogs({ developerId })]);
    if (keyResult.status === "fulfilled") setKeys(unwrap(keyResult.value));
    else setError(keyResult.reason?.message || "Không tải được API key.");
    if (logResult.status === "fulfilled") setLogs(unwrap(logResult.value));
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const create = async (event) => {
    event.preventDefault(); setError(""); setMessage(""); setGenerated(null);
    try {
      const payload = JSON.parse(payloadText);
      const response = await generateApiKey({ ...payload, developerId: payload.developerId || developerId });
      setGenerated(response?.data || response?.apiKey || response);
      setMessage("API đã phản hồi yêu cầu tạo key. Hãy sao chép secret ngay nếu phản hồi có trả về, vì hệ thống có thể chỉ hiển thị một lần.");
      await load();
    } catch (e) {
      setError(e instanceof SyntaxError ? "JSON chưa hợp lệ. Kiểm tra lại nội dung gửi theo CreateApiKeyDto của backend." : e.message || "Không tạo được API key.");
    }
  };

  const revoke = async (item) => {
    const id = item.id || item._id;
    if (!id || !window.confirm("Thu hồi API key này?")) return;
    try { await revokeApiKey(id); setMessage("Đã gửi yêu cầu thu hồi API key."); await load(); }
    catch (e) { setError(e.message); }
  };
  const remove = async (item) => {
    const id = item.id || item._id;
    if (!id || !window.confirm("Xóa vĩnh viễn API key này? Hành động này không thể hoàn tác.")) return;
    try { await deleteApiKey(id); setMessage("Đã gửi yêu cầu xóa API key."); await load(); }
    catch (e) { setError(e.message); }
  };
  const copyGenerated = async () => {
    try { await navigator.clipboard.writeText(JSON.stringify(generated, null, 2)); setMessage("Đã sao chép phản hồi tạo key."); }
    catch { setError("Không thể tự sao chép. Hãy chọn và sao chép nội dung key bên dưới."); }
  };

  return <div className="admin-portal">
    <aside className="admin-sidebar">
      <div className="admin-side-brand"><span className="admin-side-mark"><Icon name="scale" size={23} /></span><span><b>LÂM LUẬT</b><small>ADMIN CENTER</small></span></div>
      <div className="admin-side-label">QUẢN LÝ</div>
      <Link className="admin-side-link" to="/admin"><Icon name="home" size={17} /> Tổng quan</Link>
      <Link className="admin-side-link" to="/admin/news"><Icon name="newspaper" size={17} /> Quản lý bài báo</Link>
      <Link className="admin-side-link" to="/admin/documents"><Icon name="document" size={17} /> Văn bản pháp luật</Link>
      <Link className="admin-side-link" to="/admin/reviews"><Icon name="spark" size={17} /> Xét duyệt đề xuất</Link>
      <Link className="admin-side-link" to="/admin/accounts"><Icon name="user" size={17} /> Tài khoản</Link>
      <Link className="admin-side-link active" to="/admin/api-keys"><Icon name="key" size={17} /> Quản lý API key</Link>
      <div className="admin-sidebar-spacer" />
      <button className="admin-side-link admin-logout" onClick={async () => { try { await signout(); } catch {} localStorage.removeItem("token"); localStorage.removeItem("user"); navigate("/admin/login", { replace: true }); }}><Icon name="logout" size={17} /> Đăng xuất</button>
    </aside>
    <main className="admin-main">
      <header className="admin-topbar"><div><span className="eyebrow dark">DEVELOPER API</span><h1>Quản lý API key</h1><p>Tạo, xem, thu hồi key và kiểm tra nhật ký sử dụng theo API backend hiện có.</p></div><button className="btn btn-secondary" onClick={load} disabled={loading}>{loading ? "Đang tải…" : "Làm mới"}</button></header>
      {error && <div className="alert error">{error}</div>}{message && <div className="alert success">{message}</div>}
      {!developerId && <div className="alert error">Không tìm thấy ID tài khoản. Hãy đăng nhập bằng tài khoản thật có ID do backend trả về.</div>}
      <section className="form-card" style={{ maxWidth: 900, marginBottom: 24 }}>
        <h2>Tạo API key</h2><p className="muted">Swagger chỉ liệt kê CreateApiKeyDto nhưng chưa hiển thị các trường chi tiết. Bạn có thể chỉnh JSON bên dưới theo DTO thực tế của backend.</p>
        <form onSubmit={create}><label>Request body JSON<textarea rows={6} value={payloadText} onChange={(e) => setPayloadText(e.target.value)} spellCheck={false} /></label><div className="form-actions"><button className="btn btn-primary" disabled={loading || !developerId}>Gửi yêu cầu tạo key</button></div></form>
        {generated && <div style={{ marginTop: 16 }}><h3>Phản hồi tạo key</h3><pre style={{ whiteSpace: "pre-wrap", overflowWrap: "anywhere", padding: 16, borderRadius: 12, background: "var(--surface, #f4f6f5)" }}>{JSON.stringify(generated, null, 2)}</pre><button className="btn btn-secondary" onClick={copyGenerated}>Sao chép phản hồi</button></div>}
      </section>
      <section className="admin-panel" style={{ padding: 24, marginBottom: 24 }}>
        <div className="admin-panel-head"><div><span className="eyebrow dark">API CREDENTIALS</span><h2>Danh sách API key</h2></div><div className="form-actions"><button className={`btn ${tab === "keys" ? "btn-primary" : "btn-secondary"}`} onClick={() => setTab("keys")}>API key</button><button className={`btn ${tab === "logs" ? "btn-primary" : "btn-secondary"}`} onClick={() => setTab("logs")}>Nhật ký</button></div></div>
        {tab === "keys" ? (keys.length ? keys.map((item, index) => <div className="admin-item" key={item.id || item._id || index}><div><b>{item.name || item.label || item.keyName || `API key ${index + 1}`}</b><small>ID: {item.id || item._id || "—"} · Trạng thái: {item.status || (item.revoked ? "Đã thu hồi" : "Không rõ")}</small><small>{item.createdAt || item.created_at ? `Tạo lúc: ${item.createdAt || item.created_at}` : ""}</small></div><div className="admin-actions"><button className="edit" onClick={() => revoke(item)}>Thu hồi</button><button onClick={() => remove(item)}>Xóa</button></div></div>) : <div className="empty">{loading ? "Đang tải API key…" : "Chưa có API key hoặc API chưa trả về danh sách."}</div>) : (logs.length ? <div style={{ overflowX: "auto" }}><table style={{ width: "100%", borderCollapse: "collapse" }}><thead><tr><th align="left">Thời gian</th><th align="left">API key</th><th align="left">Endpoint</th><th align="left">Trạng thái</th></tr></thead><tbody>{logs.map((log, i) => <tr key={log.id || log._id || i}><td>{log.createdAt || log.created_at || "—"}</td><td>{log.apiKeyId || log.apiKey?.id || log.keyId || "—"}</td><td>{log.endpoint || log.path || log.url || "—"}</td><td>{log.statusCode || log.status || "—"}</td></tr>)}</tbody></table></div> : <div className="empty">{loading ? "Đang tải nhật ký…" : "Chưa có nhật ký hoặc API chưa trả về dữ liệu."}</div>)}
      </section>
    </main>
  </div>;
}
