import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { getSavedDocuments, saveDocument, unsaveDocument, unwrapList } from "../../account/api/userDataApi";
import ChatIcon from "../../chatbot/components/ChatIcon";

const storageKey = "lam-viet-saved-documents";
const SavedDocumentsContext = createContext(null);

function readLocalSaves() {
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    if (Array.isArray(stored)) return stored.filter((value) => typeof value === "string");
  } catch {
    // The list can still be used for the current session.
  }
  return [];
}

export function SavedDocumentsProvider({ userId, children }) {
  const [local, setLocal] = useState(readLocalSaves);
  const localRef = useRef(local);
  const [remote, setRemote] = useState([]);
  const [remoteStatus, setRemoteStatus] = useState(userId ? "loading" : "device");
  const [pending, setPending] = useState(null);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const sync = (event) => {
      if (event.key !== storageKey && event.key !== null) return;
      localRef.current = readLocalSaves();
      setLocal(localRef.current);
    };
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, []);

  useEffect(() => {
    if (!userId) return undefined;
    let active = true;
    getSavedDocuments()
      .then((response) => {
        if (!active) return;
        setRemote(unwrapList(response).map((item) => String(item?.documentId ?? item?.id ?? item)));
        setRemoteStatus("ready");
      })
      .catch(() => { if (active) setRemoteStatus("device"); });
    return () => { active = false; };
  }, [userId]);

  const remoteId = (doc) => {
    const value = String(doc.dbId ?? doc.id ?? "");
    return /^\d+$/.test(value) ? value : null;
  };
  const isSaved = (doc) => local.includes(String(doc.id)) || remote.includes(remoteId(doc));
  const isPending = (doc) => Boolean(remoteId(doc)) && (remoteStatus === "loading" || pending !== null);

  function updateLocal(id, remove) {
    const previous = localRef.current;
    const next = remove ? previous.filter((entry) => entry !== id) : [...new Set([...previous, id])];
    localRef.current = next;
    try {
      localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      setNotice("Trình duyệt chỉ có thể giữ thay đổi này trong phiên hiện tại.");
    }
    setLocal(next);
  }

  async function toggle(doc) {
    if (isPending(doc)) return;
    const localId = String(doc.id);
    const id = remoteId(doc);
    const remove = isSaved(doc);
    setNotice("");
    if (!id || remoteStatus !== "ready" || (remove && !remote.includes(id))) {
      updateLocal(localId, remove);
      return;
    }

    setPending(id);
    try {
      if (remove) {
        await unsaveDocument(id);
        setRemote((previous) => previous.filter((entry) => entry !== id));
        if (localRef.current.includes(localId)) updateLocal(localId, true);
      } else {
        await saveDocument(id);
        setRemote((previous) => [...previous, id]);
      }
    } catch {
      setNotice("Chưa cập nhật được văn bản đã lưu. Vui lòng thử lại.");
    } finally {
      setPending(null);
    }
  }

  return (
    <SavedDocumentsContext.Provider value={{ isSaved, isPending, toggle, notice, savesOnDevice: remoteStatus !== "ready" }}>
      {children}
    </SavedDocumentsContext.Provider>
  );
}

export function useSavedDocuments() {
  return useContext(SavedDocumentsContext);
}

export function SaveDocumentButton({ doc }) {
  const { isSaved, isPending, toggle } = useSavedDocuments();
  const saved = isSaved(doc);
  return (
    <button type="button" className="moc-secondary-action moc-save-document"
      aria-label="Lưu văn bản" aria-pressed={saved} disabled={isPending(doc)} onClick={() => toggle(doc)}>
      <ChatIcon name={saved ? "check" : "bookmark"} size={16} />
      <span>{saved ? "Đã lưu" : "Lưu văn bản"}</span>
    </button>
  );
}
