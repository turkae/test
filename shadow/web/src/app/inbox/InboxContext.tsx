import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { subscribeInbox, type MessageView } from "../../shared/messages/messageService";
import { messageErrorText } from "../components/ui";
import { useAuth } from "../auth/AuthContext";

interface InboxState { msgs: MessageView[] | null; error: string | null; unread: number }
const Ctx = createContext<InboxState>({ msgs: null, error: null, unread: 0 });
export const useInbox = () => useContext(Ctx);

/** Gelen kutusu aboneliği TEK yerde tutulur (sekme rozeti + gelen kutusu sayfası aynı dinleyiciyi kullanır → fazladan okuma yok). */
export function InboxProvider({ children }: { children: ReactNode }) {
  const { phase, account, deps } = useAuth();
  const [msgs, setMsgs] = useState<MessageView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const uid = phase === "ready" && account && ["active", "frozen"].includes(account.user.status) ? account.uid : null;
  useEffect(() => {
    if (!uid || !deps) { setMsgs(null); return; }
    return subscribeInbox(deps, uid, (m) => { setMsgs(m); setError(null); }, (e) => setError(messageErrorText(e)));
  }, [uid, deps]);
  const value = useMemo<InboxState>(() => ({ msgs, error, unread: (msgs ?? []).filter((m) => !m.read && !m.archived).length }), [msgs, error]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
