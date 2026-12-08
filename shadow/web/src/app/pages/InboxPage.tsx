import { useEffect, useMemo, useRef, useState } from "react";
import { HomeTop } from "../components/HomeTop";
import { getHiddenWords, getLinkFilter, getNotify, isFiltered, notifyChosen, setNotify } from "../ngl/local";
import { ngl } from "../ngl/strings";
import { playPing } from "../ngl/ping";
import { androidBridge } from "../../shared/share/nativeShare";
import { pushCfg } from "../ngl/pushCfg";
import { ago } from "../ngl/time";
import { useInbox } from "../inbox/InboxContext";
import { Link, Navigate, useSearchParams } from "react-router-dom";
import type { Deps } from "../../shared/auth/accountService";
import type { Account } from "../../shared/domain/types";
import { getLocale, t, tf, type MessageKey } from "../../shared/i18n";
import { markRead } from "../../shared/messages/messageService";
import { useAuth } from "../auth/AuthContext";
import { Alert } from "../components/ui";
import { subscribeSenderHints, type SenderHintView } from "../../shared/messages/senderHints";
import { catLabel } from "../components/catLabel";
import { profileUrl } from "./MePage";
import { MessageScreen } from "./MessageScreen";
import type { AdminNote } from "../../shared/messages/adminNotes";

type Tab = "inbox" | "favorites" | "archive";

/** Alıcının gelen kutusu. Gönderen kimliği (anonim oturum UID'si) bu katmana HİÇ ulaşmaz (MessageView'da alan yoktur). */
export function InboxPage() {
  const { phase, account, deps } = useAuth();
  if (phase === "signedOut") return <Navigate to="/app/login" replace />;
  if (phase === "needsProfile") return <Navigate to="/app/me" replace />;
  if (phase !== "ready" || !account || !deps) return <p className="sh-muted">{t("common.loading")}</p>;
  const st = account.user.status;
  if (st === "suspended" || st === "banned" || st === "deleted") return <Navigate to="/app/me" replace />;
  return <Inbox deps={deps} account={account} />;
}

