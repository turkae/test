import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { subscribeInbox, type MessageView } from "../../shared/messages/messageService";
import { messageErrorText } from "../components/ui";
import { useAuth } from "../auth/AuthContext";
import { getNotify } from "../ngl/local";
import { getLocale } from "../../shared/i18n";

interface InboxState { msgs: MessageView[] | null; error: string | null; unread: number }
const Ctx = createContext<InboxState>({ msgs: null, error: null, unread: 0 });
export const useInbox = () => useContext(Ctx);

/** Gelen kutusu aboneliği TEK yerde tutulur (sekme rozeti + gelen kutusu sayfası aynı dinleyiciyi kullanır → fazladan okuma yok). */
export function InboxProvider({ children }: { children: ReactNode }) {
  const { phase, account, deps } = useAuth();
  const [msgs, setMsgs] = useState<MessageView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const seen = useRef<Set<string> | null>(null);
  const uid = phase === "ready" && account && ["active", "frozen"].includes(account.user.status) ? account.uid : null;
  useEffect(() => {
    seen.current = null;
    if (!uid || !deps) { setMsgs(null); return; }
    return subscribeInbox(deps, uid, (m) => {
      setMsgs(m); setError(null);
      // İlk yüklemeden sonra gelen yeni mesajlar için (izin verilmişse) yerel bildirim. Sunucu push'u yoktur (Spark).
      const prev = seen.current;
      seen.current = new Set(m.map((x) => x.id));
      if (prev && getNotify() && typeof Notification !== "undefined" && Notification.permission === "granted" && m.some((x) => !prev.has(x.id) && !x.read)) {
        try { new Notification("SHADOW", { body: getLocale() === "tr" ? "Yeni bir anonim mesajın var 💌" : "You have a new anonymous message 💌", tag: "shadow-new" }); } catch { /* bildirim desteklenmiyor */ }
      }
    }, (e) => setError(messageErrorText(e)));
  }, [uid, deps]);
  const value = useMemo<InboxState>(() => ({ msgs, error, unread: (msgs ?? []).filter((m) => !m.read && !m.archived).length }), [msgs, error]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
