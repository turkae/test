import { useEffect, useMemo, useState } from "react";
import { banIp, filterFeed, moderateMessage, subscribeLiveFeed, type FeedRow } from "../adminService";
import { ActionStatus, ConfirmButton, Field, Notice, Panel, Trust, useAction, useAdmin } from "../ui";

export const TR_TIME = (d: Date | null) => (d ? d.toLocaleString("tr-TR", { timeZone: "Europe/Istanbul", day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false }) + " (UTC+3)" : "—");
const DEVICE_TR: Record<string, string> = { android: "Android", iphone: "iPhone", windows: "Windows", mac: "Mac", linux: "Linux", other: "Diğer" };
export const place = (x: { city: string; country: string } | null) => (x ? [x.city, x.country].filter((s) => s && s !== "bilinmiyor").join(", ") || "bilinmiyor" : "bilinmiyor");

/**
 * GLOBAL MESAJ DENETİMİ: sisteme gönderilen HER anonim mesaj gerçek zamanlı düşer. Kimden-kime, tam içerik, UTC+3 saat,
 * gönderen IP / konum / cihaz / tarayıcı (İSTEMCİ BEYANI) görünür; tek tıkla kaldırılabilir, IP'si engellenebilir.
 */
export function LiveFeedPage() {
  const { deps, guard } = useAdmin();
  const [rows, setRows] = useState<FeedRow[] | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [term, setTerm] = useState("");
  const [fresh, setFresh] = useState<Set<string>>(new Set());
  const a = useAction();
  useEffect(() => {
    let first = true; let known = new Set<string>();
    return subscribeLiveFeed(deps, (r) => {
      setErr(null); setRows(r);
      if (first) { first = false; known = new Set(r.map((x) => x.id)); return; }
      const added = r.filter((x) => !known.has(x.id)).map((x) => x.id);
      if (added.length) { known = new Set(r.map((x) => x.id)); setFresh((s) => new Set([...s, ...added])); window.setTimeout(() => setFresh((s) => { const n = new Set(s); added.forEach((i) => n.delete(i)); return n; }), 6000); }
    }, (e) => setErr(e.code === "denied" ? "Okuma reddedildi (yönetici yetkisi/indeks)." : "Akış bağlantısı kurulamadı."));
  }, [deps]);
  const shown = useMemo(() => filterFeed(rows ?? [], term), [rows, term]);
  return (
    <Panel title="Kullanıcı Mesajları — Canlı Akış" testId="live-feed" actions={<><Trust kind="client" /> <span className="hud-badge ok">● CANLI</span></>}>
      <Notice kind="info"><b>Bu bölüm sizin gelen kutunuz değildir:</b> sisteme kayıtlı BAŞKA kullanıcılara gönderilen tüm anonim mesajlar, gönderildiği anda burada görünür (alıcı, gönderen, IP, konum, cihaz). Her anonim mesaj anında buraya düşer. IP / konum / cihaz bilgisi gönderenin tarayıcısı tarafından bildirilir ve doğrulanamaz (VPN ile sahtelenebilir). "Gönderen hesap" yalnızca aynı tarayıcıda hesap açıkken yazılır ve iddiadır. Alıcılar bu bilgileri ASLA görmez.</Notice>
      {err ? <Notice kind="error">{err}</Notice> : null}
      <ActionStatus a={a} />
      <Field label="Ara (mesaj, alıcı, IP, şehir, cihaz, tarayıcı)"><input aria-label="Akışta ara" value={term} onChange={(e) => setTerm(e.target.value)} /></Field>
      {rows === null && !err ? <p className="hud-muted">Bağlanıyor…</p> : null}
      <ul className="hud-list feed" data-testid="feed-list">
        {shown.map((r) => (
          <li key={r.id} className={`feed-item${fresh.has(r.id) ? " fresh" : ""}${r.modStatus === "removed" ? " removed" : ""}`} data-testid="feed-item">
            <div className="feed-head">
              <b>→ @{r.recipientName || r.recipientUid.slice(0, 8)}</b>
              <span className="hud-muted">{TR_TIME(r.createdAt)}</span>
              {r.modStatus !== "ok" ? <span className={`hud-badge ${r.modStatus === "removed" ? "danger" : "warn"}`}>{r.modStatus === "removed" ? "KALDIRILDI" : "İŞARETLİ"}</span> : null}
              {r.replied ? <span className="hud-badge ok">yanıtlandı</span> : null}
            </div>
            <blockquote className="hud-quote">{r.body}</blockquote>
            <dl className="feed-meta">
              <div><dt>Gönderen</dt><dd>{r.senderName ? <>@{r.senderName} <span className="hud-muted">(iddia)</span></> : "anonim ziyaretçi"} · <code>{r.senderSession.slice(0, 10)}…</code></dd></div>
              <div><dt>IP</dt><dd>{r.tel ? <code>{r.tel.ip}</code> : <span className="hud-muted">telemetri yok</span>}</dd></div>
              <div><dt>Konum / ISP</dt><dd>{r.tel ? `${place(r.tel)} · ${r.tel.isp}` : "—"}</dd></div>
              <div><dt>Cihaz</dt><dd>{r.tel ? `${DEVICE_TR[r.tel.deviceType] ?? r.tel.deviceType} · ${r.tel.os} · ${r.tel.screen}` : "—"}</dd></div>
              <div><dt>Tarayıcı</dt><dd>{r.tel?.browser ?? "—"}</dd></div>
              <div><dt>Geldiği kaynak</dt><dd>{r.referrer || "—"}</dd></div>
            </dl>
            <div className="hud-row">
              {r.modStatus !== "removed" ? <ConfirmButton label="Mesajı sil" danger disabled={a.busy} testId="feed-remove" onConfirm={async () => { await a.run(() => guard(() => moderateMessage(deps, r.id, "removed", "global akış")), "Mesaj kaldırıldı."); }} /> : null}
              {r.tel && r.tel.ip !== "bilinmiyor" ? <ConfirmButton label="IP'yi engelle" danger disabled={a.busy} testId="feed-ban-ip" onConfirm={async () => { await a.run(() => guard(() => banIp(deps, r.tel!.ip, "global akıştan engellendi")), "IP engellendi."); }} /> : null}
            </div>
          </li>
        ))}
      </ul>
      {rows && shown.length === 0 ? <p className="hud-muted">Eşleşen mesaj yok.</p> : null}
    </Panel>
  );
}
