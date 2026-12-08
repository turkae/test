import { useSearchParams } from "react-router-dom";
import { Icon } from "../Icon";
import { useMemo, useState } from "react";
import { banIp, ipActivity, isOnline, sessionTimeline, subscribeIpBans, subscribeSenderTelemetry, subscribeSessionList, summarizeIps, unbanIp, type IpBanRow, type IpSummary, type SenderRow, type SessionRow } from "../adminService";
import { ActionStatus, ConfirmButton, Field, KV, Notice, Panel, Trust, useAction, useAdmin, useLoad, useStream } from "../ui";

type Tab = "live" | "ips" | "senders" | "bans";
const DEVICE_TR: Record<string, string> = { android: "Android", iphone: "iPhone", windows: "Windows", mac: "Mac", linux: "Linux", other: "Diğer" };
const place = (x: { city: string; country: string }) => [x.city, x.country].filter((s) => s && s !== "bilinmiyor").join(", ") || "bilinmiyor";
const TR_TIME = (d: Date | null) => (d ? d.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) : "—");
const EVENT_TR: Record<string, string> = { page_view: "Sayfa açtı", profile_view: "Profile baktı", message_typed: "Mesaj yazdı", message_sent: "Mesaj gönderdi", register: "Kayıt oldu", login: "Giriş yaptı", logout: "Çıkış yaptı", link_copy: "Bağlantıyı kopyaladı", share: "Paylaştı" };