function Inbox({ deps, account }: { deps: Deps; account: Account }) {
  const uid = account.uid;
  const { msgs, error: loadErr, notes, readNotes } = useInbox();
  const [tab, setTab] = useState<Tab>("inbox");
  const [selected, setSelected] = useState<string | null>(null);
  const readTried = useRef(new Set<string>());
  const active = account.user.status === "active";
  // Premium: gönderen ipuçları (kaba, doğrulanmamış) + filtreler. Premium değilse sorgu hiç atılmaz; kural zaten reddeder.
  const [hints, setHints] = useState<Map<string, SenderHintView>>(new Map());
  const [hintsLocked, setHintsLocked] = useState(!account.premium);
  const [params] = useSearchParams();
  const [fStatus, setFStatus] = useState<"all" | "unread" | "replied">(params.get("tab") === "replied" ? "replied" : "all");
  const [fDevice, setFDevice] = useState("all");
  const [fSource, setFSource] = useState("all");
  useEffect(() => {
    if (!account.premium) { setHintsLocked(true); setHints(new Map()); return; }
    setHintsLocked(false);
    return subscribeSenderHints(deps, uid, setHints, () => setHintsLocked(true), () => {});
  }, [deps, uid, account.premium]);

  // Gizli kelime / bağlantı filtresi (cihaz tercihi): eşleşen mesajlar listede görünmez.
  const hiddenWords = useMemo(() => getHiddenWords(), []);
  const linkFilter = useMemo(() => getLinkFilter(), []);
  const visible = useMemo(() => (msgs ?? []).filter((m) => !isFiltered(m.body, hiddenWords, linkFilter)), [msgs, hiddenWords, linkFilter]);
  const hiddenCount = (msgs?.length ?? 0) - visible.length;
  const shown = useMemo(() => visible.filter((m) => (tab === "inbox" ? !m.archived : tab === "favorites" ? m.favorite : m.archived))
    .filter((m) => fStatus === "all" || (fStatus === "unread" ? !m.read : !!m.reply))
    .filter((m) => fDevice === "all" || hints.get(m.id)?.deviceCat === fDevice)
    .filter((m) => fSource === "all" || hints.get(m.id)?.source === fSource), [visible, tab, fStatus, fDevice, fSource, hints]);
  const unread = visible.filter((m) => !m.read && !m.archived).length;
  const [notesOpen, setNotesOpen] = useState(true);
  const current = msgs?.find((m) => m.id === selected) ?? null;

  // Açılan mesaj okundu olarak işaretlenir (yalnızca bir kez denenir; kurallar da tek yazıma izin verir).
  useEffect(() => {
    if (current && !current.read && active && !readTried.current.has(current.id)) {
      readTried.current.add(current.id);
      markRead(deps, current.id).catch(() => {});
    }
  }, [current, active, deps]);

  return (
    <div className="ngl-home ngl-enter">
      <HomeTop tab="inbox" />
      <NotifyRow />
      {notes.length > 0 ? <AdminNotes notes={notesOpen ? notes : notes.slice(0, 1)} onOpen={() => { setNotesOpen(true); readNotes(); }} /> : null}
      <div className="stack ngl-inbox">
      {msgs !== null && !loadErr && msgs.length === 0 ? <EmptyInbox /> : (
      <section className="ngl-msgs stack">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: 0 }}>{t("inbox.title")} {account.premium ? <small className="sh-badge" data-testid="premium-badge">{t("common.premiumBadge")}</small> : null}</h2>
          {unread > 0 ? <span className="sh-badge" data-testid="unread-count">{tf("inbox.unread", { n: unread })}</span> : null}
        </div>
        {account.user.status === "frozen" ? <Alert kind="info">{t("inbox.readonly")}</Alert> : null}
        <div className="tabs" role="tablist">
          {(["inbox", "favorites", "archive"] as Tab[]).map((x) => (
            <button key={x} role="tab" aria-selected={tab === x} className={`tab${tab === x ? " on" : ""}`} onClick={() => { setTab(x); setSelected(null); }}>{t(`inbox.tab.${x}` as MessageKey)}</button>
          ))}
        </div>
        <div data-testid="inbox-filters" className="ngl-fchips" role="group" aria-label={t("inbox.filter.status")}>
          {(["all", "unread", "replied"] as const).map((k) => (
            <button key={k} type="button" className={`ngl-fchip${fStatus === k ? " on" : ""}`} aria-pressed={fStatus === k} onClick={() => setFStatus(k)}>{t(`inbox.filter.${k}` as MessageKey)}</button>
          ))}
          {hintsLocked ? <small className="sh-muted" data-testid="filters-locked">{t("inbox.filter.locked")} <Link to="/app/premium">{t("premium.seeAll")}</Link></small> : (
            <details className="ngl-fmore">
              <summary>{getLocale() === "tr" ? "Daha fazla filtre" : "More filters"}</summary>
              <label>{t("inbox.filter.device")}{" "}
                <select value={fDevice} onChange={(e) => setFDevice(e.target.value)}>
                  <option value="all">{t("inbox.filter.all")}</option>{["mobile", "desktop", "tablet", "other"].map((k) => <option key={k} value={k}>{catLabel(k)}</option>)}
                </select></label>
              <label>{t("inbox.filter.source")}{" "}
                <select value={fSource} onChange={(e) => setFSource(e.target.value)}>
                  <option value="all">{t("inbox.filter.all")}</option>{["direct", "instagram", "snapchat", "whatsapp", "twitter", "tiktok", "telegram", "other"].map((k) => <option key={k} value={k}>{catLabel(k)}</option>)}
                </select></label>
            </details>
          )}
        </div>
        {loadErr ? <Alert>{loadErr}</Alert> : null}
        {msgs === null && !loadErr ? <p className="sh-muted">{t("common.loading")}</p> : null}
        {msgs !== null && shown.length === 0 ? (
          <div className="empty">
            <p className="sh-muted">{t("inbox.empty")}</p>
            <code className="link-box">{profileUrl(account.user.usernameLower)}</code>
          </div>
        ) : null}
        <ul className="ngl-rows">
          {shown.map((m) => (
            <li key={m.id}>
              <button type="button" className={`ngl-row${m.read ? "" : " unread"}${m.id === selected ? " on" : ""}`} data-testid="inbox-item" onClick={() => setSelected(m.id)}>
                <span className={`ngl-env${m.read ? "" : " new"}`} aria-hidden="true"><EnvHeart /></span>
                <span className="ngl-row-main">
                  {!m.read ? <span className="ngl-row-new">{t("inbox.newMsg")}</span> : <span className="ngl-row-text">{m.modStatus === "removed" ? t("inbox.removed") : m.body}</span>}
                  <small className="ngl-row-meta">{m.favorite ? "★ " : ""}{m.reply ? "↩ " : ""}{m.senderBlocked ? `⛔ ${t("inbox.blocked")} · ` : ""}{ago(m.createdAt, getLocale())}</small>
                </span>
              </button>
            </li>
          ))}
        </ul>
        {hiddenCount > 0 ? <p className="sh-muted ngl-pick" data-testid="hidden-count">{getLocale() === "tr" ? `${hiddenCount} mesaj filtre nedeniyle gizlendi` : `${hiddenCount} message(s) hidden by your filters`}</p> : null}
        {msgs !== null && shown.length > 0 && !current ? <p className="sh-muted ngl-pick">{t("inbox.select")}</p> : null}
      </section>
      )}
      </div>
      {msgs !== null && msgs.length > 0 ? (
        <div className="ngl-who">
          {account.premium
            ? <button type="button" className="ngl-who-btn" data-testid="who-sent" onClick={() => { const first = shown.find((x) => !x.read) ?? shown[0]; if (first) setSelected(first.id); }}>{ngl("whoSent")}</button>
            : <Link to="/app/premium" className="ngl-who-btn" data-testid="who-sent">{ngl("whoSent")}</Link>}
        </div>
      ) : null}
      {current ? <MessageScreen key={current.id} deps={deps} account={account} m={current} hint={hints.get(current.id) ?? null} hintsLocked={hintsLocked} active={active} onClose={() => setSelected(null)} /> : null}
    </div>
  );
}

