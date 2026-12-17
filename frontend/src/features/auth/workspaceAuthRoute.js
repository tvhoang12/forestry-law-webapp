import { useSearchParams } from "react-router-dom";

export function useWorkspaceAuthRoute() {
  const [params] = useSearchParams();
  const fromWorkspace = params.get("next") === "chatbot";
  return (path) => fromWorkspace ? `${path}${path.includes("?") ? "&" : "?"}next=chatbot` : path;
}


export function workspaceAfterAuth(state, chatPath = "/chatbot", returnToChat = true) {
  const returnPath = state?.workspaceReturn;
  const allowedReturn = typeof returnPath === "string" &&
    (returnPath === "/chatbot/tai-khoan" || /^\/(?:documents|news)(?:\/[a-zA-Z0-9-]+)?(?:\?[^#]*)?$/.test(returnPath)
      || /^\/pricing(?:\?[^#]*)?$/.test(returnPath));
  if (allowedReturn) return { to: returnPath };
  if (!returnToChat) return { to: "/" };
  const to = state?.chatDocument
    ? `/chatbot?${new URLSearchParams({ document: state.chatDocument })}`
    : chatPath;
  return { to, state: { chatDraft: state?.chatDraft, chatMode: state?.chatMode } };
}
