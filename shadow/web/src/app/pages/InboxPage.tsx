import { useEffect, useMemo, useRef, useState } from "react";
import { HomeTop } from "../components/HomeTop";
import { getNotify, setNotify } from "../ngl/local";
import { ngl } from "../ngl/strings";
import { useInbox } from "../inbox/InboxContext";
import { Link, Navigate } from "react-router-dom";
import type { Deps } from "../../shared/auth/accountService";
import type { Account } from "../../shared/domain/types";
import { questionText } from "../../shared/domain/questions";
import { getLocale, t, tf, type MessageKey } from "../../shared/i18n";
import { MessageError } from "../../shared/messages/errors";
import {
  blockSender, deleteMessage, markRead, replyToMessage, reportMessage, REPORT_REASONS, setArchived, setFavorite,
  unblockSender, type MessageView, type ReportReason,
} from "../../shared/messages/messageService";
import { renderStoryCard, shareOrDownload } from "../../shared/share/storyCard";
import { shareToWhatsApp } from "../../shared/share/nativeShare";
import { useAuth } from "../auth/AuthContext";
import { Alert, Button, messageErrorText } from "../components/ui";
import { subscribeSenderHints, dayPartOf, type SenderHintView } from "../../shared/messages/senderHints";
import { catLabel } from "../components/catLabel";
import { PremiumLock } from "../components/PremiumLock";
import { profileUrl } from "./MePage";

type Tab = "inbox" | "favorites" | "archive";
const fmt = (d: Date | null) => (d ? d.toLocaleString(getLocale() === "tr" ? "tr-TR" : "en-GB") : "–");

/** Alıcının gelen kutusu. Gönderen kimliği (anonim oturum UID'si) bu katmana HİÇ ulaşmaz (MessageView'da alan yoktur). */
export function InboxPage() {
  const { phase, account, deps, user } = useAuth();
  if (phase === "signedOut") return <Navigate to="/app/login" replace />;
  if (phase === "needsProfile") return <Navigate to="/app/me" replace />;
  if (phase !== "ready" || !account || !deps) return <p className="sh-muted">{t("common.loading")}</p>;
  const st = account.user.status;
  if (st === "suspended" || st === "banned" || st === "deleted") return <Navigate to="/app/me" replace />;
  return <Inbox deps={deps} account={account} unverified={!!user && !user.emailVerified} />;
}

