import { useState } from "react";
import { Link } from "react-router-dom";
import { banIp, feedLinkPath, getMessageDetail, moderateMessage, sendNotification, setUserStatus } from "./adminService";
import { Icon } from "./Icon";
import { ActionStatus, ConfirmButton, Drawer, Field, useAction, useAdmin, useLoad } from "./ui";

export const TR_TIME = (d: Date | null | undefined) => (d ? d.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) + " (UTC+3)" : "—");
export const DEVICE_TR: Record<string, string> = { android: "Android", iphone: "iPhone", windows: "Windows", mac: "Mac", linux: "Linux", other: "Diğer" };
export const place = (x: { city: string; country: string } | null | undefined) => (x ? [x.city, x.country].filter((s) => s && s !== "bilinmiyor").join(", ") || "bilinmiyor" : "bilinmiyor");
const DEVICE_ICON = (t: string) => (t === "windows" || t === "mac" || t === "linux" ? "desktop" : "device");

/** Mesaj ayrıntı çekmecesi: içerik, gönderen/alıcı, UTC+3 zamanı, IP, konum, cihaz bilgileri ve tek tıkla işlemler. Canlı akış ve Mesajlar sayfası ortak kullanır. */
export function MessageSheet({ id, onClose, onChanged }: { id: string; onClose: () => void; onChanged?: () => void }) {
  const { deps, guard } = useAdmin();
  const d = useLoad(() => getMessageDetail(deps, id), [deps, id]);
  const a = useAction();
  const [note, setNote] = useState(false);
  const [title, setTitle] = useState("SHADOW YÖNETİM"); const [body, setBody] = useState("");
  const run = (fn: () => Promise<unknown>, ok: string, reload = true) => async () => { if (await a.run(() => guard(fn), ok) && reload) { d.reload(); onChanged?.(); } };
  const m = d.data?.message; const tel = d.data?.telemetry ?? null;
  return (
    <Drawer title="Mesaj ayrıntısı" onClose={onClose} testId="message-sheet">
      {d.error ? <div className="hud-notice error" role="alert">{d.error}</div> : null}
      {!d.data || !m ? (d.error ? null : <p className="hud-muted">Yükleniyor…</p>) : (
        <div className="msh" data-testid="message-detail">
          <blockquote className="hud-quote msh-body" data-testid="message-body">{m.body}</blockquote>
          <div className="msh-badges">
            <span className="hud-badge"><Icon name="audit" size={13} /> {TR_TIME(m.createdAt)}</span>
            {m.modStatus === "removed" ? <span className="hud-badge danger">KALDIRILDI</span> : m.modStatus === "flagged" ? <span className="hud-badge warn">İŞARETLİ</span> : <span className="hud-badge ok">NORMAL</span>}
            {m.replied ? <span className="hud-badge ok">YANITLANDI</span> : null}
            {d.data.banned ? <span className="hud-badge danger">OTURUM ENGELLİ</span> : null}
          </div>
          <dl className="msh-grid">
            <div><dt>Kimden</dt><dd>{d.data.senderName ? <>@{d.data.senderName} <span className="hud-muted">(beyan)</span></> : "Anonim ziyaretçi"}</dd></div>
            <div><dt>Kime</dt><dd>@{d.data.recipientName || "?"}</dd></div>
            <div><dt>Bağlantı</dt><dd><code>{feedLinkPath({ recipientName: d.data.recipientName, questionId: m.questionId })}</code></dd></div>
            <div><dt>Kaynak</dt><dd>{d.data.referrer || d.data.hint?.source || "doğrudan"}</dd></div>
          </dl>
          {tel ? (
            <div className="msh-tel" data-testid="sender-telemetry">
              <span className="chipx ip"><Icon name="globe" size={14} /><code>{tel.ip}</code></span>
              <span className="chipx"><Icon name="telemetry" size={14} />{place(tel)}</span>
              <span className="chipx">{tel.isp || "—"}</span>
              <span className="chipx"><Icon name={DEVICE_ICON(tel.deviceType)} size={14} />{DEVICE_TR[tel.deviceType] ?? tel.deviceType} · {tel.os}</span>
              <span className="chipx">{tel.browser}</span>
              <span className="chipx">{tel.screen}</span>
            </div>
          ) : d.data.hint ? (
            <div className="msh-tel"><span className="chipx">{d.data.hint.deviceCat} · {d.data.hint.osCat}</span><span className="chipx">{d.data.hint.browserCat}</span><span className="chipx">{d.data.hint.screenCat}</span></div>
          ) : null}
          <p className="hud-muted msh-id">Mesaj kimliği <code>{m.id}</code></p>
          <ActionStatus a={a} />
          <div className="msh-actions">
            {m.modStatus !== "removed" ? <ConfirmButton label="Mesajı sil" danger testId="remove-message" disabled={a.busy} onConfirm={run(() => moderateMessage(deps, id, "removed", "yönetici"), "Mesaj kaldırıldı.")} /> : null}
            {tel && tel.ip && tel.ip !== "bilinmiyor" ? <ConfirmButton label="IP'yi banla" danger testId="feed-ban-ip" disabled={a.busy} onConfirm={run(() => banIp(deps, tel.ip, "mesaj ayrıntısından engellendi"), "IP engellendi.", false)} /> : null}
            {d.data.senderUid ? <ConfirmButton label="Göndereni askıya al" danger testId="suspend-sender" disabled={a.busy} onConfirm={run(() => setUserStatus(deps, d.data!.senderUid, "suspended", "mesaj ayrıntısından askıya alındı"), "Gönderen hesap askıya alındı.", false)} /> : null}
            <ConfirmButton label="Alıcıyı askıya al" danger testId="suspend-recipient" disabled={a.busy} onConfirm={run(() => setUserStatus(deps, m.recipientUid, "suspended", "mesaj ayrıntısından askıya alındı"), "Alıcı hesap askıya alındı.", false)} />
            <button type="button" className="hud-btn ghost" onClick={() => setNote((v) => !v)}><Icon name="send" size={16} /> Alıcıya yönetim mesajı</button>
            <Link className="hud-btn ghost" to={`/telemetry?ip=${encodeURIComponent(tel?.ip ?? "")}`} onClick={onClose} aria-disabled={!tel}><Icon name="eye" size={16} /> IP hareketleri</Link>
          </div>
          {note ? (
            <form className="hud-form" onSubmit={(e) => { e.preventDefault(); void run(() => sendNotification(deps, m.recipientUid, "system", title, body), "Yönetim mesajı gönderildi.", false)().then(() => setBody("")); }}>
              <Field label="Başlık"><input value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} aria-label="Yönetim mesajı başlığı" /></Field>
              <Field label="Mesaj"><textarea value={body} maxLength={300} onChange={(e) => setBody(e.target.value)} aria-label="Yönetim mesajı" /></Field>
              <button className="hud-btn" type="submit" disabled={a.busy || !title.trim() || !body.trim()}>Gönder</button>
            </form>
          ) : null}
        </div>
      )}
    </Drawer>
  );
}