/** IP & Cihaz İzleme Merkezi: canlı oturumlar, tekil IP özeti + hareket geçmişi, gönderen telemetrisi, IP engelleri. */
export function TelemetryPage() {
  const { deps, guard } = useAdmin();
  const [params] = useSearchParams();
  const ipParam = params.get("ip");
  const [tab, setTab] = useState<Tab>(ipParam ? "ips" : "live");
  const [selected, setSelected] = useState<string | null>(ipParam);
  const [timelineFor, setTimelineFor] = useState<SessionRow | null>(null);
  const sessions = useStream<SessionRow[]>((on, err) => subscribeSessionList(deps, on, err), [deps]);
  const senders = useStream<SenderRow[]>((on, err) => subscribeSenderTelemetry(deps, on, err), [deps]);
  const bans = useStream<IpBanRow[]>((on, err) => subscribeIpBans(deps, on, err), [deps]);
  const a = useAction();
  const ips = useMemo(() => summarizeIps(sessions.data ?? [], senders.data ?? [], bans.data ?? []), [sessions.data, senders.data, bans.data]);
  const online = (sessions.data ?? []).filter((s) => isOnline(s.lastSeen));
  const reloadAll = () => { sessions.reload(); senders.reload(); bans.reload(); };
  const err = sessions.error ?? senders.error ?? bans.error;
  return (
    <Panel title="IP & Cihaz İzleme" testId="telemetry" actions={<><Trust kind="client" /> <button type="button" className="hud-btn ghost" onClick={reloadAll}><Icon name="refresh" size={16} /> Yenile</button></>}>
      <details className="adm-note"><summary>Veri güvenilirliği ve saklama</summary><p>
        IP, ülke/şehir/ISP, cihaz ve ekran bilgisi ziyaretçinin tarayıcısı tarafından bildirilir (üçüncü taraf IP servisi) ve <b>doğrulanamaz</b>: VPN/vekil veya özel istemciyle sahtelenebilir.
        IP engeli de istemci beyanına dayanır; kararlı bir saldırgan atlayabilir. Spark planında otomatik silme yoktur: Sistem Ayarları › "Logları temizle" ile siz silersiniz. Son 300 oturum / 300 mesaj örneklenir.
      </p></details>
      {err ? <Notice kind="error">{err}</Notice> : null}
      <ActionStatus a={a} />
      <div className="adm-subtabs" role="tablist">
        {([["live", `Canlı oturumlar (${online.length} çevrimiçi)`], ["ips", `Tekil IP'ler (${ips.length})`], ["senders", `Mesaj gönderenler (${senders.data?.length ?? 0})`], ["bans", `Engelli IP'ler (${bans.data?.length ?? 0})`]] as Array<[Tab, string]>).map(([k, l]) => (
          <button key={k} role="tab" aria-selected={tab === k} className={`adm-subtab${tab === k ? " on" : ""}`} onClick={() => { setTab(k); setSelected(null); }}>{l}</button>
        ))}
      </div>

      {timelineFor ? <Timeline session={timelineFor} onClose={() => setTimelineFor(null)} /> : null}
      {tab === "live" ? (
        <div className="hud-table-wrap"><table className="hud-table" data-testid="live-table">
          <thead><tr><th>Durum</th><th>İlk giriş (UTC+3)</th><th>Son görülme (UTC+3)</th><th>Kim</th><th>IP</th><th>Konum / ISP</th><th>Cihaz</th><th>Tarayıcı</th><th>Ekran</th><th>Kaynak</th><th>Sayfa</th><th>İşlem</th><th>Detay</th></tr></thead>
          <tbody>{(sessions.data ?? []).map((s) => (
            <tr key={s.id}><td>{isOnline(s.lastSeen) ? <span className="hud-badge ok">● AKTİF</span> : <span className="hud-badge">PASİF</span>}</td><td>{TR_TIME(s.firstSeen)}</td><td>{TR_TIME(s.lastSeen)}</td><td>{s.role === "user" ? `Üye${s.username ? ` @${s.username}` : ""}` : "Ziyaretçi"}</td><td><code className="ipx" title={s.ip}>{s.ip}</code></td><td>{place(s)} · {s.isp}</td>
              <td>{DEVICE_TR[s.deviceType] ?? s.deviceType} · {s.os}</td><td>{s.browser}</td><td>{s.screen}</td><td>{s.referrer || "—"}</td><td>{s.path}</td><td>{s.actions}</td>
              <td><button type="button" className="hud-link" aria-label="Hareket geçmişi" title="Hareket geçmişi" onClick={() => setTimelineFor(s)}><Icon name="eye" size={18} /></button></td></tr>
          ))}</tbody>
        </table>{!sessions.loading && (sessions.data ?? []).length === 0 ? <p className="hud-muted">Henüz oturum kaydı yok.</p> : null}</div>
      ) : null}

      {tab === "ips" ? (
        <div className="hud-split">
          <div className="hud-table-wrap"><table className="hud-table" data-testid="ip-table">
            <thead><tr><th>IP</th><th>Konum / ISP</th><th>Oturum</th><th>İşlem</th><th>Mesaj</th><th>Son (TR)</th><th>Durum</th></tr></thead>
            <tbody>{ips.map((r) => (
              <tr key={r.ip} className={selected === r.ip ? "on" : ""} onClick={() => setSelected(r.ip)} tabIndex={0} onKeyDown={(e) => { if (e.key === "Enter") setSelected(r.ip); }}>
                <td><code className="ipx" title={r.ip}>{r.ip}</code></td><td>{place(r)} · {r.isp}</td><td>{r.sessions}</td><td>{r.actions}</td><td>{r.messages}</td><td>{TR_TIME(r.lastSeen)}</td><td>{r.banned ? <span className="hud-badge warn">ENGELLİ</span> : "—"}</td>
              </tr>
            ))}</tbody>
          </table></div>
          {selected && ips.find((i) => i.ip === selected) ? <IpDetail key={selected} summary={ips.find((i) => i.ip === selected)!} onChanged={reloadAll} /> : <p className="hud-muted">Ayrıntı için bir IP seçin.</p>}
        </div>
      ) : null}

      {tab === "senders" ? (
        <div className="hud-table-wrap"><table className="hud-table" data-testid="sender-table">
          <thead><tr><th>Gönderim (UTC+3)</th><th>Gönderen hesap</th><th>IP</th><th>Konum / ISP</th><th>Cihaz</th><th>Tarayıcı</th><th>Ekran</th><th>Kaynak</th><th>Mesaj</th></tr></thead>
          <tbody>{(senders.data ?? []).map((s) => (
            <tr key={s.messageId}><td>{TR_TIME(s.at)}</td><td>{s.senderName ? `@${s.senderName} (iddia)` : "anonim"}</td><td><code className="ipx" title={s.ip}>{s.ip}</code></td><td>{place(s)} · {s.isp}</td><td>{DEVICE_TR[s.deviceType] ?? s.deviceType} · {s.os}</td><td>{s.browser}</td><td>{s.screen}</td><td>{s.referrer || "—"}</td><td><code>{s.messageId.slice(0, 8)}…</code></td></tr>
          ))}</tbody>
        </table></div>
      ) : null}

      {tab === "bans" ? <BanList rows={bans.data ?? []} onChanged={() => { bans.reload(); }} run={a.run} guard={guard} /> : null}
      <ManualBan onDone={reloadAll} />
    </Panel>
  );
}

