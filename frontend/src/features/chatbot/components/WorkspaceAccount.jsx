import React, { useEffect, useRef, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { getSessionUser, getUserRole, logout, restoreSession, updateSessionUser, useSession } from "../../../services/session";
import { getUserProfile, updateUserProfile } from "../../account/api/userInfoApi";
import { documentDate } from "../../documents/documentsModel";
import ChatIcon from "./ChatIcon";
import { workspaceName } from "../workspaceBrand";
import "./WorkspaceAccount.css";

const accountPath = "/chatbot/tai-khoan";
const savedDocumentsPath = `/documents?${new URLSearchParams({ type: "Đã lưu" })}`;
const roles = { admin: "Quản trị viên", lawyer: "Luật sư", customer: "Thành viên", user: "Thành viên" };
const signInMethods = { google: "Google", github: "GitHub", local: "Tên đăng nhập hoặc email và mật khẩu" };
const genders = ["Nam", "Nữ", "Khác"];
const fields = [
  { name: "firstName", label: "Họ và tên đệm", maxLength: 100, autoComplete: "family-name" },
  { name: "lastName", label: "Tên", maxLength: 100, autoComplete: "given-name" },
  { name: "phoneNumber", label: "Số điện thoại", type: "tel", maxLength: 50, autoComplete: "tel" },
  { name: "dateOfBirth", label: "Ngày sinh", type: "date", autoComplete: "bday" },
  { name: "gender", label: "Giới tính", options: genders, autoComplete: "sex" },
  { name: "organization", label: "Đơn vị công tác hoặc nghề nghiệp", maxLength: 255, autoComplete: "organization" },
  { name: "address", label: "Địa chỉ", maxLength: 255, autoComplete: "street-address", wide: true },
  { name: "bio", label: "Giới thiệu bản thân", maxLength: 1000, multiline: true, wide: true },
];

function ProfileDetails({ rows }) {
  return (
    <dl className="moc-profile-details">
      {rows.map(([label, value, wide]) => (
        <div key={label} className={wide ? "moc-profile-wide" : undefined}>
          <dt>{label}</dt>
          <dd className={value ? undefined : "moc-profile-missing"}>{value || "Chưa bổ sung"}</dd>
        </div>
      ))}
    </dl>
  );
}

function ProfileAvatar({ url, name }) {
  const [failed, setFailed] = useState(false);
  const initials = name.trim().split(/\s+/u).slice(-2).map((part) => Array.from(part)[0]).join("").toLocaleUpperCase("vi");
  return (
    <span className="moc-profile-avatar" aria-hidden="true">
      {url && !failed ? <img src={url} alt="" onError={() => setFailed(true)} /> : initials || <ChatIcon name="user" size={28} />}
    </span>
  );
}

function AccountProfile({ user }) {
  const nav = useNavigate();
  const [profile, setProfile] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [revision, setRevision] = useState(0);
  const [draft, setDraft] = useState(null);
  const [saving, setSaving] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [logoutError, setLogoutError] = useState("");
  const [notice, setNotice] = useState("");
  const firstField = useRef(null);
  const editButton = useRef(null);
  const ownerId = user.id;
  const editing = draft !== null;

  useEffect(() => {
    let active = true;
    getUserProfile().then(({ data }) => {
      if (!active) return;
      if (String(data?.id) !== String(ownerId)) throw new Error("Máy chủ trả về hồ sơ không hợp lệ.");
      setProfile(data);
    }).catch((error) => {
      if (active) setLoadError(error.message || "Chưa tải được hồ sơ.");
    });
    return () => { active = false; };
  }, [ownerId, revision]);

  useEffect(() => {
    if (editing) firstField.current?.focus({ preventScroll: true });
  }, [editing]);

  const account = { ...user, ...profile };
  const name = [account.firstName, account.lastName].filter(Boolean).join(" ") || account.fullName || account.username || "Thành viên";
  const role = roles[getUserRole(account)] || account.roleName || "Thành viên";
  const provider = String(account.authProvider || "local").toLowerCase();
  const basicInfo = fields.map(({ name, label, type, wide }) => [
    label,
    type === "date" ? documentDate(account[name]) : account[name],
    wide,
  ]);
  const loginInfo = [
    ["Tên đăng nhập", account.username],
    ["Email tài khoản", account.email],
    ["Phương thức đăng nhập", signInMethods[provider] || account.authProvider],
    ["Ngày tham gia", documentDate(account.createdAt)],
    ...(account.citizenId ? [["Mã định danh đã lưu", `•••• ${String(account.citizenId).length > 4 ? String(account.citizenId).slice(-4) : ""}`]] : []),
  ];

  function startEdit() {
    setNotice("");
    setSaveError("");
    setDraft(Object.fromEntries(fields.map(({ name, type }) => [
      name,
      type === "date" ? String(account[name] || "").slice(0, 10) : account[name] || "",
    ])));
  }

  function closeEdit() {
    setDraft(null);
    setSaveError("");
    requestAnimationFrame(() => editButton.current?.focus({ preventScroll: true }));
  }

  async function saveProfile(event) {
    event.preventDefault();
    if (saving || signingOut) return;
    setSaveError("");
    const changes = Object.fromEntries(Object.entries(draft).flatMap(([key, value]) => {
      const next = key === "phoneNumber" ? value.replace(/\s+/g, "") : value.trim();
      const previous = String(account[key] ?? "");
      return next === previous ? [] : [[key, next]];
    }));
    if (changes.firstName === "" || changes.lastName === "" || changes.phoneNumber === "") {
      setSaveError("Họ, tên và số điện thoại đã có cần được giữ hoặc cập nhật.");
      return;
    }
    if (changes.phoneNumber && !/^(?:0\d{9}|\+84\d{9})$/.test(changes.phoneNumber)) {
      setSaveError("Nhập 10 chữ số bắt đầu bằng 0 hoặc số theo định dạng +84.");
      return;
    }
    if (!Object.keys(changes).length) {
      closeEdit();
      return;
    }
    setSaving(true);
    try {
      const { data } = await updateUserProfile(changes);
      if (String(getSessionUser()?.id) !== String(ownerId)) return;
      if (String(data?.id) !== String(ownerId)) throw new Error("Máy chủ chưa xác nhận được hồ sơ đã lưu.");
      setProfile(data);
      updateSessionUser(data);
      closeEdit();
      setNotice("Đã lưu thay đổi hồ sơ.");
    } catch (error) {
      setSaveError(error.message || "Chưa lưu được hồ sơ. Vui lòng thử lại.");
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    if (saving || signingOut) return;
    setSigningOut(true);
    setLogoutError("");
    try {
      await logout();
      nav("/chatbot", { replace: true });
    } catch (error) {
      setLogoutError(error.message || "Chưa đăng xuất được. Hãy thử lại.");
      setSigningOut(false);
    }
  }

  return (
    <section className="moc-library moc-profile" aria-labelledby="moc-account-title">
      <header className="moc-page-heading">
        <h1 id="moc-account-title">Tài khoản {workspaceName}</h1>
      </header>

      <div className="moc-profile-identity">
        <ProfileAvatar key={account.avatarUrl || "initials"} url={account.avatarUrl} name={name} />
        <div className="moc-profile-name">
          <h2>{name}</h2>
          <p>{role}</p>
        </div>
        {profile && !editing && (
          <button className="moc-secondary-action" ref={editButton} type="button" onClick={startEdit} disabled={signingOut}>
            <ChatIcon name="edit" size={16} /> Chỉnh sửa hồ sơ
          </button>
        )}
      </div>

      {notice && <p className="moc-profile-notice" role="status"><ChatIcon name="check" size={16} /> {notice}</p>}
      {!profile && (loadError ? (
        <div className="moc-alert moc-profile-load" role="alert">
          <p>{loadError}</p>
          <button type="button" onClick={() => { setLoadError(""); setRevision((value) => value + 1); }}>Thử lại</button>
        </div>
      ) : <p className="moc-profile-notice" role="status">Đang tải hồ sơ…</p>)}

      <div className="moc-profile-layout">
        <section className="moc-profile-card" aria-labelledby="moc-profile-details">
          <h2 id="moc-profile-details">Thông tin cá nhân</h2>
          {editing ? (
            <form className="moc-profile-form" aria-labelledby="moc-profile-details" onSubmit={saveProfile}>
              <div className="moc-profile-fields">
                {fields.map(({ name, label, wide, options, type, maxLength, autoComplete, multiline }, index) => {
                  const input = {
                    name,
                    value: draft[name],
                    disabled: saving || signingOut,
                    onChange: (event) => setDraft((current) => ({ ...current, [name]: event.target.value })),
                    autoComplete,
                  };
                  return (
                    <label key={name} className={wide ? "moc-profile-wide" : undefined}>
                      <span>{label}</span>
                      {options ? (
                        <select {...input}>
                          <option value="">Chưa bổ sung</option>
                          {options.map((option) => <option key={option}>{option}</option>)}
                        </select>
                      ) : multiline ? (
                        <textarea {...input} maxLength={maxLength} rows={3} />
                      ) : (
                        <input {...input} ref={index === 0 ? firstField : undefined} type={type || "text"} maxLength={maxLength} />
                      )}
                    </label>
                  );
                })}
              </div>
              {saveError && <p className="moc-alert" role="alert">{saveError}</p>}
              <div className="moc-profile-form-actions">
                <button type="button" className="moc-secondary-action" onClick={closeEdit} disabled={saving || signingOut}>Hủy</button>
                <button type="submit" className="moc-primary-action" disabled={saving || signingOut}>
                  {saving ? "Đang lưu…" : "Lưu thay đổi"}
                </button>
              </div>
            </form>
          ) : <ProfileDetails rows={basicInfo} />}
        </section>

        <section className="moc-profile-card" aria-labelledby="moc-profile-login">
          <h2 id="moc-profile-login">Thông tin đăng nhập</h2>
          <ProfileDetails rows={loginInfo} />
          <div className="moc-profile-shortcuts">
            <Link className="moc-secondary-action" to={savedDocumentsPath}>
              <ChatIcon name="bookmark" size={16} /> Văn bản đã lưu
            </Link>
            <button className="moc-secondary-action" onClick={handleLogout} disabled={saving || signingOut} type="button">
              {signingOut ? "Đang đăng xuất…" : "Đăng xuất"}
            </button>
          </div>
          {logoutError && <p className="moc-alert" role="alert">{logoutError}</p>}
        </section>
      </div>
    </section>
  );
}

export default function WorkspaceAccount() {
  const { user, status } = useSession();

  if (status === "checking") return <p className="moc-library" role="status">Đang kiểm tra tài khoản…</p>;
  if (status === "error") {
    return (
      <div className="moc-library">
        <div className="moc-alert" role="alert">
          <p>Chưa xác nhận được phiên đăng nhập.</p>
          <button type="button" onClick={() => restoreSession({ markChecking: true, force: true })}>Thử lại</button>
        </div>
      </div>
    );
  }
  if (!user) return <Navigate to="/login?next=chatbot" replace state={{ workspaceReturn: accountPath }} />;
  return <AccountProfile key={user.id} user={user} />;
}
