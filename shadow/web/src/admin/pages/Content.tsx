import { useState } from "react";
import {
  filterMessages, getMessageDetail, listMessages, listReports, moderateMessage, resolveReport, setSenderBan,
  type MessageRow, type ModStatus, type ReportAction, type ReportRow, type ReportStatus,
} from "../adminService";
import { ActionStatus, ConfirmButton, Drawer, Field, fmt, KV, Notice, Panel, Trust, useAction, useAdmin, useLoad } from "../ui";

const MOD_TR: Record<string, string> = { ok: "normal", flagged: "işaretli", removed: "kaldırıldı" };
const REASON_TR: Record<string, string> = { spam: "Spam", harassment: "Taciz", hate: "Nefret", threat: "Tehdit", sexual: "Cinsel", other: "Diğer" };

function MessageDetailView({ id, onChanged }: { id: string; onChanged: () => void }) {
  const { deps, guard } = useAdmin();
  const d = useLoad(() => getMessageDetail(deps, id), [deps, id]);
  const a = useAction();
  const [why, setWhy] = useState("");
  if (d.error) return <Notice kind="error">{d.error}</Notice>;
  if (!d.data) return <p className="hud-muted">Yükleniyor…</p>;
  const { message: m, hint } = d.data;
  const act = (fn: () => Promise<unknown>, msg: string) => async () => { if (await a.run(() => guard(fn), msg)) { d.reload(); onChanged(); } };
  return (
    <div data-testid="message-detail">
      <h3>Doğrulanan alanlar <Trust kind="server" /></h3>
      <dl className="hud-dl">
        <KV k="Mesaj kimliği" v={<code className="hud-wrap">{m.id}</code>} />
        <KV k="Gönderim zamanı" v={fmt(m.createdAt)} />
        <KV k="Alıcı" v={<>@{d.data.recipientName || "?"} <code className="hud-wrap">{m.recipientUid}</code></>} />
        <KV k="Gönderen oturumu" v={<><code className="hud-wrap" data-testid="sender-session">{m.senderSession}</code> {d.data.banned ? <span className="hud-badge danger">ENGELLİ</span> : null}</>} />
        <KV k="Moderasyon" v={<span data-testid="mod-status">{MOD_TR[m.modStatus]}</span>} />
        <KV k="İlişkili şikâyet" v={d.data.reportIds.length} />
      </dl>
      <h3>Mesaj içeriği</h3>
      <blockquote className="hud-quote" data-testid="message-body">{m.body}</blockquote>
      <h3>Gönderen telemetrisi <Trust kind="client" /></h3>
      {d.data.telemetry ? (
        <dl className="hud-dl" data-testid="sender-telemetry">
          <KV k="IP adresi" v={<code>{d.data.telemetry.ip}</code>} /><KV k="Ülke / şehir / ISP" v={`${d.data.telemetry.country} / ${d.data.telemetry.city} / ${d.data.telemetry.isp}`} />
          <KV k="Cihaz / işletim sistemi" v={`${d.data.telemetry.deviceType} / ${d.data.telemetry.os}`} /><KV k="Tarayıcı / ekran" v={`${d.data.telemetry.browser} / ${d.data.telemetry.screen}`} />
          <KV k="Gönderim zamanı (TR)" v={d.data.telemetry.at ? d.data.telemetry.at.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul" }) : "—"} />
        </dl>
      ) : <p className="hud-muted">Bu mesaj için telemetri yok (eski mesaj, eski istemci ya da bilgi alınamadı).</p>}
      <h3>Gönderen ipuçları <Trust kind="client" /></h3>
      {hint ? (
        <dl className="hud-dl">
          <KV k="Cihaz / OS / Tarayıcı" v={`${hint.deviceCat} / ${hint.osCat} / ${hint.browserCat}`} /><KV k="Ekran" v={hint.screenCat} /><KV k="Kaynak" v={hint.source} />
          {hint.lang ? <KV k="Dil / saat dilimi (izinli)" v={`${hint.lang} / UTC${(hint.tzOffsetMin ?? 0) / 60}`} /> : null}
        </dl>
      ) : <p className="hud-muted">İpucu kaydı yok (silinmiş olabilir).</p>}
      <Notice>IP adresi, konum ve cihaz parmak izi toplanmaz; yukarıdaki ipuçları gönderenin tarayıcısının beyanıdır ve doğrulanamaz. Bu görüntüleme "message_view" olarak kaydedilir (en iyi çaba).</Notice>
      <ActionStatus a={a} />
      <Field label="Gerekçe"><input value={why} maxLength={200} onChange={(e) => setWhy(e.target.value)} aria-label="Moderasyon gerekçesi" /></Field>
      <div className="hud-row">
        {m.modStatus !== "flagged" && m.modStatus !== "removed" ? <button className="hud-btn" disabled={a.busy} onClick={act(() => moderateMessage(deps, id, "flagged", why), "İşaretlendi.")}>İşaretle</button> : null}
        {m.modStatus === "flagged" ? <button className="hud-btn" disabled={a.busy} onClick={act(() => moderateMessage(deps, id, "ok", why), "İşaret kaldırıldı.")}>İşareti kaldır</button> : null}
        {m.modStatus !== "removed" ? <ConfirmButton label="İçeriği kaldır (geri alınamaz)" danger testId="remove-message" disabled={a.busy} onConfirm={act(() => moderateMessage(deps, id, "removed", why), "İçerik kaldırıldı.")} /> : <span className="hud-badge">içerik silinmiş</span>}
        {!d.data.banned
          ? <ConfirmButton label="Gönderen oturumunu engelle" danger testId="ban-session" disabled={a.busy} onConfirm={act(() => setSenderBan(deps, m.senderSession, true, why), "Oturum engellendi.")} />
          : <ConfirmButton label="Engeli kaldır" testId="unban-session" disabled={a.busy} onConfirm={act(() => setSenderBan(deps, m.senderSession, false, why), "Engel kaldırıldı.")} />}
      </div>
    </div>
  );
}

const ST: Array<[ModStatus | "all", string]> = [["all", "Hepsi"], ["ok", "Normal"], ["flagged", "İşaretli"], ["removed", "Kaldırılan"]];
const ago = (d: Date | null) => { if (!d) return "—"; const m = Math.round((Date.now() - d.getTime()) / 60000); return m < 1 ? "şimdi" : m < 60 ? `${m} dk önce` : m < 1440 ? `${Math.round(m / 60)} sa önce` : `${Math.round(m / 1440)} gün önce`; };

export function MessagesPage() {
  const { deps } = useAdmin();
  const [status, setStatus] = useState<ModStatus | "all">("all");
  const [term, setTerm] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const list = useLoad(() => listMessages(deps, status), [deps, status]);
  const rows: MessageRow[] = filterMessages(list.data ?? [], term);
  return (
    <Panel title="Mesajlar" testId="messages" actions={<button className="hud-btn ghost" onClick={list.reload}>↻ Yenile</button>}>
      <div className="u-toolbar"><input value={term} onChange={(e) => setTerm(e.target.value)} aria-label="Mesaj ara" placeholder="Mesajda, kimlikte veya tarihte ara (2026-12-08)…" /></div>
      <div className="hud-chips" role="group" aria-label="Duruma göre">{ST.map(([k, l]) => <button key={k} type="button" className={`hud-chip${status === k ? " on" : ""}`} aria-pressed={status === k} onClick={() => setStatus(k)}>{l}</button>)}</div>
      <p className="hud-muted">{list.loading ? "Yükleniyor…" : `${rows.length} mesaj · en yeni üstte · bir mesaja dokununca tüm ayrıntılar ve işlemler açılır.`}</p>
      {list.error ? <Notice kind="error">{list.error}</Notice> : null}
      <div className="m-list" data-testid="message-list">
        {rows.map((m) => (
          <button key={m.id} type="button" className={`m-card${m.modStatus !== "ok" ? ` ${m.modStatus}` : ""}`} onClick={() => setSel(m.id)} aria-label={`Mesajı aç: ${m.body.slice(0, 40)}`}>
            <span className="m-body">{m.body || "(boş)"}</span>
            <span className="m-meta">
              <span className={`hud-badge ${m.modStatus === "removed" ? "danger" : m.modStatus === "flagged" ? "warn" : "ok"}`}>{MOD_TR[m.modStatus]}</span>
              {m.replied ? <span className="hud-badge ok">yanıtlandı</span> : null}
              <span className="hud-muted">{ago(m.createdAt)} · {fmt(m.createdAt)}</span>
              <span className="m-go" aria-hidden="true">›</span>
            </span>
          </button>
        ))}
        {!list.loading && rows.length === 0 ? <p className="hud-muted">Bu filtrede mesaj yok.</p> : null}
      </div>
      {sel ? <Drawer title="Mesaj ayrıntısı" onClose={() => setSel(null)} testId="message-sheet"><MessageDetailView id={sel} onChanged={list.reload} /></Drawer> : null}
    </Panel>
  );
}

export function ReportsPage() {
  const { deps, guard } = useAdmin();
  const [status, setStatus] = useState<ReportStatus | "all">("open");
  const [sel, setSel] = useState<ReportRow | null>(null);
  const [note, setNote] = useState("");
  const list = useLoad(() => listReports(deps, status), [deps, status]);
  const a = useAction();
  const run = (r: ReportRow, action: ReportAction, msg: string) => async () => {
    if (await a.run(() => guard(() => resolveReport(deps, r, action, note)), msg)) { setSel(null); setNote(""); list.reload(); }
  };
  return (
    <Panel title="Raporlar ve Şikâyetler" testId="reports">
      <div className="hud-row">
        <Field label="Durum"><select aria-label="Rapor durumu" value={status} onChange={(e) => setStatus(e.target.value as ReportStatus | "all")}><option value="open">Açık</option><option value="reviewing">İnceleniyor</option><option value="actioned">İşlem yapıldı</option><option value="dismissed">Reddedildi</option><option value="all">Tümü</option></select></Field>
      </div>
      {list.error ? <Notice kind="error">{list.error}</Notice> : null}<ActionStatus a={a} />
      <ul className="hud-list" data-testid="report-list">
        {(list.data ?? []).map((r) => (
          <li key={r.id}><button className="hud-link" onClick={() => setSel(r)}>{REASON_TR[r.reason] ?? r.reason}</button> <span className="hud-badge">{r.status}</span><div className="hud-muted hud-wrap">{fmt(r.createdAt)} · {r.bodySnapshot.slice(0, 60)}</div></li>
        ))}
        {!list.loading && (list.data ?? []).length === 0 ? <li className="hud-muted">Rapor yok</li> : null}
      </ul>
      {sel ? (
        <div data-testid="report-detail">
          <h3>Rapor ayrıntısı <Trust kind="server" /></h3>
          <dl className="hud-dl">
            <KV k="Neden" v={REASON_TR[sel.reason] ?? sel.reason} /><KV k="Raporlayan notu" v={sel.note || "—"} /><KV k="Durum" v={sel.status} />
            <KV k="Mesaj kimliği" v={<code className="hud-wrap">{sel.messageId}</code>} /><KV k="Gönderen oturumu" v={<code className="hud-wrap">{sel.senderSession}</code>} />
          </dl>
          <h3>Delil: raporlama anındaki mesaj kopyası</h3>
          <blockquote className="hud-quote" data-testid="report-snapshot">{sel.bodySnapshot}</blockquote>
          <Field label="Karar notu (en çok 300)"><input aria-label="Karar notu" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} /></Field>
          <div className="hud-row">
            <button className="hud-btn" disabled={a.busy || sel.status === "reviewing"} onClick={run(sel, "reviewing", "İnceleniyor olarak işaretlendi.")}>İncelemeye al</button>
            <ConfirmButton label="Reddet (ihlal yok)" disabled={a.busy} testId="dismiss" onConfirm={run(sel, "dismiss", "Rapor reddedildi.")} />
            <ConfirmButton label="İçeriği kaldır" danger disabled={a.busy} testId="report-remove" onConfirm={run(sel, "remove", "İçerik kaldırıldı, rapor kapatıldı.")} />
            <ConfirmButton label="Kaldır + gönderen oturumunu engelle" danger disabled={a.busy} testId="report-remove-ban" onConfirm={run(sel, "remove_and_ban", "İçerik kaldırıldı, oturum engellendi.")} />
          </div>
          <Notice>Gönderen anonimdir; "engelle" yalnızca o anonim OTURUMU kapatır (kalıcı kimlik yoktur, yeni oturum açan engeli aşabilir). Hesap işlemleri için Kullanıcılar modülünü kullanın.</Notice>
        </div>
      ) : null}
    </Panel>
  );
}
