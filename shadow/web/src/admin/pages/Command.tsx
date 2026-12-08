import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { dashboardCounts, feedLinkPath, getPublicSettings, isOnline, subscribeLiveFeed, subscribeSessions, type Counts, type FeedRow, type SessionRow } from "../adminService";
import { Icon } from "../Icon";
import { CountUp } from "../Theme";
import { DEVICE_TR, place } from "../MessageSheet";
import { Notice, Trust, useAdmin, useLoad } from "../ui";

const HM = (d: Date | null) => (d ? d.toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) : "—");

/** Son 24 saatin saatlik mesaj dağılımı (İstanbul saati). Girdi: canlı akıştaki mesajlar (en fazla 100). */
export function hourly(rows: FeedRow[], now = Date.now()): number[] {
  const out = new Array<number>(24).fill(0);
  for (const r of rows) {
    const t = r.createdAt?.getTime(); if (!t) continue;
    const ago = Math.floor((now - t) / 36e5);
    if (ago >= 0 && ago < 24) out[23 - ago]!++;
  }
  return out;
}

type Radar = { key: string; at: number; kind: "msg" | "visit"; title: string; sub: string; to: string };

/** GENEL BAKIŞ: 4 kompakt KPI, 24 saatlik grafik ve canlı radar (siteye girenler + atılan mesajlar tek akışta). */
export function Dashboard() {
  const { deps } = useAdmin();
  const counts = useLoad(() => dashboardCounts(deps), [deps], { every: 15_000 });
  const settings = useLoad(() => getPublicSettings(deps), [deps]);
  const [feed, setFeed] = useState<FeedRow[]>([]);
  const [sess, setSess] = useState<SessionRow[]>([]);
  const [link, setLink] = useState<"connecting" | "ok" | "error">("connecting");
  useEffect(() => {
    let stopA: (() => void) | undefined; let stopB: (() => void) | undefined;
    try {
      stopA = subscribeLiveFeed(deps, (r) => { setFeed(r); setLink("ok"); }, () => setLink("error"), 100);
      stopB = subscribeSessions(deps, setSess, () => undefined, 40);
    } catch { setLink("error"); }
    return () => { stopA?.(); stopB?.(); };
  }, [deps]);
  const c: Counts | null = counts.data;
  const bars = useMemo(() => hourly(feed), [feed]);
  const max = Math.max(1, ...bars);
  const s = settings.data;
  const online = sess.filter((x) => isOnline(x.lastSeen)).length;
  const radar = useMemo<Radar[]>(() => {
    const m: Radar[] = feed.slice(0, 25).map((r) => ({ key: `m${r.id}`, at: r.createdAt?.getTime() ?? 0, kind: "msg", title: `@${r.senderName || "anonim"} → @${r.recipientName || r.recipientUid.slice(0, 8)}`, sub: `${r.body} · ${r.tel ? `${r.tel.ip} · ${place(r.tel)}` : feedLinkPath(r)}`, to: `/live?m=${r.id}` }));
    const v: Radar[] = sess.slice(0, 25).map((x) => ({ key: `s${x.id}`, at: x.firstSeen?.getTime() ?? 0, kind: "visit", title: `${x.role === "user" ? `@${x.username || "üye"}` : "Ziyaretçi"} siteye girdi`, sub: `${x.ip} · ${place(x)} · ${DEVICE_TR[x.deviceType] ?? x.deviceType} · ${x.path || "/"}`, to: `/telemetry?ip=${encodeURIComponent(x.ip)}` }));
    return [...m, ...v].sort((a, b) => b.at - a.at).slice(0, 14);
  }, [feed, sess]);
  const attention = [
    { n: c?.flagged ?? 0, to: "/messages", label: "işaretli mesaj" },
    { n: c?.openReports ?? 0, to: "/reports", label: "açık şikâyet" },
    { n: c?.unreviewedEvents ?? 0, to: "/security", label: "incelenmemiş güvenlik olayı" },
  ].filter((k) => k.n > 0);
  const kpis: Array<{ label: string; n: number | null | undefined; to: string; icon: string; id: string }> = [
    { label: "Toplam kullanıcı", n: c?.users, to: "/users", icon: "users", id: "Kullanıcı" },
    { label: "Bugünkü mesaj", n: c?.messagesToday, to: "/live", icon: "messages", id: "Bugünkü mesaj" },
    { label: "Çevrimiçi oturum", n: c?.activeSessions ?? online, to: "/telemetry", icon: "live", id: "Çevrimiçi oturum" },
    { label: "Engelli IP", n: c?.bannedIps, to: "/telemetry", icon: "ban", id: "Engelli IP" },
  ];
  return (
    <section className="hud-panel cc" data-testid="dashboard">
      <header className="hud-panel-head"><h2>Genel bakış</h2><div className="hud-actions"><Trust kind="server" /> <button type="button" className="hud-btn ghost" onClick={() => { counts.reload(); settings.reload(); }}><Icon name="refresh" size={16} /> Yenile</button></div></header>
      <div className="hud-panel-body">
        {counts.error ? <Notice kind="error">{counts.error}</Notice> : null}
        <div className="cc-kpis four">
          {kpis.map((k) => (
            <Link key={k.id} to={k.to} className="hud-stat cc-kpi">
              <span className="cc-kpi-top"><Icon name={k.icon} size={18} /><span className="hud-muted">{k.label}</span></span>
              <strong data-testid={`stat-${k.id}`}>{k.n == null ? "—" : <CountUp n={k.n} />}</strong>
            </Link>
          ))}
        </div>
        <div className="cc-status" aria-label="Sistem durumu">
          <span className={`cc-chip ${link === "ok" ? "ok" : link === "error" ? "bad" : "dim"}`}><i className="pulse" />{link === "ok" ? "Canlı bağlantı" : link === "error" ? "Bağlantı hatası" : "Bağlanıyor"}</span>
          {s?.maintenance ? <span className="cc-chip bad">Bakım modu AÇIK</span> : null}
          {s && !s.registrationsOpen ? <span className="cc-chip warn">Yeni kayıt KAPALI</span> : null}
          {!s && !settings.loading ? <Link className="cc-chip warn" to="/settings">Ayar belgesi yok: oluştur</Link> : null}
          {attention.map((k) => <Link key={k.label} to={k.to} className="cc-chip warn">{k.n} {k.label}</Link>)}
        </div>
        <div className="cc-box">
          <div className="cc-box-h"><h3>Son 24 saat · mesaj/saat</h3><span className="hud-muted">UTC+3</span></div>
          <div className="cc-chart" role="img" aria-label="Saatlik mesaj sayısı grafiği">
            {bars.map((n, i) => <span key={i} className="cc-bar" title={`${n} mesaj`} style={{ height: `${Math.max(4, (n / max) * 100)}%` }} data-on={n > 0} />)}
          </div>
          <div className="cc-axis"><span>−24 sa</span><span>−12 sa</span><span>şimdi</span></div>
        </div>
        <div className="cc-box" data-testid="radar">
          <div className="cc-box-h"><h3>Canlı akış radarı</h3><Link to="/live">Tüm mesajlar</Link></div>
          {radar.length === 0 ? <p className="hud-muted">{link === "error" ? "Akış okunamadı (yetki/ağ)." : "Henüz hareket yok. Siteye giren ve mesaj atan herkes burada anında belirir."}</p> : (
            <ul className="cc-feed radar" data-testid="mini-feed">
              {radar.map((r) => (
                <li key={r.key}><Link to={r.to} className={r.kind}>
                  <span className="cc-feed-top"><b><Icon name={r.kind === "msg" ? "messages" : "globe"} size={14} /> {r.title}</b><span className="hud-muted">{HM(new Date(r.at))}</span></span>
                  <span className="cc-feed-meta">{r.sub}</span>
                </Link></li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}
