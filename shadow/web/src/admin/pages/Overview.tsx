import { Link } from "react-router-dom";
import { activitySample, dashboardCounts, listAudit, listSecurityEvents, messageStats, reviewSecurityEvent, visitSample, type Bucket } from "../adminService";
import { ActionStatus, ConfirmButton, fmt, KV, Notice, Panel, Trust, useAction, useAdmin, useLoad } from "../ui";
import { useState } from "react";

const Loading = ({ error, loading }: { error: string | null; loading: boolean }) => (error ? <Notice kind="error">{error}</Notice> : loading ? <p className="hud-muted">Yükleniyor…</p> : null);

function Buckets({ title, rows }: { title: string; rows: Bucket[] }) {
  return (
    <div className="hud-buckets"><h3>{title}</h3>
      {rows.length === 0 ? <p className="hud-muted">Veri yok</p> : rows.map((r) => <div key={r.key} className="hud-bar"><span>{r.key}</span><b>{r.n}</b></div>)}
    </div>
  );
}

export function Dashboard() {
  const { deps } = useAdmin();
  const { data, error, loading } = useLoad(() => dashboardCounts(deps), [deps]);
  const cells: Array<[string, number | null | undefined, string?]> = [
    ["Kullanıcı", data?.users], ["Mesaj", data?.messages], ["İşaretli mesaj", data?.flagged], ["Açık şikâyet", data?.openReports, "/reports"],
    ["İncelenmemiş güvenlik olayı", data?.unreviewedEvents, "/security"], ["Aktif Premium", data?.premiumActive, "/premium"],
    ["Bugün gelen mesaj", data?.messagesToday], ["Aktif oturum (son 5 dk)", data?.activeSessions, "/telemetry"], ["Engelli IP", data?.bannedIps, "/telemetry"],
  ];
  return (
    <Panel title="Genel Bakış" testId="dashboard">
      <Loading error={error} loading={loading} />
      <div className="hud-grid">
        {cells.map(([label, n, to]) => (
          <div key={label} className="hud-stat">
            <span className="hud-muted">{label}</span><strong data-testid={`stat-${label}`}>{n ?? "—"}</strong>
            <Trust kind="server" />{to ? <Link to={to}>aç</Link> : null}
          </div>
        ))}
      </div>
      <Notice>Sayımlar Firestore toplulaştırma sorgularıdır (Spark'ta ücretsiz kota içinde). "—" = o sayım okunamadı.</Notice>
    </Panel>
  );
}

export function VisitorsStats() {
  const { deps } = useAdmin();
  const { data, error, loading } = useLoad(() => visitSample(deps), [deps]);
  return (
    <Panel title="Ziyaretçi Analizi" testId="visitors-stats" actions={<Trust kind="client" />}>
      <Notice>Ziyaret kayıtları istemci beyanıdır (client_reported); IP, konum veya parmak izi tutulmaz. Son 500 kayıt örneklenir.</Notice>
      <Loading error={error} loading={loading} />
      {data ? <>
        <KV k="Toplam ziyaret (örnek)" v={data.total} />{data.truncated ? <Notice>Örnek kesildi: gerçek sayı daha yüksek olabilir.</Notice> : null}
        <div className="hud-grid"><Buckets title="Cihaz" rows={data.byDevice} /><Buckets title="Kaynak" rows={data.bySource} /><Buckets title="Gün" rows={data.byDay} /></div>
      </> : null}
    </Panel>
  );
}

export function ActivityLog() {
  const { deps } = useAdmin();
  const { data, error, loading } = useLoad(() => activitySample(deps), [deps]);
  return (
    <Panel title="Aktivite Kayıtları" testId="activity" actions={<Trust kind="client" />}>
      <Notice>Aktivite olayları istemci beyanıdır; yalnızca gerekli uygulama içi olaylar tutulur. Son 300 olay.</Notice>
      <Loading error={error} loading={loading} />
      {data ? <>
        <Buckets title="Olay türüne göre" rows={data.byType} />
        <ul className="hud-list">{data.rows.slice(0, 100).map((r) => <li key={r.id}><b>{r.type}</b> <span className="hud-muted">{r.result} · {fmt(r.ts)} · {r.uid.slice(0, 8)}…</span></li>)}</ul>
      </> : null}
    </Panel>
  );
}

export function MessageStatsPage() {
  const { deps } = useAdmin();
  const { data, error, loading } = useLoad(() => messageStats(deps), [deps]);
  return (
    <Panel title="Anonim Mesaj İstatistikleri" testId="message-stats">
      <Loading error={error} loading={loading} />
      {data ? <>
        <div className="hud-grid">
          <div className="hud-stat"><span className="hud-muted">Örnek (son kayıtlar)</span><strong>{data.sample}</strong><Trust kind="server" /></div>
          <div className="hud-stat"><span className="hud-muted">Yanıtlanan %</span><strong>{data.repliedPct}</strong><Trust kind="server" /></div>
        </div>
        <div className="hud-grid"><Buckets title="Günlük (sunucu zamanı)" rows={data.byDay} /><Buckets title="Moderasyon durumu" rows={data.byMod} /></div>
        <h3>Gönderen ipuçları <Trust kind="client" /></h3>
        <div className="hud-grid"><Buckets title="Cihaz" rows={data.hintDevice} /><Buckets title="Kaynak" rows={data.hintSource} /></div>
      </> : null}
    </Panel>
  );
}

export function AuditPage() {
  const { deps } = useAdmin();
  const [filter, setFilter] = useState("");
  const { data, error, loading, reload } = useLoad(() => listAudit(deps), [deps]);
  const rows = (data ?? []).filter((r) => !filter || r.action === filter);
  const actions = [...new Set((data ?? []).map((r) => r.action))].sort();
  return (
    <Panel title="Admin İşlem Geçmişi" testId="audit" actions={<button className="hud-btn ghost" onClick={reload}>Yenile</button>}>
      <Notice>Denetim kayıtları eklemeli-yalnızdır (değiştirilemez/silinemez). Kritik yazmalar kuralla bu kayda bağlanır; OKUMA kayıtları (mesaj/hesap inceleme) en iyi çabadır.</Notice>
      <label className="hud-field"><span>Eylem filtresi</span>
        <select value={filter} onChange={(e) => setFilter(e.target.value)} aria-label="Eylem filtresi"><option value="">Tümü</option>{actions.map((a) => <option key={a}>{a}</option>)}</select></label>
      <Loading error={error} loading={loading} />
      <ul className="hud-list" data-testid="audit-list">
        {rows.map((r) => <li key={r.id}><b>{r.action}</b> <span className="hud-muted">{fmt(r.at)} · {r.adminUid.slice(0, 8)}…</span><div className="hud-wrap">{r.targetPath}{r.summary ? ` — ${r.summary}` : ""}</div></li>)}
        {!loading && rows.length === 0 ? <li className="hud-muted">Kayıt yok</li> : null}
      </ul>
    </Panel>
  );
}

export function SecurityPage() {
  const { deps, guard } = useAdmin();
  const { data, error, loading, reload } = useLoad(() => listSecurityEvents(deps), [deps]);
  const a = useAction();
  return (
    <Panel title="Güvenlik Olayları" testId="security" actions={<Trust kind="client" />}>
      <Notice>Bu olaylar istemci beyanıdır: delil değil, <b>sinyal</b>dir. İncelemeler audit'lenir.</Notice>
      <Loading error={error} loading={loading} />
      <ActionStatus a={a} />
      <ul className="hud-list">
        {(data ?? []).map((ev) => (
          <li key={ev.id}>
            <b>{ev.type}</b> <span className={`hud-badge ${ev.severity === "high" ? "danger" : ev.severity === "medium" ? "warn" : "ok"}`}>{ev.severity}</span>{" "}
            <span className="hud-muted">{ev.result} · {fmt(ev.ts)} · {ev.actorUid.slice(0, 8)}…</span>
            <div>{ev.reviewed ? <span className="hud-badge ok">incelendi{ev.reviewNote ? `: ${ev.reviewNote}` : ""}</span> : (
              <ConfirmButton label="İncelendi işaretle" confirmLabel="Onayla" onConfirm={async () => { if (await a.run(() => guard(() => reviewSecurityEvent(deps, ev.id, true, "")))) reload(); }} />)}</div>
          </li>
        ))}
        {!loading && (data ?? []).length === 0 ? <li className="hud-muted">Olay yok</li> : null}
      </ul>
    </Panel>
  );
}
