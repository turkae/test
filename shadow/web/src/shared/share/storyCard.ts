import { androidBridge, blobToBase64 } from "./nativeShare";

/**
 * Yanıt kartı: sosyal medya hikâyesine uygun DİKEY (1080×1920) PNG. Tamamen istemcide, <canvas> ile çizilir (Storage/Functions yok).
 * Karta GÖNDEREN KİMLİĞİ ASLA yazılmaz (mesaj gövdesi anonimdir; alıcı kartı paylaşmayı kendisi seçer).
 */
export const CARD_W = 1080;
export const CARD_H = 1920;

/** Metni en çok `maxW` genişliğe sığacak satırlara böler; satır sonlarını korur, çok uzun kelimeyi karakterden böler. */
export function wrapLines(measure: (s: string) => number, text: string, maxW: number): string[] {
  const out: string[] = [];
  for (const para of text.replace(/\r\n?/g, "\n").split("\n")) {
    if (para.trim() === "") { out.push(""); continue; }
    let line = "";
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const tryLine = line ? `${line} ${word}` : word;
      if (measure(tryLine) <= maxW) { line = tryLine; continue; }
      if (line) { out.push(line); line = ""; }
      if (measure(word) <= maxW) { line = word; continue; }
      // Tek kelime satıra sığmıyor: kod noktası sınırlarından böl (emoji ortadan kesilmez).
      let chunk = "";
      for (const ch of [...word]) {
        if (measure(chunk + ch) > maxW && chunk) { out.push(chunk); chunk = ch; } else chunk += ch;
      }
      line = chunk;
    }
    out.push(line);
  }
  return out;
}

/** Satırları en fazla `maxLines` ile sınırlar; kesilirse son satırın sonuna "…" ekler. */
export function clampLines(lines: string[], maxLines: number): string[] {
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = kept[maxLines - 1]!.replace(/\s*\S{0,1}$/, "") + "…";
  return kept;
}

export interface CardInput {
  question?: string | null;
  message: string;
  reply: string;
  /** Alt bilgi, örn. kişisel bağlantı (gönderen bilgisi içermez). */
  footer: string;
  labels: { brand: string; anonymous: string; reply: string };
}

const FONT = '"Segoe UI", system-ui, -apple-system, "Noto Sans", "Noto Color Emoji", "Apple Color Emoji", sans-serif';

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}

/** Kutuya sığan en büyük yazı boyutunu seçer (üst sınır `max`, alt sınır `min`). */
function fitText(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxH: number, max: number, min: number, weight = "600") {
  for (let size = max; size >= min; size -= 4) {
    ctx.font = `${weight} ${size}px ${FONT}`;
    const lines = wrapLines((s) => ctx.measureText(s).width, text, maxW);
    if (lines.length * size * 1.28 <= maxH) return { size, lines };
  }
  ctx.font = `${weight} ${min}px ${FONT}`;
  const lines = clampLines(wrapLines((s) => ctx.measureText(s).width, text, maxW), Math.max(1, Math.floor(maxH / (min * 1.28))));
  return { size: min, lines };
}

