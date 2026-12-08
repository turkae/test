import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import type { Deps } from "../../shared/auth/accountService";
import { cardFromQuestionId } from "../../shared/domain/cards";
import { questionById } from "../../shared/domain/questions";
import type { Account } from "../../shared/domain/types";
import { getLocale, t, type MessageKey } from "../../shared/i18n";
import {
  blockSender, deleteMessage, replyToMessage, reportMessage, REPORT_REASONS, setArchived, setFavorite, unblockSender,
  type MessageView, type ReportReason,
} from "../../shared/messages/messageService";
import { shareStoryToInstagram, shareToWhatsApp } from "../../shared/share/nativeShare";
import { renderNglCard, renderNglSticker, shareOrDownload } from "../../shared/share/storyCard";
import type { SenderHintView } from "../../shared/messages/senderHints";
import { dayPartOf } from "../../shared/messages/senderHints";
import { catLabel } from "../components/catLabel";
import { Alert, messageErrorText } from "../components/ui";
import { getPlatform, setPlatform } from "../ngl/local";
import { PlatformPill } from "../components/ShareGuide";
import { PlatformIcon } from "../components/PlatformIcon";
import { PLATFORMS, type Platform } from "../ngl/strings";
import { profileUrl } from "./MePage";

const L = (tr: string, en: string) => (getLocale() === "tr" ? tr : en);
const fmt = (d: Date | null) => (d ? d.toLocaleString(getLocale() === "tr" ? "tr-TR" : "en-GB") : "–");

/** Hikâye arka planı renkleri (renk çarkı). İlk renk beyazdır. */
export const BG_PALETTE: ReadonlyArray<readonly [string, string]> = [
  ["#ffffff", "#ffffff"], ["#ffe4ec", "#ffc2d4"], ["#fff1cc", "#ffd27a"], ["#d9f7e4", "#8fe3b0"],
  ["#dbeafe", "#93c5fd"], ["#ede0ff", "#c4a1ff"], ["#1f2937", "#0b0f19"], ["#ff5a7a", "#ff9a3c"],
];
const DEFAULT_FROM = "#ee1d8f", DEFAULT_TO = "#ff8a1e";

