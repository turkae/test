import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { feedLinkPath, filterFeed, subscribeLiveFeed, type FeedRow } from "../adminService";
import { Icon } from "../Icon";
import { MessageSheet, DEVICE_TR, TR_TIME, place } from "../MessageSheet";
import { Field, Notice, Trust, useAdmin } from "../ui";

export { TR_TIME, place } from "../MessageSheet";
const SHORT = (d: Date | null) => (d ? d.toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) : "—");
type View = "all" | "mine" | "users";
type Range = "all" | "1h" | "24h";
type Kind = "all" | "tel" | "notel" | "removed";

function beep() {
  try {
    const C = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext; if (!C) return;
    const ctx = new C(); const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = "sine"; o.frequency.value = 880; g.gain.value = 0.05; o.connect(g); g.connect(ctx.destination); o.start(); o.stop(ctx.currentTime + 0.18);
    window.setTimeout(() => void ctx.close(), 400);
  } catch { /* ses çalınamazsa sessizce geçilir */ }
}

/**
 * KOMUTA MERKEZİ — GLOBAL MESAJ DENETİMİ: sisteme gönderilen HER anonim mesaj (kimden olursa olsun, hangi linke atılırsa atılsın) gerçek zamanlı düşer.
 * Sol: canlı akış. Sağ: seçili mesajın dosyası (gönderen oturumu, IP, konum, cihaz, tarayıcı, link, kaynak, aynı IP/oturum/alıcı geçmişi) ve işlemler.
 * IP / cihaz bilgisi gönderenin tarayıcısı tarafından bildirilir (İSTEMCİ BEYANI): doğrulanamaz.
 */