export function drawStoryCard(ctx: CanvasRenderingContext2D, i: CardInput): void {
  const g = ctx.createLinearGradient(0, 0, CARD_W * 0.4, CARD_H);
  g.addColorStop(0, "#08040f"); g.addColorStop(0.55, "#1a0f2e"); g.addColorStop(1, "#2a1250");
  ctx.fillStyle = g; ctx.fillRect(0, 0, CARD_W, CARD_H);

  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.shadowColor = "#b24bff"; ctx.shadowBlur = 36; ctx.fillStyle = "#d9a8ff";
  ctx.font = `800 96px ${FONT}`; ctx.fillText(i.labels.brand, CARD_W / 2, 250);
  ctx.shadowBlur = 0;

  const PAD = 90, W = CARD_W - PAD * 2, INNER = W - 100;
  ctx.textAlign = "left";

  // --- Anonim mesaj kutusu
  const msgBoxY = 380, msgBoxH = 560;
  roundRect(ctx, PAD, msgBoxY, W, msgBoxH, 44); ctx.fillStyle = "#120a1f"; ctx.fill();
  ctx.lineWidth = 4; ctx.strokeStyle = "#b24bff"; ctx.stroke();
  ctx.fillStyle = "#a595c4"; ctx.font = `700 34px ${FONT}`;
  ctx.fillText(i.labels.anonymous.toUpperCase(), PAD + 50, msgBoxY + 76);
  let top = msgBoxY + 120;
  if (i.question) {
    const q = fitText(ctx, i.question, INNER, 110, 36, 28, "500");
    ctx.fillStyle = "#d9a8ff"; q.lines.forEach((l, n) => ctx.fillText(l, PAD + 50, top + 36 + n * 46)); top += q.lines.length * 46 + 28;
  }
  const m = fitText(ctx, i.message, INNER, msgBoxY + msgBoxH - top - 50, 64, 32);
  ctx.fillStyle = "#f4eeff"; ctx.font = `600 ${m.size}px ${FONT}`;
  m.lines.forEach((l, n) => ctx.fillText(l, PAD + 50, top + m.size + n * m.size * 1.28));

  // --- Yanıt kutusu
  const repY = msgBoxY + msgBoxH + 60, repH = 620;
  const rg = ctx.createLinearGradient(PAD, repY, PAD + W, repY + repH); rg.addColorStop(0, "#b24bff"); rg.addColorStop(1, "#7b2cff");
  roundRect(ctx, PAD, repY, W, repH, 44); ctx.fillStyle = rg; ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.75)"; ctx.font = `700 34px ${FONT}`;
  ctx.fillText(i.labels.reply.toUpperCase(), PAD + 50, repY + 76);
  const r = fitText(ctx, i.reply, INNER, repH - 170, 64, 32);
  ctx.fillStyle = "#ffffff"; ctx.font = `700 ${r.size}px ${FONT}`;
  r.lines.forEach((l, n) => ctx.fillText(l, PAD + 50, repY + 130 + r.size + n * r.size * 1.28));

  // --- Alt bilgi
  ctx.textAlign = "center"; ctx.fillStyle = "#d9a8ff"; ctx.font = `600 40px ${FONT}`;
  const foot = clampLines(wrapLines((s) => ctx.measureText(s).width, i.footer, W), 2);
  foot.forEach((l, n) => ctx.fillText(l, CARD_W / 2, 1740 + n * 52));
}

export async function renderStoryCard(i: CardInput): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W; canvas.height = CARD_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas-unsupported");
  drawStoryCard(ctx, i);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("png-failed"))), "image/png"));
}

