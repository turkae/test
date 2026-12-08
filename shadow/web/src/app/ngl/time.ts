/** "5 saat önce" tarzı göreli zaman (NGL gelen kutusu). Bilinmeyen tarih "–" olur; bir haftadan eski tarihler gün/ay/yıl yazılır. */
export function ago(d: Date | null, locale: "tr" | "en", now: number = Date.now()): string {
  if (!d) return "–";
  const s = Math.max(0, Math.floor((now - d.getTime()) / 1000));
  const tr = locale === "tr";
  if (s < 60) return tr ? "az önce" : "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return tr ? `${m} dakika önce` : `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return tr ? `${h} saat önce` : `${h} h ago`;
  const days = Math.floor(h / 24);
  if (days < 7) return tr ? `${days} gün önce` : `${days} d ago`;
  return d.toLocaleDateString(tr ? "tr-TR" : "en-GB");
}
