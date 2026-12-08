import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { subscribeInbox, type MessageView } from "../../shared/messages/messageService";
import { markBroadcastsSeen, markNoteRead, subscribeAdminNotes, type AdminNote } from "../../shared/messages/adminNotes";
import { messageErrorText } from "../components/ui";
import { useAuth } from "../auth/AuthContext";
import { getNotify, notifyChosen, setNotify } from "../ngl/local";
import { playPing } from "../ngl/ping";
import { androidBridge } from "../../shared/share/nativeShare";
import { pushCfg } from "../ngl/pushCfg";
import { getLocale } from "../../shared/i18n";

interface InboxState { msgs: MessageView[] | null; error: string | null; unread: number; notes: AdminNote[]; unreadNotes: number; readNotes: () => void }
const Ctx = createContext<InboxState>({ msgs: null, error: null, unread: 0, notes: [], unreadNotes: 0, readNotes: () => {} });
export const useInbox = () => useContext(Ctx);

/** Gelen kutusu aboneliği TEK yerde tutulur (sekme rozeti + gelen kutusu sayfası aynı dinleyiciyi kullanır → fazladan okuma yok). */
export function InboxProvider({ children }: { children: ReactNode }) {
  const { phase, account, deps } = useAuth();
  const [msgs, setMsgs] = useState<MessageView[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notes, setNotes] = useState<AdminNote[]>([]);
  const seen = useRef<Set<string> | null>(null);
  const uid = phase === "ready" && account && ["active", "frozen"].includes(account.user.status) ? account.uid : null;
  useEffect(() => {
    seen.current = null;
    if (!uid || !deps) { setMsgs(null); return; }
    // Android: bildirim açıksa arka plan denetiminin oturum bilgisini (yenileme belirteci) güncel tut.
    const br = androidBridge(); const cfg = pushCfg(); const cu = deps.auth?.currentUser;
    // Android uygulamasında bildirimler varsayılan AÇIK: kullanıcı hiç seçmediyse ilk girişte açılır ve sistem izni istenir.
    if (br?.enableNotifications && !notifyChosen()) setNotify(true);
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
  // SHADOW YÖNETİM duyuruları (bireysel + toplu): rozet sayısına eklenir.
  useEffect(() => {
    if (!uid || !deps) { setNotes([]); return; }
    try { return subscribeAdminNotes(deps, uid, setNotes); } catch { return undefined; }   // yönetim duyurusu okunamazsa gelen kutusu yine çalışır
  }, [uid, deps]);
  const notesRef = useRef(notes); notesRef.current = notes;
  const readNotes = () => {
    const list = notesRef.current.filter((n) => !n.read);
    if (!list.length) return;
    markBroadcastsSeen(list.filter((n) => n.kind === "broadcast").map((n) => n.id));
    if (deps) list.filter((n) => n.kind === "direct").forEach((n) => void markNoteRead(deps, n));
    setNotes((cur) => cur.map((n) => ({ ...n, read: true })));
  };
  const unreadNotes = notes.filter((n) => !n.read).length;
  const value = useMemo<InboxState>(() => ({ msgs, error, notes, unreadNotes, readNotes, unread: (msgs ?? []).filter((m) => !m.read && !m.archived).length + unreadNotes }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [msgs, error, notes, unreadNotes]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