/** Web Share API (dosya paylaşımı) destekleniyorsa paylaşır; değilse PNG indirir. */
export async function shareOrDownload(blob: Blob, filename: string, title: string): Promise<"shared" | "downloaded"> {
  // Android uygulaması: PNG yerel köprüyle sistem paylaşım menüsüne (Instagram Hikâye, WhatsApp...) verilir.
  const bridge = androidBridge();
  if (bridge) { try { bridge.shareImage(await blobToBase64(blob), title); return "shared"; } catch { /* web akışına düş */ } }
  const file = new File([blob], filename, { type: "image/png" });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] }) && nav.share) {
    try { await nav.share({ files: [file], title }); return "shared"; } catch (e) {
      if ((e as { name?: string }).name === "AbortError") return "shared";          // kullanıcı vazgeçti
      /* diğer hatalarda indirmeye düş */
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a"); a.href = url; a.download = filename; document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "downloaded";
}

/** NGL tarzı mesaj kartı: üstte gradyan başlık (soru/kart metni), altında açık gövde (mesaj). Arka plan rengi seçilebilir. */
export interface NglCardInput {
  prompt: string; message: string; from: string; to: string;
  /** Hikâye arka planı (iki renk, dikey gradyan). */
  bgA: string; bgB: string;
  footer: string;
}
export function drawNglCard(ctx: CanvasRenderingContext2D, i: NglCardInput): void {
  const bg = ctx.createLinearGradient(0, 0, 0, CARD_H); bg.addColorStop(0, i.bgA); bg.addColorStop(1, i.bgB);
  ctx.fillStyle = bg; ctx.fillRect(0, 0, CARD_W, CARD_H);
  const X = 90, W = CARD_W - 180, R = 70, HEAD = 340, BODY = 520, Y = (CARD_H - (HEAD + BODY)) / 2 - 40;
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.25)"; ctx.shadowBlur = 60; ctx.shadowOffsetY = 24;
  roundRect(ctx, X, Y, W, HEAD + BODY, R); ctx.fillStyle = "#eef4ff"; ctx.fill(); ctx.restore();
  ctx.save(); roundRect(ctx, X, Y, W, HEAD + BODY, R); ctx.clip();
  const g = ctx.createLinearGradient(X, Y, X + W, Y + HEAD); g.addColorStop(0, i.from); g.addColorStop(1, i.to);
  ctx.fillStyle = g; ctx.fillRect(X, Y, W, HEAD); ctx.restore();
  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  const p = fitText(ctx, i.prompt, W - 120, HEAD - 100, 84, 40, "800");
  ctx.fillStyle = "#fff"; ctx.font = `800 ${p.size}px ${FONT}`;
  const ph = p.lines.length * p.size * 1.2; p.lines.forEach((l, n) => ctx.fillText(l, CARD_W / 2, Y + (HEAD - ph) / 2 + p.size + n * p.size * 1.2 - 8));
  const m = fitText(ctx, i.message, W - 120, BODY - 120, 84, 34, "800");
  ctx.fillStyle = "#0f1115"; ctx.font = `800 ${m.size}px ${FONT}`;
  const mh = m.lines.length * m.size * 1.25; m.lines.forEach((l, n) => ctx.fillText(l, CARD_W / 2, Y + HEAD + (BODY - mh) / 2 + m.size + n * m.size * 1.25 - 6));
  ctx.fillStyle = "rgba(15,17,21,.62)"; ctx.font = `700 40px ${FONT}`;
  const foot = clampLines(wrapLines((s) => ctx.measureText(s).width, i.footer, W), 2);
  foot.forEach((l, n) => ctx.fillText(l, CARD_W / 2, CARD_H - 230 + n * 52));
}
export async function renderNglCard(i: NglCardInput): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = CARD_W; canvas.height = CARD_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas-unsupported");
  drawNglCard(ctx, i);
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error("png-failed"))), "image/png"));
}


/** Hikâye çerçevesi: kart, iki renkli (gradyan) 1080×1920 arka planın ortasına yerleştirilir. Instagram Hikâye'ye ARKA PLAN görseli olarak verilir (en güvenilir yol). */
function storyFrame(card: HTMLCanvasElement, from: string, to: string): Promise<Blob> {
  const c = document.createElement("canvas"); c.width = CARD_W; c.height = CARD_H;
  const x = c.getContext("2d"); if (!x) throw new Error("canvas-unsupported");
  const g = x.createLinearGradient(0, 0, 0, CARD_H); g.addColorStop(0, from); g.addColorStop(1, to);
  x.fillStyle = g; x.fillRect(0, 0, CARD_W, CARD_H);
  x.drawImage(card, Math.round((CARD_W - card.width) / 2), Math.round((CARD_H - card.height) / 2));
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error("png-failed"))), "image/png"));
}