export function LiveFeedPage() {
  const { deps, uid } = useAdmin();
  const [params, setParams] = useSearchParams();
  const [open, setOpen] = useState(false);
  const [rows, setRows] = useState<FeedRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [status, setStatus] = useState<{ messages: number; telemetry: number; at: Date } | null>(null);
  const [conn, setConn] = useState(0);
  const [term, setTerm] = useState("");
  const [view, setView] = useState<View>("all");
  const [range, setRange] = useState<Range>("all");
  const [kind, setKind] = useState<Kind>("all");
  const [sound, setSound] = useState(false);
  const [sel, setSel] = useState<string | null>(params.get("m"));
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const [unseen, setUnseen] = useState(0);
  const soundRef = useRef(false); soundRef.current = sound;
  // Tarayıcı bildirimi: sekme arka plandayken yeni mesajda sistem bildirimi (sekme/tarayıcı açık olmalı; kapalıyken push için Blaze gerekir).
  const canNotify = typeof Notification !== "undefined";
  const [notif, setNotif] = useState(() => canNotify && Notification.permission === "granted" && localStorage.getItem("adm.notify") === "1");
  const notifRef = useRef(false); notifRef.current = notif;
  const toggleNotif = async () => {
    if (notif) { localStorage.setItem("adm.notify", "0"); setNotif(false); return; }
    const perm = Notification.permission === "granted" ? "granted" : await Notification.requestPermission();
    if (perm === "granted") { localStorage.setItem("adm.notify", "1"); setNotif(true); }
  };

  useEffect(() => {
    let first = true; let known = new Set<string>(); setRows(null); setErr(null);
    const base = document.title;
    const onVis = () => { if (!document.hidden) { setUnseen(0); document.title = base; } };
    document.addEventListener("visibilitychange", onVis);
    const stop = subscribeLiveFeed(deps, (r) => {
      setErr(null); setRows(r);
      if (first) { first = false; known = new Set(r.map((x) => x.id)); return; }
      const added = r.filter((x) => !known.has(x.id)).map((x) => x.id);
      if (!added.length) return;
      known = new Set(r.map((x) => x.id));
      setFresh((s) => new Set([...s, ...added]));
      window.setTimeout(() => setFresh((s) => { const n = new Set(s); added.forEach((i) => n.delete(i)); return n; }), 8000);
      if (soundRef.current) beep();
      if (notifRef.current && document.hidden) { try { const f = r.find((x) => x.id === added[0]); new Notification(`Komuta Merkezi · ${added.length} yeni mesaj`, { body: f ? `@${f.recipientName || "?"}: ${f.body.slice(0, 90)}` : "Sistemde yeni anonim mesaj", tag: "adm-msg" }); } catch { /* desteklenmiyor */ } }
      if (document.hidden) setUnseen((n) => { const m = n + added.length; document.title = `(${m}) ${base}`; return m; });
    }, (e) => setErr(e.code === "denied" ? "Okuma reddedildi: bu hesap yönetici listesinde (admin_allowlist) değil ya da kurallar eski." : e.code === "network" ? "Ağ bağlantısı kurulamadı." : "Akış bağlantısı kurulamadı (" + e.code + ")."), 200, setStatus);
    return () => { stop(); document.removeEventListener("visibilitychange", onVis); document.title = base; };
  }, [deps, conn]);

  const all = rows ?? [];
  const now = Date.now();
  const stats = useMemo(() => {
    const day = Date.now() - 864e5;
    return {
      total: all.length, last24: all.filter((r) => (r.createdAt?.getTime() ?? 0) >= day).length,
      recipients: new Set(all.map((r) => r.recipientUid)).size, ips: new Set(all.map((r) => r.tel?.ip).filter(Boolean)).size,
      removed: all.filter((r) => r.modStatus === "removed").length, noTel: all.filter((r) => !r.tel).length,
    };
  }, [all]);
  const mine = useMemo(() => all.filter((r) => r.recipientUid === uid), [all, uid]);
  const byUser = useMemo(() => {
    const m = new Map<string, { name: string; n: number; last: Date | null; ips: Set<string>; sessions: Set<string> }>();
    for (const r of all) { const g = m.get(r.recipientUid) ?? { name: r.recipientName, n: 0, last: null, ips: new Set<string>(), sessions: new Set<string>() }; g.n++; g.name = g.name || r.recipientName; g.sessions.add(r.senderSession); if (!g.last || (r.createdAt && r.createdAt > g.last)) g.last = r.createdAt; if (r.tel) g.ips.add(r.tel.ip); m.set(r.recipientUid, g); }
    return [...m.entries()].sort((x, y) => y[1].n - x[1].n);
  }, [all]);
  const shown = useMemo(() => {
    const lim = range === "1h" ? now - 36e5 : range === "24h" ? now - 864e5 : 0;
    const base = (view === "mine" ? mine : all).filter((r) => (r.createdAt?.getTime() ?? now) >= lim && (kind === "all" || (kind === "tel" ? !!r.tel : kind === "notel" ? !r.tel : r.modStatus === "removed")));
    return filterFeed(base, term);
  }, [all, mine, view, range, kind, term, now]);
  const cur = shown.find((r) => r.id === sel) ?? (sel && open ? { id: sel } : null);
  // Panodan/bağlantıdan gelen ?m=<id>: ilgili mesaj dosyası doğrudan açılır.
  useEffect(() => { const id = params.get("m"); if (id) { setSel(id); setOpen(true); } }, [params]);
  const pick = (id: string) => { setSel(id); setOpen(true); };
  const closeDetail = () => { setOpen(false); if (params.get("m")) { params.delete("m"); setParams(params, { replace: true }); } };

  const Chip = ({ on, onClick, children }: { on: boolean; onClick: () => void; children: string }) => <button type="button" className={`hud-chip${on ? " on" : ""}`} aria-pressed={on} onClick={onClick}>{children}</button>;

  return (
    <section className="hud-panel cmd" data-testid="live-feed">
      <header className="hud-panel-head">
        <h2>Canlı akış</h2>
        <div className="hud-actions"><Trust kind="client" /> <span className={`hud-badge ${err ? "danger" : "ok"}`}>{err ? "● BAĞLANTI HATASI" : "● CANLI"}</span></div>
      </header>
      <div className="hud-panel-body">
        <div className="cmd-conn" data-testid="feed-conn">
          <span className="cmd-conn-text">{status ? <>Bağlantı: <b>{status.messages}</b> mesaj · <b>{status.telemetry}</b> telemetri · {SHORT(status.at)}</> : err ? "Bağlanamadı." : "Bağlanıyor…"}</span>
          <span className="cmd-conn-actions">
            <button type="button" className="hud-btn ghost" onClick={() => setConn((n) => n + 1)}><Icon name="refresh" size={16} /> Yeniden bağlan</button>
            {canNotify ? <button type="button" className="hud-btn ghost" aria-pressed={notif} data-testid="notif-toggle" onClick={() => void toggleNotif()}><Icon name="megaphone" size={16} /> {notif ? "Bildirim açık" : "Bildirimi aç"}</button> : null}
            <button type="button" className="hud-btn ghost" aria-pressed={sound} onClick={() => { setSound((s) => !s); if (!sound) beep(); }}><><Icon name={sound ? "bell" : "bellOff"} size={16} /> {sound ? "Ses açık" : "Ses kapalı"}</></button>
          </span>
        </div>
        {err ? <Notice kind="error">{err}</Notice> : null}
        <details className="adm-note"><summary>Bu sayfa nedir?</summary><p>Bu bölüm kendi gelen kutun değildir: kullanıcıların birbirine attığı HER anonim mesaj, hangi bağlantıdan atılırsa atılsın, gönderildiği anda burada görünür. Alıcılar bu bilgileri ASLA göremez. IP / konum / cihaz gönderenin tarayıcısınca bildirilir; VPN ile sahtelenebilir. Gönderen hesap adı yalnızca aynı tarayıcıda hesap açıkken yazılır ve iddiadır.</p></details>
        <div className="hud-grid cmd-stats" data-testid="feed-stats">
          <div className="hud-stat"><span>Listelenen mesaj</span><strong>{stats.total}</strong></div>
          <div className="hud-stat"><span>Son 24 saat</span><strong>{stats.last24}</strong></div>
          <div className="hud-stat"><span>Alıcı kullanıcı</span><strong>{stats.recipients}</strong></div>
          <div className="hud-stat"><span>Farklı IP</span><strong>{stats.ips}</strong></div>
          <div className="hud-stat"><span>Kaldırılan</span><strong>{stats.removed}</strong></div>
        </div>
        {unseen > 0 ? <Notice kind="ok">Sekme arka plandayken {unseen} yeni mesaj düştü.</Notice> : null}
        <div className="hud-row" role="tablist" aria-label="Görünüm">
          <button type="button" role="tab" aria-selected={view === "all"} className={`hud-btn ghost${view === "all" ? " on" : ""}`} onClick={() => setView("all")}>Tüm kullanıcıların mesajları ({all.length})</button>
          <button type="button" role="tab" aria-selected={view === "mine"} className={`hud-btn ghost${view === "mine" ? " on" : ""}`} onClick={() => setView("mine")}>Benim gelen kutum ({mine.length})</button>
          <button type="button" role="tab" aria-selected={view === "users"} className={`hud-btn ghost${view === "users" ? " on" : ""}`} onClick={() => setView("users")}>Kullanıcı kullanıcı ({byUser.length})</button>
        </div>
        {view === "users" ? (
          <table className="hud-table" data-testid="feed-users"><thead><tr><th>Alıcı</th><th>Mesaj</th><th>Son mesaj</th><th>Farklı gönderen oturum</th><th>Gönderen IP</th><th /></tr></thead>
            <tbody>{byUser.map(([id, g]) => <tr key={id}><td>@{g.name || id.slice(0, 8)}</td><td>{g.n}</td><td>{TR_TIME(g.last)}</td><td>{g.sessions.size}</td><td>{g.ips.size}</td><td><button type="button" className="hud-btn" onClick={() => { setTerm(g.name || id); setView("all"); }}>Mesajları gör</button></td></tr>)}</tbody></table>
        ) : (
          <>
            <div className="cmd-filters">
              <Field label="Ara (mesaj, alıcı, IP, şehir, cihaz, tarayıcı, link)"><input aria-label="Akışta ara" value={term} onChange={(e) => setTerm(e.target.value)} /></Field>
              <div className="hud-chips" role="group" aria-label="Zaman">{(["all", "1h", "24h"] as Range[]).map((x) => <Chip key={x} on={range === x} onClick={() => setRange(x)}>{x === "all" ? "Tüm zamanlar" : x === "1h" ? "Son 1 saat" : "Son 24 saat"}</Chip>)}</div>
              <div className="hud-chips" role="group" aria-label="Tür">{(["all", "tel", "notel", "removed"] as Kind[]).map((x) => <Chip key={x} on={kind === x} onClick={() => setKind(x)}>{x === "all" ? "Hepsi" : x === "tel" ? "Telemetrili" : x === "notel" ? "Telemetrisiz" : "Kaldırılan"}</Chip>)}</div>
            </div>
            {rows === null && !err ? <p className="hud-muted">Bağlanıyor…</p> : null}
            <div className="cmd-split one">
              <ul className="hud-list feed cmd-list" data-testid="feed-list">
                {shown.map((r) => (
                  <li key={r.id} className={`feed-item${fresh.has(r.id) ? " fresh" : ""}${r.modStatus === "removed" ? " removed" : ""}${cur?.id === r.id ? " sel" : ""}`} data-testid="feed-item">
                    <button type="button" className="cmd-row" onClick={() => pick(r.id)} aria-pressed={cur?.id === r.id}>
                      <span className="cmd-row-top"><b>@{r.senderName || "anonim"} → @{r.recipientName || r.recipientUid.slice(0, 8)}</b><span className="hud-muted">{SHORT(r.createdAt)}</span></span>
                      <span className="cmd-row-body">{r.body}</span>
                      <span className="cmd-row-meta">{r.tel ? <><Icon name={r.tel.deviceType === "windows" || r.tel.deviceType === "mac" || r.tel.deviceType === "linux" ? "desktop" : "device"} size={14} /> <span className="ipx">{r.tel.ip}</span> · {place(r.tel)} · {DEVICE_TR[r.tel.deviceType] ?? r.tel.deviceType}</> : null}<code>{feedLinkPath(r)}</code>
                        {r.modStatus !== "ok" ? <span className={`hud-badge ${r.modStatus === "removed" ? "danger" : "warn"}`}>{r.modStatus === "removed" ? "KALDIRILDI" : "İŞARETLİ"}</span> : null}
                        {r.replied ? <span className="hud-badge ok">yanıtlandı</span> : null}
                        {fresh.has(r.id) ? <span className="hud-badge ok">YENİ</span> : null}</span>
                    </button>
                  </li>
                ))}
                {rows && shown.length === 0 ? <li className="hud-muted cmd-empty">Eşleşen mesaj yok. Yeni bir anonim mesaj atıldığı anda burada belirir.</li> : null}
              </ul>
              {cur && open ? <MessageSheet id={cur.id} onClose={closeDetail} onChanged={() => setConn((n) => n + 1)} /> : null}
            </div>
          </>
        )}
      </div>
    </section>
  );
}
