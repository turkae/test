import { CountUp } from "../Theme";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { dashboardCounts, feedLinkPath, getPublicSettings, subscribeLiveFeed, tally, type Counts, type FeedRow } from "../adminService";
import { ADMIN_MODULES } from "../modules";
import { Notice, Trust, useAdmin, useLoad } from "../ui";

const HM = (d: Date | null) => (d ? d.toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) : "—");
const DEV: Record<string, string> = { android: "Android", iphone: "iPhone", windows: "Windows", mac: "Mac", linux: "Linux", other: "Diğer" };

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

function Chip({ tone, children }: { tone: "ok" | "warn" | "bad" | "dim"; children: string }) { return <span className={`cc-chip ${tone}`}>{children}</span>; }

/** GENEL BAKIŞ = komuta merkezi ana ekranı: dikkat gerektirenler, KPI'lar (tıklanır), canlı akış özeti, saatlik grafik, her modüle kart. */
export function Dashboard() {
  const { deps } = useAdmin();
  const counts = useLoad(() => dashboardCounts(deps), [deps]);
  const settings = useLoad(() => getPublicSettings(deps), [deps]);
  const [feed, setFeed] = useState<FeedRow[]>([]);
  const [link, setLink] = useState<"connecting" | "ok" | "error">("connecting");
  useEffect(() => {
    try { return subscribeLiveFeed(deps, (r) => { setFeed(r); setLink("ok"); }, () => setLink("error"), 100); } catch { setLink("error"); return undefined; }
  }, [deps]);
  const c: Counts | null = counts.data;
  const bars = useMemo(() => hourly(feed), [feed]);
  const max = Math.max(1, ...bars);
  const topIps = useMemo(() => tally(feed.filter((r) => r.tel), (r) => r.tel!.ip).slice(0, 5), [feed]);
  const topDev = useMemo(() => tally(feed.filter((r) => r.tel), (r) => DEV[r.tel!.deviceType] ?? r.tel!.deviceType).slice(0, 5), [feed]);
  const topRcv = useMemo(() => tally(feed, (r) => "@" + (r.recipientName || r.recipientUid.slice(0, 8))).slice(0, 5), [feed]);
  const s = settings.data;

  const kpis: Array<{ label: string; n: number | null | undefined; to: string; icon: string; tone?: string }> = [
    { label: "Kullanıcı", n: c?.users, to: "/users", icon: "👥" },
    { label: "Mesaj", n: c?.messages, to: "/messages", icon: "💬" },
    { label: "Bugün gelen mesaj", n: c?.messagesToday, to: "/live", icon: "⚡" },
    { label: "Aktif oturum (son 5 dk)", n: c?.activeSessions, to: "/telemetry", icon: "🟢" },
    { label: "İşaretli mesaj", n: c?.flagged, to: "/messages", icon: "⚑", tone: "warn" },
    { label: "Açık şikâyet", n: c?.openReports, to: "/reports", icon: "🚩", tone: "warn" },
    { label: "İncelenmemiş güvenlik olayı", n: c?.unreviewedEvents, to: "/security", icon: "🛡️", tone: "warn" },
    { label: "Aktif Premium", n: c?.premiumActive, to: "/premium", icon: "💎" },
    { label: "Engelli IP", n: c?.bannedIps, to: "/telemetry", icon: "⛔" },
  ];
  const attention = kpis.filter((k) => k.tone === "warn" && (k.n ?? 0) > 0);
  const badge: Record<string, number | null | undefined> = { users: c?.users, messages: c?.messages, live: c?.messagesToday, telemetry: c?.activeSessions, reports: c?.openReports, security: c?.unreviewedEvents, premium: c?.premiumActive };

  return (
    <section className="hud-panel cc" data-testid="dashboard">
      <header className="hud-panel-head"><h2>GENEL BAKIŞ — KOMUTA ÜSSÜ</h2><div className="hud-actions"><Trust kind="server" /> <button type="button" className="hud-btn ghost" onClick={() => { counts.reload(); settings.reload(); }}>↻ Yenile</button></div></header>
      <div className="hud-panel-body">
        {counts.error ? <Notice kind="error">{counts.error}</Notice> : null}

        <div className="cc-status" aria-label="Sistem durumu">
          <Chip tone={link === "ok" ? "ok" : link === "error" ? "bad" : "dim"}>{link === "ok" ? "● Canlı bağlantı" : link === "error" ? "● Bağlantı hatası" : "● Bağlanıyor"}</Chip>
          <Chip tone={s ? (s.maintenance ? "bad" : "ok") : "dim"}>{s ? (s.maintenance ? "Bakım modu: AÇIK" : "Bakım modu: kapalı") : settings.error ? "Ayarlar okunamadı" : "Ayar belgesi yok (varsayılanlar)"}</Chip>
          <Chip tone={s ? (s.registrationsOpen ? "ok" : "warn") : "dim"}>{s ? (s.registrationsOpen ? "Yeni kayıt: açık" : "Yeni kayıt: KAPALI") : "Yeni kayıt: açık (varsayılan)"}</Chip>
          <Chip tone={s?.premiumDevMode ? "warn" : "dim"}>{s?.premiumDevMode ? "Premium geliştirici modu: AÇIK" : "Premium geliştirici modu: kapalı"}</Chip>
          <Link className="cc-chip dim" to="/settings">Ayarlar →</Link>
        </div>

        {attention.length > 0 ? (
          <div className="cc-attn" role="status" data-testid="attention">
            <b>Dikkat gerektirenler:</b>
            {attention.map((k) => <Link key={k.label} to={k.to} className="cc-chip warn">{k.icon} {k.n} {k.label.toLowerCase()}</Link>)}
          </div>
        ) : <div className="cc-attn ok" data-testid="attention">✓ Bekleyen şikâyet, işaretli mesaj veya incelenmemiş olay yok.</div>}

        <div className="cc-kpis">
          {kpis.map((k) => (
            <Link key={k.label} to={k.to} className={`hud-stat cc-kpi${k.tone ? " " + k.tone : ""}`}>
              <span className="cc-kpi-top"><span aria-hidden="true">{k.icon}</span><span className="hud-muted">{k.label}</span></span>
              <strong data-testid={`stat-${k.label}`}>{k.n == null ? "—" : <CountUp n={k.n} />}</strong>
            </Link>
          ))}
        </div>

        <div className="cc-cols">
          <div className="cc-box">
            <div className="cc-box-h"><h3>Canlı akış</h3><Link to="/live">Tümünü aç →</Link></div>
            {feed.length === 0 ? <p className="hud-muted">{link === "error" ? "Akış okunamadı (yetki/ağ)." : "Henüz mesaj yok. Yeni mesaj anında burada belirir."}</p> : (
              <ul className="cc-feed" data-testid="mini-feed">
                {feed.slice(0, 7).map((r) => (
                  <li key={r.id}><Link to={`/live?m=${r.id}`}>
                    <span className="cc-feed-top"><b>@{r.senderName || "anonim"} → @{r.recipientName || r.recipientUid.slice(0, 8)}</b><span className="hud-muted">{HM(r.createdAt)}</span></span>
                    <span className="cc-feed-body">{r.body}</span>
                    <span className="cc-feed-meta">{r.tel ? `${r.tel.ip} · ${r.tel.city}` : "telemetri yok"} · <code>{feedLinkPath(r)}</code></span>
                  </Link></li>
                ))}
              </ul>
            )}
          </div>
          <div className="cc-box">
            <div className="cc-box-h"><h3>Son 24 saat (mesaj/saat)</h3><span className="hud-muted">UTC+3</span></div>
            <div className="cc-chart" role="img" aria-label="Saatlik mesaj sayısı grafiği">
              {bars.map((n, i) => <span key={i} className="cc-bar" title={`${n} mesaj`} style={{ height: `${Math.max(4, (n / max) * 100)}%` }} data-on={n > 0} />)}
            </div>
            <div className="cc-axis"><span>−24 sa</span><span>−12 sa</span><span>şimdi</span></div>
            <div className="cc-tops">
              <div><h4>En çok mesaj alan</h4>{topRcv.length ? topRcv.map((b) => <div key={b.key} className="hud-bar"><span>{b.key}</span><b>{b.n}</b></div>) : <p className="hud-muted">—</p>}</div>
              <div><h4>Gönderen IP</h4>{topIps.length ? topIps.map((b) => <div key={b.key} className="hud-bar"><span>{b.key}</span><b>{b.n}</b></div>) : <p className="hud-muted">—</p>}</div>
              <div><h4>Cihaz</h4>{topDev.length ? topDev.map((b) => <div key={b.key} className="hud-bar"><span>{b.key}</span><b>{b.n}</b></div>) : <p className="hud-muted">—</p>}</div>
            </div>
          </div>
        </div>

        <h3 className="cc-h">Tüm modüller <span className="hud-muted">· Ctrl+K ile her yere atla</span></h3>
        <div className="cc-launch" data-testid="launcher">
          {ADMIN_MODULES.filter((m) => m.path !== "dashboard").map((m) => (
            <Link key={m.path} to={`/${m.path}`} className="cc-mod">
              <span className="cc-mod-ic" aria-hidden="true">{m.icon}</span>
              <span className="cc-mod-t">{m.path in badge && badge[m.path] != null ? <i className="cc-mod-n">{badge[m.path]}</i> : null}<b>{moduleLabel(m.path)}</b><small>{m.desc}</small></span>
            </Link>
          ))}
        </div>
        <Notice>Sayımlar Firestore toplulaştırma sorgularıdır (Spark'ta ücretsiz kota içinde). "—" = o sayım okunamadı. Grafik ve listeler son 100 mesajın canlı akışından hesaplanır.</Notice>
      </div>
    </section>
  );
}

import { t } from "../../shared/i18n";
function moduleLabel(path: string): string { const m = ADMIN_MODULES.find((x) => x.path === path); return m ? t(m.label) : path; }