/** Hikâye çıkartması: avatarlı gradyan üst bant + "bana anonim mesaj gönder" gövdesi; arka plan saydam. */
export interface StickerInput { username: string; prompt: string; from: string; to: string; avatarHue: number }
export function drawProfileSticker(ctx: CanvasRenderingContext2D, i: StickerInput, w: number, h: number): void {
  ctx.clearRect(0, 0, w, h);
  const R = 70, top = 150, headH = 360;
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.22)"; ctx.shadowBlur = 40; ctx.shadowOffsetY = 14;
  roundRect(ctx, 40, top, w - 80, h - top - 60, R); ctx.fillStyle = "#ffffff"; ctx.fill(); ctx.restore();
  ctx.save(); roundRect(ctx, 40, top, w - 80, h - top - 60, R); ctx.clip();
  const g = ctx.createLinearGradient(40, top, w - 40, top + headH); g.addColorStop(0, i.from); g.addColorStop(1, i.to);
  ctx.fillStyle = g; ctx.fillRect(40, top, w - 80, headH); ctx.restore();
  // avatar
  const cx = w / 2, cy = top, r = 110;
  ctx.beginPath(); ctx.arc(cx, cy, r + 14, 0, Math.PI * 2); ctx.fillStyle = "#fff"; ctx.fill();
  const ag = ctx.createLinearGradient(cx - r, cy - r, cx + r, cy + r); ag.addColorStop(0, `hsl(${i.avatarHue} 85% 60%)`); ag.addColorStop(1, `hsl(${(i.avatarHue + 60) % 360} 70% 28%)`);
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = ag; ctx.fill();
  ctx.fillStyle = "rgba(8,4,15,.55)"; ctx.beginPath(); ctx.ellipse(cx, cy + 6, 52, 64, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(cx - 22, cy - 2, 9, 0, Math.PI * 2); ctx.arc(cx + 22, cy - 2, 9, 0, Math.PI * 2); ctx.fill();
  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#fff"; ctx.font = `900 92px ${FONT}`; ctx.fillText(`@${i.username}`.slice(0, 18), cx, top + 270, w - 160);
  const m = fitText(ctx, i.prompt, w - 200, h - top - headH - 150, 70, 36, "800");
  ctx.fillStyle = "#0f1115"; ctx.font = `800 ${m.size}px ${FONT}`;
  const bodyH = h - top - 60 - headH; const mh = m.lines.length * m.size * 1.2;
  m.lines.forEach((l, n) => ctx.fillText(l, cx, top + headH + (bodyH - mh) / 2 + m.size + n * m.size * 1.2 - 6));
}
export async function renderProfileSticker(i: StickerInput): Promise<Blob> {
  const canvas = document.createElement("canvas");
  canvas.width = 900; canvas.height = 820;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas-unsupported");
  drawProfileSticker(ctx, i, 900, 820);
  return storyFrame(canvas, i.from, i.to);
}

/** Hikâye görseli olarak mesaj kartı (gradyan arka plan üzerinde): üstte gradyan başlık, altta açık gövde. */
export async function renderNglSticker(i: { prompt: string; message: string; from: string; to: string }): Promise<Blob> {
  const W = 900, H = 760, R = 64, HEAD = 270;
  const canvas = document.createElement("canvas"); canvas.width = W; canvas.height = H;
  const ctx = canvas.getContext("2d"); if (!ctx) throw new Error("canvas-unsupported");
  ctx.clearRect(0, 0, W, H);
  ctx.save(); ctx.shadowColor = "rgba(0,0,0,.22)"; ctx.shadowBlur = 36; ctx.shadowOffsetY = 12;
  roundRect(ctx, 40, 30, W - 80, H - 80, R); ctx.fillStyle = "#eef4ff"; ctx.fill(); ctx.restore();
  ctx.save(); roundRect(ctx, 40, 30, W - 80, H - 80, R); ctx.clip();
  const g = ctx.createLinearGradient(40, 30, W - 40, 30 + HEAD); g.addColorStop(0, i.from); g.addColorStop(1, i.to);
  ctx.fillStyle = g; ctx.fillRect(40, 30, W - 80, HEAD); ctx.restore();
  ctx.textAlign = "center"; ctx.textBaseline = "alphabetic";
  const p = fitText(ctx, i.prompt, W - 220, HEAD - 70, 64, 32, "800");
  ctx.fillStyle = "#fff"; ctx.font = `800 ${p.size}px ${FONT}`;
  const ph = p.lines.length * p.size * 1.2; p.lines.forEach((l, n) => ctx.fillText(l, W / 2, 30 + (HEAD - ph) / 2 + p.size + n * p.size * 1.2 - 6));
  const bodyH = H - 80 - HEAD;
  const m = fitText(ctx, i.message, W - 220, bodyH - 80, 72, 30, "800");
  ctx.fillStyle = "#0f1115"; ctx.font = `800 ${m.size}px ${FONT}`;
  const mh = m.lines.length * m.size * 1.25; m.lines.forEach((l, n) => ctx.fillText(l, W / 2, 30 + HEAD + (bodyH - mh) / 2 + m.size + n * m.size * 1.25 - 6));
  return storyFrame(canvas, i.from, i.to);
}