/** "SHADOW YÖNETİM" resmi mesajları: özel yönetici rozetiyle gelen kutusunun en üstünde. Okunmamışlar vurgulanır, dokununca okundu olur. */
function AdminNotes({ notes, onOpen }: { notes: AdminNote[]; onOpen: () => void }) {
  return (
    <section className="ngl-admin-notes stack" data-testid="admin-notes" aria-label="SHADOW YÖNETİM">
      {notes.slice(0, 5).map((n) => (
        <button key={`${n.kind}-${n.id}`} type="button" className={`ngl-note${n.read ? "" : " unread"}`} data-testid="admin-note" onClick={onOpen}>
          <span className="ngl-note-badge"><svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 2 4 5.5v6c0 5 3.4 8.8 8 10.5 4.6-1.7 8-5.5 8-10.5v-6zm-1.2 14.2-3.4-3.4 1.4-1.4 2 2 4.6-4.6 1.4 1.4z" /></svg>SHADOW YÖNETİM</span>
          <strong>{n.title}</strong>
          <span className="ngl-note-body">{n.body}</span>
          <small>{ago(n.at, getLocale())}</small>
        </button>
      ))}
    </section>
  );
}

const EnvHeart = () => (
  <svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M4 5h16a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zm0 2v.5l8 5 8-5V7zm16 10V9.9l-8 5-8-5V17z" opacity=".95" /><path fill="#fff" d="M12 16.2s-2.1-1.3-2.1-2.6a1.2 1.2 0 0 1 2.1-.8 1.2 1.2 0 0 1 2.1.8c0 1.3-2.1 2.6-2.1 2.6z" /></svg>
);

/** Bildirim anahtarı: yalnızca tarayıcı bildirim izni verilirse açılır (SHADOW açıkken yeni mesajda bildirim). */
function NotifyRow() {
  const { account, deps } = useAuth();
  const br = androidBridge();
  const native = !!br?.enableNotifications;
  const supported = native || (typeof Notification !== "undefined" && !/ShadowAndroid/i.test(navigator.userAgent));
  const [on, setOn] = useState((getNotify() || (native && !notifyChosen())) && (native || (supported && Notification.permission === "granted")));
  const [blocked, setBlocked] = useState(!native && supported && Notification.permission === "denied");
  // Desteklenmeyen ortamda ya da izin kalıcı reddedilmişse kart hiç gösterilmez: kullanıcıya hata yazılmaz.
  if (!supported || blocked) return null;
  const toggle = async () => {
    if (on) { setNotify(false); setOn(false); if (native) br!.disableNotifications?.(); return; }
    if (native) {
      const cfg = pushCfg(); const u = deps?.auth.currentUser;
      if (!cfg || !u || !account) return;
      br!.enableNotifications!(account.uid, cfg.apiKey, cfg.projectId, u.refreshToken);
      setNotify(true); setOn(true); playPing();
      return;
    }
    const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (perm === "granted") { setNotify(true); setOn(true); } else if (perm === "denied") setBlocked(true);
  };
  return (
    <section className="ngl-notify" data-testid="notify-row">
      <div><strong>{ngl("notifyTitle")} 🔔</strong><small>{ngl("notifySub")}</small></div>
      <button type="button" role="switch" aria-checked={on} aria-label={ngl("notifyTitle")} className={`ngl-switch${on ? " on" : ""}`} onClick={() => void toggle()}><i /></button>
    </section>
  );
}

function EmptyInbox() {
  return (
    <section className="ngl-empty" data-testid="inbox-empty">
      <h2>{ngl("emptyTitle")}</h2>
      <p>{ngl("emptySub")}</p>
      <div className="ngl-skeleton" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} />)}</div>
      <Link to="/app/me" className="ngl-cta black" data-testid="get-messages">{ngl("getMessages")}</Link>
    </section>
  );
}
