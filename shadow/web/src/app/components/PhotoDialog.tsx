import { useRef, useState } from "react";
import { getLocale } from "../../shared/i18n";
import { AvatarPicker } from "./ui";

const L = (tr: string, en: string) => (getLocale() === "tr" ? tr : en);

/** Seçilen görseli kare (cover) kırpıp 256 px JPEG'e küçültür → ~15–30 KB'lık data URL (Firestore belgesine sığar). */
export async function resizePhoto(file: File, size = 256): Promise<string> {
  if (!file.type.startsWith("image/")) throw new Error("not-image");
  const bmp = await createImageBitmap(file).catch(() => null);
  const img: { w: number; h: number; draw: (c: CanvasRenderingContext2D, sx: number, sy: number, s: number) => void } = bmp
    ? { w: bmp.width, h: bmp.height, draw: (c, sx, sy, s) => c.drawImage(bmp, sx, sy, s, s, 0, 0, size, size) }
    : await new Promise((res, rej) => {
        const el = new Image(); const url = URL.createObjectURL(file);
        el.onload = () => { URL.revokeObjectURL(url); res({ w: el.naturalWidth, h: el.naturalHeight, draw: (c, sx, sy, s) => c.drawImage(el, sx, sy, s, s, 0, 0, size, size) }); };
        el.onerror = () => rej(new Error("decode"));
        el.src = url;
      });
  const side = Math.min(img.w, img.h);
  const canvas = document.createElement("canvas"); canvas.width = size; canvas.height = size;
  const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("canvas");
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, size, size);
  img.draw(ctx, (img.w - side) / 2, (img.h - side) / 2, side);
  for (const q of [0.82, 0.7, 0.55]) { const d = canvas.toDataURL("image/jpeg", q); if (d.length <= 55000) return d; }
  throw new Error("too-big");
}

/** NGL'deki "Profil Resmini Düzenle" penceresi: Yükle (galeri/kamera) · İptal et · hazır avatar seç · fotoğrafı kaldır. */
export function PhotoDialog({ avatarId, hasPhoto, onClose, onPhoto, onRemove, onAvatar }: {
  avatarId: string; hasPhoto: boolean; onClose: () => void; onPhoto: (dataUrl: string) => Promise<void>; onRemove: () => Promise<void>; onAvatar: (id: string) => Promise<void>;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [pick, setPick] = useState(false);
  const run = async (fn: () => Promise<void>) => { setBusy(true); setErr(null); try { await fn(); onClose(); } catch { setErr(L("Yüklenemedi. Başka bir fotoğraf dene.", "Could not upload. Try another photo.")); } finally { setBusy(false); } };
  return (
    <div className="ngl-modal pd-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose(); }}>
      <section className="pd-box" role="dialog" aria-modal="true" aria-label={L("Profil Resmini Düzenle", "Edit profile picture")} data-testid="photo-dialog">
        <h2>{L("Profil Resmini Düzenle", "Edit Profile Picture")}</h2>
        <p>{L("Bu, başkalarının görmesini istediğin fotoğraf", "This is the photo you want others to see")}</p>
        {err ? <p className="pd-err" role="alert">{err}</p> : null}
        {pick ? <AvatarPicker compact value={avatarId} onChange={(id) => void run(() => onAvatar(id))} /> : null}
        <input ref={input} type="file" accept="image/*" hidden data-testid="photo-input" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) void run(async () => onPhoto(await resizePhoto(f))); }} />
        <div className="pd-row">
          <button type="button" className="pd-cancel" disabled={busy} onClick={onClose}>{L("İptal et", "Cancel")}</button>
          <button type="button" className="pd-upload" disabled={busy} data-testid="photo-upload" onClick={() => input.current?.click()}>{busy ? "…" : L("Yükle", "Upload")}</button>
        </div>
        <div className="pd-links">
          <button type="button" onClick={() => setPick((v) => !v)}>{L("Hazır avatar seç", "Choose an avatar")}</button>
          {hasPhoto ? <button type="button" disabled={busy} onClick={() => void run(onRemove)}>{L("Fotoğrafı kaldır", "Remove photo")}</button> : null}
        </div>
      </section>
    </div>
  );
}