/** NGL mesaj ekranı: tam ekran kart + platform seçici + "cevap ver" + Seçenekler (sil / engelle / bildir). */
export function MessageScreen({ deps, account, m, hint, hintsLocked, active, onClose }: {
  deps: Deps; account: Account; m: MessageView; hint: SenderHintView | null; hintsLocked: boolean; active: boolean; onClose: () => void;
}) {
  const uid = account.uid;
  const locale = getLocale();
  const [platform, setPlatformState] = useState<Platform>(getPlatform());
  const [bg, setBg] = useState(0);
  const [sheet, setSheet] = useState<null | "opts" | "report" | "delete" | "reply">(null);
  const [reply, setReply] = useState(m.reply?.text ?? "");
  const [reason, setReason] = useState<ReportReason>("harassment");
  const [reportNote, setReportNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ kind: "ok" | "error" | "info"; text: string } | null>(null);
  const removed = m.modStatus === "removed";

  const card = cardFromQuestionId(m.questionId);
  const q = questionById(m.questionId);
  const prompt = card ? card.prompt[locale] : q ? q[locale] : L("bana anonim olarak mesajlar gönder!", "send me anonymous messages!");
  const from = card?.from ?? DEFAULT_FROM, to = card?.to ?? DEFAULT_TO;
  const [bgA, bgB] = BG_PALETTE[bg]!;
  const dark = bg === 6;
  const link = profileUrl(account.user.usernameLower);
  const footer = L("SHADOW ekibinden ❤ ile gönderildi", "Sent with ❤ from the SHADOW team");
  const pageBg = useMemo(() => `linear-gradient(180deg, ${bgA}, ${bgB})`, [bgA, bgB]);

  const run = async (fn: () => Promise<void>, ok?: string) => {
    if (busy) return;
    setBusy(true); setNote(null);
    try { await fn(); if (ok) setNote({ kind: "ok", text: ok }); } catch (e) { setNote({ kind: "error", text: messageErrorText(e) }); } finally { setBusy(false); }
  };
  const image = () => renderNglCard({ prompt, message: m.body, from, to, bgA, bgB, footer: `${footer}\n${link}` });
  const saveImage = () => run(async () => {
    const how = await shareOrDownload(await image(), `shadow-${m.id}.png`, "SHADOW");
    setNote({ kind: "ok", text: how === "shared" ? L("Kart paylaşıldı.", "Card shared.") : L("Kart indirildi.", "Card downloaded.") });
  });
  const answer = () => {
    if (removed) return;
    if (platform === "x") { setSheet("reply"); return; }
    void run(async () => {
      if (platform === "whatsapp") { await shareToWhatsApp(`“${m.body}”`, link); return; }
      if (platform === "instagram") {
        // NGL gibi: Instagram hikâye düzenleyicisi kart çıkartmasıyla DOĞRUDAN açılır.
        const how = await shareStoryToInstagram(await renderNglSticker({ prompt, message: m.body, from, to }), link, bgA, bgB);
        if (how === "native") return;
      }
      await shareOrDownload(await image(), `shadow-${m.id}.png`, "SHADOW");
    });
  };
  const sendReply = () => run(async () => {
    await replyToMessage(deps, m.id, reply);
    window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(`“${m.body}” → ${reply}`.slice(0, 240))}&url=${encodeURIComponent(link)}`, "_blank", "noopener");
    setSheet(null);
  }, t("common.saved"));
  const pick = (p: Platform) => { setPlatformState(p); setPlatform(p); };
  const pl = PLATFORMS.find((x) => x.id === platform)!;

  return (
    <div className={`ngl-msgscreen${dark ? " dark" : ""}`} role="dialog" aria-modal="true" aria-label={t("inbox.title")} style={{ background: pageBg }} data-testid="detail">
      <div className="ngl-ms-inner">
        <header className="ngl-ms-top">
          <button type="button" className="ngl-round" data-testid="detail-close" aria-label={L("Geri", "Back")} onClick={onClose}>‹</button>
          <PlatformPill value={platform} onChange={pick} />
          <button type="button" className="ngl-round" data-testid="msg-options" aria-label={L("Seçenekler", "Options")} onClick={() => setSheet("opts")}>⚠</button>
        </header>

        <article className="ngl-mcard" data-testid="msg-card">
          <div className="ngl-mcard-h" style={{ background: `linear-gradient(135deg, ${from}, ${to})` }}><p>{prompt}</p></div>
          <div className="ngl-mcard-b"><blockquote data-testid="msg-body">{removed ? t("inbox.removed") : m.body}</blockquote></div>
        </article>

        <div className="ngl-mtools">
          <button type="button" className="ngl-wheel" data-testid="bg-wheel" aria-label={L("Arka plan rengi", "Background color")} onClick={() => setBg((b) => (b + 1) % BG_PALETTE.length)} />
          <button type="button" className="ngl-cam" data-testid="save-card" aria-label={L("Kartı kaydet", "Save card")} disabled={busy || removed} onClick={() => void saveImage()}>📷</button>
        </div>

        <section className="ngl-ms-hints" data-testid="hints">
          {hintsLocked ? <Link to="/app/premium" className="ngl-whochip" data-testid="lock-senderHints">{L("👀 Kim gönderdi? Premium ile ipuçlarını gör", "👀 Who sent it? See hints with Premium")}</Link> : hint ? (
            <>
              <strong>{t("hints.title")}</strong>
              <ul className="meta-list" data-testid="hints-list">
                <li>{t("hints.device")}: {catLabel(hint.deviceCat)}</li>
                <li>{t("hints.os")}: {catLabel(hint.osCat)}</li>
                <li>{t("hints.browser")}: {catLabel(hint.browserCat)}</li>
                <li>{t("hints.screen")}: {catLabel(hint.screenCat)}</li>
                <li>{t("hints.source")}: {catLabel(hint.source)}</li>
                {hint.sentAt ? <li>{t("hints.time")}: {t(`hints.part.${dayPartOf(hint.sentAt)}` as MessageKey)} ({fmt(hint.sentAt)})</li> : null}
              </ul>
              <small>{t("hints.untrusted")}</small>
            </>
          ) : <small>{t("hints.none")}</small>}
        </section>

        <p className="ngl-ms-foot">{footer}</p>
        {note ? <div className="ngl-ms-note"><Alert kind={note.kind}>{note.text}</Alert></div> : null}
        <button type="button" className="ngl-answer" data-testid="answer" disabled={busy || removed} onClick={answer}>
          <PlatformIcon id={platform} size={22} /> {L("cevap ver", "reply")}<span className="sr-only"> ({pl.label})</span>
        </button>
      </div>

      {sheet ? (
        <div className="ngl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) setSheet(null); }}>
          {sheet === "opts" ? (
            <section className="ngl-sheetbox ngl-optlist" role="dialog" aria-label={L("Seçenekler", "Options")}>
              <i className="ngl-grab" aria-hidden="true" />
              <h2>{L("Seçenekler", "Options")}</h2>
              <div className="ngl-opt-group">
                <button type="button" className="ngl-opt-row" onClick={() => setSheet("delete")}><span className="ngl-oi">🗑</span><span>{L("Mesajı sil", "Delete message")}</span><i>›</i></button>
                <button type="button" className="ngl-opt-row red" disabled={busy || !active} onClick={() => { setSheet(null); void run(() => (m.senderBlocked ? unblockSender(deps, uid, m.id) : blockSender(deps, uid, m.id)), m.senderBlocked ? L("Engel kaldırıldı.", "Unblocked.") : L("Gönderen engellendi.", "Sender blocked.")); }}><span className="ngl-oi">✋</span><span>{m.senderBlocked ? t("inbox.unblock") : L("Göndereni engelle", "Block sender")}</span><i>›</i></button>
                <button type="button" className="ngl-opt-row red" disabled={!active} onClick={() => setSheet("report")}><span className="ngl-oi">⚑</span><span>{L("Mesaj bildir", "Report message")}</span><i>›</i></button>
                <button type="button" className="ngl-opt-row" disabled={busy || !active} onClick={() => { setSheet(null); void run(() => setFavorite(deps, m.id, !m.favorite)); }}><span className="ngl-oi">{m.favorite ? "★" : "☆"}</span><span>{m.favorite ? t("inbox.unfavorite") : t("inbox.favorite")}</span><i>›</i></button>
                <button type="button" className="ngl-opt-row" disabled={busy || !active} onClick={() => { setSheet(null); void run(() => setArchived(deps, m.id, !m.archived)); }}><span className="ngl-oi">🗂</span><span>{m.archived ? t("inbox.unarchive") : t("inbox.archive")}</span><i>›</i></button>
              </div>
              <small className="sh-muted">{t("inbox.block.note")}</small>
            </section>
          ) : null}
          {sheet === "delete" ? (
            <section className="ngl-sheetbox" role="alertdialog" aria-label={L("Mesajı sil", "Delete message")}>
              <h2>{t("inbox.delete.confirm")}</h2>
              <button type="button" className="ngl-cta black" disabled={busy} onClick={() => void run(async () => { await deleteMessage(deps, m.id); setSheet(null); onClose(); })}>{t("inbox.delete.yes")}</button>
              <button type="button" className="ngl-ghost" onClick={() => setSheet(null)}>{t("common.cancel")}</button>
            </section>
          ) : null}
          {sheet === "report" ? (
            <section className="ngl-sheetbox" role="dialog" aria-label={L("Mesaj bildir", "Report message")}>
              <h2>{L("Mesaj bildir", "Report message")}</h2>
              <div className="f-field"><label htmlFor="rr">{t("inbox.report.reason")}</label>
                <select id="rr" value={reason} onChange={(e) => setReason(e.target.value as ReportReason)}>{REPORT_REASONS.map((r) => <option key={r} value={r}>{t(`report.reason.${r}` as MessageKey)}</option>)}</select></div>
              <div className="f-field"><label htmlFor="rn">{t("inbox.report.note")}</label>
                <textarea id="rn" rows={2} maxLength={300} value={reportNote} onChange={(e) => setReportNote(e.target.value)} /></div>
              <button type="button" className="ngl-cta black" disabled={busy} onClick={() => void run(async () => { await reportMessage(deps, uid, m.id, reason, reportNote); setSheet(null); }, t("inbox.report.sent"))}>{t("inbox.report.send")}</button>
            </section>
          ) : null}
          {sheet === "reply" ? (
            <section className="ngl-sheetbox ngl-replybox" role="dialog" aria-label={L("Yanıtla", "Reply")}>
              <div className="ngl-replyrow">
                <input aria-label={L("Yanıtın", "Your reply")} autoFocus maxLength={300} placeholder={L("Yanıtınızı yazın…", "Write your reply…")} value={reply} onChange={(e) => setReply(e.target.value)} />
                <button type="button" className="ngl-replysend" disabled={busy || reply.trim().length === 0 || !active} onClick={() => void sendReply()}>{L("Yanıtla", "Reply")}</button>
              </div>
            </section>
          ) : null}
        </div>
      ) : null}
      {!active ? <p className="ngl-ms-frozen"><Link to="/app/settings">{t("inbox.readonly")}</Link></p> : null}
    </div>
  );
}