function Inbox({ deps, account, unverified }: { deps: Deps; account: Account; unverified: boolean }) {
  const uid = account.uid;
  const { msgs, error: loadErr } = useInbox();
  const [tab, setTab] = useState<Tab>("inbox");
  const [selected, setSelected] = useState<string | null>(null);
  const readTried = useRef(new Set<string>());
  const active = account.user.status === "active";
  // Premium: gönderen ipuçları (kaba, doğrulanmamış) + filtreler. Premium değilse sorgu hiç atılmaz; kural zaten reddeder.
  const [hints, setHints] = useState<Map<string, SenderHintView>>(new Map());
  const [hintsLocked, setHintsLocked] = useState(!account.premium);
  const [fStatus, setFStatus] = useState<"all" | "unread" | "replied">("all");
  const [fDevice, setFDevice] = useState("all");
  const [fSource, setFSource] = useState("all");
  useEffect(() => {
    if (!account.premium) { setHintsLocked(true); setHints(new Map()); return; }
    setHintsLocked(false);
    return subscribeSenderHints(deps, uid, setHints, () => setHintsLocked(true), () => {});
  }, [deps, uid, account.premium]);

  const shown = useMemo(() => (msgs ?? []).filter((m) => (tab === "inbox" ? !m.archived : tab === "favorites" ? m.favorite : m.archived))
    .filter((m) => fStatus === "all" || (fStatus === "unread" ? !m.read : !!m.reply))
    .filter((m) => fDevice === "all" || hints.get(m.id)?.deviceCat === fDevice)
    .filter((m) => fSource === "all" || hints.get(m.id)?.source === fSource), [msgs, tab, fStatus, fDevice, fSource, hints]);
  const unread = (msgs ?? []).filter((m) => !m.read && !m.archived).length;
  const current = msgs?.find((m) => m.id === selected) ?? null;

  // Açılan mesaj okundu olarak işaretlenir (yalnızca bir kez denenir; kurallar da tek yazıma izin verir).
  useEffect(() => {
    if (current && !current.read && active && !readTried.current.has(current.id)) {
      readTried.current.add(current.id);
      markRead(deps, current.id).catch(() => {});
    }
  }, [current, active, deps]);

  return (
    <div className="ngl-home">
      <HomeTop tab="inbox" />
      <NotifyRow />
      <div className="stack ngl-inbox">
      {msgs !== null && !loadErr && msgs.length === 0 ? <EmptyInbox /> : (
      <section className="sh-card stack">
        <div className="row" style={{ justifyContent: "space-between" }}>
          <h2 style={{ margin: 0 }}>{t("inbox.title")} {account.premium ? <small className="sh-badge" data-testid="premium-badge">{t("common.premiumBadge")}</small> : null}</h2>
          {unread > 0 ? <span className="sh-badge" data-testid="unread-count">{tf("inbox.unread", { n: unread })}</span> : null}
        </div>
        {account.user.status === "frozen" ? <Alert kind="info">{t("inbox.readonly")}</Alert> : null}
        {/* Doğrulanmamış hesap da mesaj alır; yalnızca hatırlatma gösterilir (engelleyici DEĞİL). */}
        {unverified ? <Alert kind="info"><span data-testid="verify-reminder">{t("inbox.verify")}</span> <Link to="/app/me">{t("nav.profile")}</Link></Alert> : null}
        <div className="tabs" role="tablist">
          {(["inbox", "favorites", "archive"] as Tab[]).map((x) => (
            <button key={x} role="tab" aria-selected={tab === x} className={`tab${tab === x ? " on" : ""}`} onClick={() => { setTab(x); setSelected(null); }}>{t(`inbox.tab.${x}` as MessageKey)}</button>
          ))}
        </div>
        <div data-testid="inbox-filters" className="row" style={{ flexWrap: "wrap", gap: 8 }}>
          <label>{t("inbox.filter.status")}{" "}
            <select value={fStatus} onChange={(e) => setFStatus(e.target.value as typeof fStatus)}>
              <option value="all">{t("inbox.filter.all")}</option><option value="unread">{t("inbox.filter.unread")}</option><option value="replied">{t("inbox.filter.replied")}</option>
            </select></label>
          {hintsLocked ? <small className="sh-muted" data-testid="filters-locked">{t("inbox.filter.locked")} <Link to="/app/premium">{t("premium.seeAll")}</Link></small> : (
            <>
              <label>{t("inbox.filter.device")}{" "}
                <select value={fDevice} onChange={(e) => setFDevice(e.target.value)}>
                  <option value="all">{t("inbox.filter.all")}</option>{["mobile", "desktop", "tablet", "other"].map((k) => <option key={k} value={k}>{catLabel(k)}</option>)}
                </select></label>
              <label>{t("inbox.filter.source")}{" "}
                <select value={fSource} onChange={(e) => setFSource(e.target.value)}>
                  <option value="all">{t("inbox.filter.all")}</option>{["direct", "instagram", "snapchat", "whatsapp", "twitter", "tiktok", "telegram", "other"].map((k) => <option key={k} value={k}>{catLabel(k)}</option>)}
                </select></label>
            </>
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
        <ul className="msg-list">
          {shown.map((m) => (
            <li key={m.id}>
              <button className={`msg-item${m.id === selected ? " on" : ""}${m.read ? "" : " unread"}`} data-testid="inbox-item" onClick={() => setSelected(m.id)}>
                <span className={`envelope${m.read ? "" : " new"}`} aria-hidden="true">{m.read ? "💌" : "✉️"}</span>
                {!m.read ? <span className="dot" aria-label={t("inbox.new")} /> : null}
                {!m.read ? <span className="msg-new">{t("inbox.newMsg")}</span> : null}
                <span className="msg-snippet">{m.modStatus === "removed" ? t("inbox.removed") : m.body}</span>
                <span className="msg-meta">{m.favorite ? "★ " : ""}{m.reply ? "↩ " : ""}{m.senderBlocked ? `⛔ ${t("inbox.blocked")} · ` : ""}{fmt(m.createdAt)}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      )}
      {current ? <Detail key={current.id} deps={deps} account={account} m={current} hint={hints.get(current.id) ?? null} hintsLocked={hintsLocked} active={active} onDeleted={() => setSelected(null)} /> : <p className="sh-muted">{t("inbox.select")}</p>}
      </div>
    </div>
  );
}

/** Bildirim anahtarı: yalnızca tarayıcı bildirim izni verilirse açılır (SHADOW açıkken yeni mesajda bildirim). */
function NotifyRow() {
  const [on, setOn] = useState(getNotify() && typeof Notification !== "undefined" && Notification.permission === "granted");
  const [note, setNote] = useState<string | null>(null);
  const toggle = async () => {
    setNote(null);
    if (on) { setNotify(false); setOn(false); return; }
    if (typeof Notification === "undefined") { setNote(ngl("notifyDenied")); return; }
    const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (perm === "granted") { setNotify(true); setOn(true); } else setNote(ngl("notifyDenied"));
  };
  return (
    <section className="ngl-notify" data-testid="notify-row">
      <div><strong>{ngl("notifyTitle")} 🔔</strong><small>{ngl("notifySub")}</small>{note ? <small className="err" role="alert">{note}</small> : null}</div>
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

function Detail({ deps, account, m, hint, hintsLocked, active, onDeleted }: { deps: Deps; account: Account; m: MessageView; hint: SenderHintView | null; hintsLocked: boolean; active: boolean; onDeleted: () => void }) {
  const uid = account.uid;
  const [reply, setReply] = useState(m.reply?.text ?? "");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ kind: "ok" | "error" | "info"; text: string } | null>(null);
  const [confirmDel, setConfirmDel] = useState(false);
  const [reporting, setReporting] = useState(false);
  const [reason, setReason] = useState<ReportReason>("harassment");
  const [reportNote, setReportNote] = useState("");
  const removed = m.modStatus === "removed";
  const question = questionText(m.questionId, getLocale());

  const run = async (fn: () => Promise<void>, ok?: string) => {
    if (busy) return;
    setBusy(true); setNote(null);
    try { await fn(); if (ok) setNote({ kind: "ok", text: ok }); } catch (e) { setNote({ kind: "error", text: messageErrorText(e) }); } finally { setBusy(false); }
  };

  const makeCard = () => run(async () => {
    if (!m.reply) throw new MessageError("invalid-reply");
    const blob = await renderStoryCard({
      question, message: m.body, reply: m.reply.text,
      footer: `${t("inbox.card.footer")} ${profileUrl(account.user.usernameLower)}`,
      labels: { brand: t("brand.name"), anonymous: t("inbox.anonymous"), reply: t("inbox.reply.label") },
    });
    const how = await shareOrDownload(blob, `shadow-${m.id}.png`, t("brand.name"));
    setNote({ kind: "ok", text: t(how === "shared" ? "inbox.card.shared" : "inbox.card.downloaded") });
  });

  return (
    <section className="sh-card stack" data-testid="detail">
      <div className="sh-muted">{t("inbox.anonymous")} · {t("inbox.received")}: {fmt(m.createdAt)}</div>
      {question ? <div className="question-box"><small>{t("inbox.question")}</small><div>{question}</div></div> : null}
      <blockquote className="msg-body" data-testid="msg-body">{removed ? t("inbox.removed") : m.body}</blockquote>

      <section data-testid="hints" className="stack">
        <strong>{t("hints.title")}</strong>
        {hintsLocked ? <PremiumLock feature="senderHints" /> : hint ? (
          <>
            <ul className="meta-list" data-testid="hints-list">
              <li>{t("hints.device")}: {catLabel(hint.deviceCat)}</li>
              <li>{t("hints.os")}: {catLabel(hint.osCat)}</li>
              <li>{t("hints.browser")}: {catLabel(hint.browserCat)}</li>
              <li>{t("hints.screen")}: {catLabel(hint.screenCat)}</li>
              <li>{t("hints.source")}: {catLabel(hint.source)}</li>
              {hint.sentAt ? <li>{t("hints.time")}: {t(`hints.part.${dayPartOf(hint.sentAt)}` as MessageKey)} ({fmt(hint.sentAt)})</li> : null}
            </ul>
            <small className="sh-muted">{t("hints.untrusted")}</small>
          </>
        ) : <small className="sh-muted">{t("hints.none")}</small>}
      </section>

      {!removed ? (
        <div className="f-field">
          <label htmlFor="reply">{t("inbox.reply.label")}</label>
          <textarea id="reply" rows={3} value={reply} disabled={!active} onChange={(e) => setReply(e.target.value)} />
          <div className="row">
            <Button type="button" disabled={busy || !active || reply.trim().length === 0 || reply === m.reply?.text} onClick={() => run(() => replyToMessage(deps, m.id, reply), t("common.saved"))}>
              {m.reply ? t("inbox.reply.edit") : t("inbox.reply.send")}
            </Button>
            <Button type="button" variant="ghost" disabled={busy || !m.reply} title={m.reply ? "" : t("inbox.card.needReply")} onClick={makeCard}>{t("inbox.card")}</Button>
          </div>
          {m.reply ? (
            <div className="row share-row" data-testid="card-share">
              <button type="button" className="btn btn-ig" disabled={busy} onClick={() => void makeCard()}>{t("inbox.shareCardIg")}</button>
              <button type="button" className="btn btn-wa" disabled={busy} onClick={() => void shareToWhatsApp(`“${m.body}” → ${m.reply?.text ?? ""}`.slice(0, 200), profileUrl(account.user.usernameLower))}>{t("inbox.shareCardWa")}</button>
            </div>
          ) : null}
          {!m.reply ? <small className="sh-muted">{t("inbox.card.needReply")}</small> : null}
        </div>
      ) : null}

      <div className="row">
        <Button variant="ghost" type="button" disabled={busy || !active} onClick={() => run(() => setFavorite(deps, m.id, !m.favorite))}>{m.favorite ? `★ ${t("inbox.unfavorite")}` : `☆ ${t("inbox.favorite")}`}</Button>
        <Button variant="ghost" type="button" disabled={busy || !active} onClick={() => run(() => setArchived(deps, m.id, !m.archived))}>{m.archived ? t("inbox.unarchive") : t("inbox.archive")}</Button>
        <Button variant="ghost" type="button" disabled={busy || !active} onClick={() => run(() => (m.senderBlocked ? unblockSender(deps, uid, m.id) : blockSender(deps, uid, m.id)))}>{m.senderBlocked ? t("inbox.unblock") : t("inbox.block")}</Button>
        <Button variant="ghost" type="button" disabled={busy || !active} onClick={() => setReporting((v) => !v)}>{t("inbox.report")}</Button>
        <Button variant="danger" type="button" disabled={busy} onClick={() => setConfirmDel(true)}>{t("inbox.delete")}</Button>
      </div>
      <small className="sh-muted">{t("inbox.block.note")}</small>

      {confirmDel ? (
        <div className="notice-box" role="alertdialog">
          <p>{t("inbox.delete.confirm")}</p>
          <div className="row">
            <Button variant="danger" type="button" disabled={busy} onClick={() => run(async () => { await deleteMessage(deps, m.id); onDeleted(); })}>{t("inbox.delete.yes")}</Button>
            <Button variant="ghost" type="button" onClick={() => setConfirmDel(false)}>{t("common.cancel")}</Button>
          </div>
        </div>
      ) : null}

      {reporting ? (
        <div className="notice-box">
          <div className="f-field">
            <label htmlFor="rr">{t("inbox.report.reason")}</label>
            <select id="rr" value={reason} onChange={(e) => setReason(e.target.value as ReportReason)}>
              {REPORT_REASONS.map((r) => <option key={r} value={r}>{t(`report.reason.${r}` as MessageKey)}</option>)}
            </select>
          </div>
          <div className="f-field">
            <label htmlFor="rn">{t("inbox.report.note")}</label>
            <textarea id="rn" rows={2} maxLength={300} value={reportNote} onChange={(e) => setReportNote(e.target.value)} />
          </div>
          <Button type="button" disabled={busy} onClick={() => run(async () => { await reportMessage(deps, uid, m.id, reason, reportNote); setReporting(false); }, t("inbox.report.sent"))}>{t("inbox.report.send")}</Button>
        </div>
      ) : null}

      {note ? <Alert kind={note.kind}>{note.text}</Alert> : null}
    </section>
  );
}
