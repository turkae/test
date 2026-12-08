import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { subscribeInbox, type MessageView } from "../../shared/messages/messageService";
import { messageErrorText } from "../components/ui";
import { useAuth } from "../auth/AuthContext";
import { getNotify } from "../ngl/local";
import { playPing } from "../ngl/ping";
import { androidBridge } from "../../shared/share/nativeShare";
import { pushCfg } from "../ngl/pushCfg";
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
    // Android: bildirim açıksa arka plan denetiminin oturum bilgisini (yenileme belirteci) güncel tut.
    const br = androidBridge(); const cfg = pushCfg(); const cu = deps.auth?.currentUser;
    if (br?.enableNotifications && getNotify() && cfg && cu) br.enableNotifications(uid, cfg.apiKey, cfg.projectId, cu.refreshToken);
    return subscribeInbox(deps, uid, (m) => {
      setMsgs(m); setError(null);
      // İlk yüklemeden sonra gelen yeni mesajlar için (izin verilmişse) yerel bildirim. Sunucu push'u yoktur (Spark).
      const prev = seen.current;
      seen.current = new Set(m.map((x) => x.id));
      if (prev && getNotify() && m.some((x) => !prev.has(x.id) && !x.read)) {
        const body = getLocale() === "tr" ? "Yeni bir anonim mesajın var 💌" : "You have a new anonymous message 💌";
        const br = androidBridge();
        if (document.hidden) {
          // Arka planda: Android'de sesli sistem bildirimi, tarayıcıda Notification.
          if (br?.notify) br.notify("SHADOW", body);
          else if (typeof Notification !== "undefined" && Notification.permission === "granted") { try { new Notification("SHADOW", { body, tag: "shadow-new" }); } catch { /* desteklenmiyor */ } }
        } else playPing();   // ön planda: kısa uyarı sesi (sekme rozeti zaten güncellenir)
      }
    }, (e) => setError(messageErrorText(e)));
  }, [uid, deps]);
  const value = useMemo<InboxState>(() => ({ msgs, error, unread: (msgs ?? []).filter((m) => !m.read && !m.archived).length }), [msgs, error]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