function IpDetail({ summary, onChanged }: { summary: IpSummary; onChanged: () => void }) {
  const { deps, guard } = useAdmin();
  const d = useLoad(() => ipActivity(deps, summary.ip), [deps, summary.ip]);
  const a = useAction();
  const [reason, setReason] = useState("");
  const [tl, setTl] = useState<SessionRow | null>(null);
  return (
    <div data-testid="ip-detail">
      {tl ? <Timeline session={tl} onClose={() => setTl(null)} /> : null}
      <h3>{summary.ip}</h3>
      <dl className="hud-dl"><KV k="Konum / ISP" v={`${place(summary)} · ${summary.isp}`} trust="client" /><KV k="Cihazlar" v={summary.devices.join(", ") || "—"} trust="client" /></dl>
      <ActionStatus a={a} />
      {summary.banned ? (
        <ConfirmButton label="IP engelini kaldır" disabled={a.busy} testId="unban-ip" onConfirm={async () => { if (await a.run(() => guard(() => unbanIp(deps, summary.banKey!, summary.ip)), "Engel kaldırıldı.")) onChanged(); }} />
      ) : (
        <div className="hud-row">
          <Field label="Gerekçe"><input aria-label="IP engel gerekçesi" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} /></Field>
          <ConfirmButton label="IP'yi engelle" danger disabled={a.busy} testId="ban-ip" onConfirm={async () => { if (await a.run(() => guard(() => banIp(deps, summary.ip, reason)), "IP engellendi.")) onChanged(); }} />
        </div>
      )}
      {d.error ? <Notice kind="error">{d.error}</Notice> : null}
      <h4>Oturumlar ({d.data?.sessions.length ?? 0})</h4>
      <ul className="hud-list">{(d.data?.sessions ?? []).map((s) => <li key={s.id}>{TR_TIME(s.firstSeen)} → {TR_TIME(s.lastSeen)} · {s.role === "user" ? `Üye${s.username ? ` @${s.username}` : ""}` : "Ziyaretçi"} · {s.browser} · {s.path} · {s.actions} işlem · <button type="button" className="hud-link" onClick={() => setTl(s)}>zaman çizelgesi</button></li>)}</ul>
      <h4>İşlem geçmişi ({d.data?.events.length ?? 0})</h4>
      <ul className="hud-list">{(d.data?.events ?? []).map((e) => <li key={e.id}>{TR_TIME(e.ts)} · <b>{EVENT_TR[e.type] ?? e.type}</b> · {e.path}{e.target ? ` → ${e.target}` : ""}</li>)}</ul>
      <h4>Bu IP'den gönderilen mesajlar ({d.data?.messages.length ?? 0})</h4>
      <ul className="hud-list">{(d.data?.messages ?? []).map((m) => <li key={m.messageId}>{TR_TIME(m.at)} · mesaj <code>{m.messageId.slice(0, 8)}…</code> · {m.browser}</li>)}</ul>
    </div>
  );
}

function BanList({ rows, onChanged, run, guard }: { rows: IpBanRow[]; onChanged: () => void; run: (fn: () => Promise<unknown>, ok?: string) => Promise<boolean>; guard: <T>(fn: () => Promise<T>) => Promise<T> }) {
  const { deps } = useAdmin();
  return (
    <ul className="hud-list" data-testid="ban-list">
      {rows.length === 0 ? <li className="hud-muted">Engelli IP yok.</li> : rows.map((b) => (
        <li key={b.key}><code>{b.ip}</code> · {b.reason || "gerekçe yok"} · {TR_TIME(b.bannedAt)}{" "}
          <ConfirmButton label="Kaldır" onConfirm={async () => { if (await run(() => guard(() => unbanIp(deps, b.key, b.ip)), "Engel kaldırıldı.")) onChanged(); }} /></li>
      ))}
    </ul>
  );
}

function ManualBan({ onDone }: { onDone: () => void }) {
  const { deps, guard } = useAdmin();
  const a = useAction();
  const [ip, setIp] = useState(""); const [reason, setReason] = useState("");
  return (
    <div className="hud-form" data-testid="manual-ban">
      <h3>IP'yi elle engelle</h3>
      <div className="hud-row">
        <Field label="IP adresi"><input aria-label="Engellenecek IP" value={ip} onChange={(e) => setIp(e.target.value)} /></Field>
        <Field label="Gerekçe"><input aria-label="Elle engel gerekçesi" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} /></Field>
        <ConfirmButton label="Engelle" danger disabled={a.busy || ip.trim().length < 3} testId="manual-ban-btn" onConfirm={async () => { if (await a.run(() => guard(() => banIp(deps, ip, reason)), "IP engellendi.")) { setIp(""); setReason(""); onDone(); } }} />
      </div>
      <ActionStatus a={a} />
    </div>
  );
}

/** Bir oturumun kronolojik hareket çizelgesi: hangi sayfaya girdi, kimin profiline baktı, mesaj gönderdi mi. */
export function Timeline({ session, onClose }: { session: SessionRow; onClose: () => void }) {
  const { deps } = useAdmin();
  const d = useLoad(() => sessionTimeline(deps, session.id), [deps, session.id]);
  return (
    <div className="hud-form timeline" data-testid="timeline">
      <div className="hud-row"><h3>Hareket geçmişi · {session.role === "user" ? `Üye${session.username ? ` @${session.username}` : ""}` : "Ziyaretçi"} · <code>{session.ip}</code></h3><button type="button" className="hud-btn ghost" onClick={onClose}>Kapat</button></div>
      <p className="hud-muted">{TR_TIME(session.firstSeen)} → {TR_TIME(session.lastSeen)} · {session.browser} · {session.os} · kaynak: {session.referrer || "—"}</p>
      {d.error ? <Notice kind="error">{d.error}</Notice> : null}
      <ol className="tl-list">
        {(d.data ?? []).map((e) => <li key={e.id}><time>{TR_TIME(e.ts)}</time> <b>{EVENT_TR[e.type] ?? e.type}</b> <span className="hud-muted">{e.path}</span>{e.target ? <span className="hud-badge">{e.target}</span> : null}</li>)}
      </ol>
      {d.data && d.data.length === 0 ? <p className="hud-muted">Bu oturum için olay kaydı yok.</p> : null}
    </div>
  );
}
