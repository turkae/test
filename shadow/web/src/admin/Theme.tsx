import { useEffect, useRef, useState } from "react";

/** Süper Admin görünümü: renk teması + arka plan efekti. Tercihler yalnızca bu tarayıcıda saklanır. */
export interface AdminTheme { id: string; label: string; accent: string; line: string; bg: string; panel: string; rgb: string }
export const ADMIN_THEMES: readonly AdminTheme[] = [
  { id: "sade", label: "Sade (açık)", accent: "#5b3df5", line: "#e3e6ee", bg: "#f4f6fb", panel: "#ffffff", rgb: "91,61,245" },
  { id: "cyber", label: "Siber Mavi", accent: "#5cf2ff", line: "#23406b", bg: "#04080f", panel: "#09121f", rgb: "92,242,255" },
  { id: "violet", label: "Mor Neon", accent: "#c084fc", line: "#3a2a63", bg: "#05020b", panel: "#0d0719", rgb: "192,132,252" },
  { id: "matrix", label: "Matrix", accent: "#4ade80", line: "#1c4a2c", bg: "#020a05", panel: "#07140b", rgb: "74,222,128" },
  { id: "alarm", label: "Kızıl Alarm", accent: "#fb7185", line: "#5a2230", bg: "#0b0306", panel: "#16080d", rgb: "251,113,133" },
  { id: "gold", label: "Altın", accent: "#fbbf24", line: "#5a4418", bg: "#0a0703", panel: "#15100a", rgb: "251,191,36" },
];
export type Fx = "snow" | "matrix" | "stars" | "off";
export const FX_LIST: ReadonlyArray<{ id: Fx; label: string }> = [{ id: "snow", label: "❄ Kar" }, { id: "matrix", label: "▓ Matrix" }, { id: "stars", label: "✦ Yıldız" }, { id: "off", label: "Kapalı" }];

const K = "shadow.admin.";
const read = (k: string) => { try { return localStorage.getItem(K + k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(K + k, v); } catch { /* özel mod */ } };
/** Azaltılmış hareket istenmişse (ya da matchMedia yoksa: test ortamı) animasyon kapalıdır. */
const reduced = () => typeof window === "undefined" || typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function useAdminLook() {
  const [themeId, setThemeId] = useState(() => read("theme") ?? "sade");
  const [fx, setFx] = useState<Fx>(() => { const v = read("fx"); return v === "snow" || v === "matrix" || v === "stars" || v === "off" ? v : "off"; });
  const theme = ADMIN_THEMES.find((x) => x.id === themeId) ?? ADMIN_THEMES[0]!;
  useEffect(() => {
    const r = document.documentElement.style;
    r.setProperty("--hud-cyan", theme.accent); r.setProperty("--hud-line", theme.line); r.setProperty("--hud-bg", theme.bg);
    r.setProperty("--hud-panel", theme.panel); r.setProperty("--hud-rgb", theme.rgb);
    return () => { ["--hud-cyan", "--hud-line", "--hud-bg", "--hud-panel", "--hud-rgb"].forEach((p) => r.removeProperty(p)); };
  }, [theme]);
  return {
    theme, fx,
    setTheme: (id: string) => { setThemeId(id); write("theme", id); },
    setFx: (f: Fx) => { setFx(f); write("fx", f); },
  };
}

/** Arka plan efekti: tek canvas, sekme gizliyken durur, fare olaylarını engellemez. */
export function FxCanvas({ mode, accent }: { mode: Fx; accent: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current; if (!c || mode === "off") return;
    const g = c.getContext("2d"); if (!g) return;   // jsdom vb.: efekt yok
    let w = 0, h = 0, raf = 0, last = 0;
    const size = () => { const d = Math.min(2, window.devicePixelRatio || 1); w = window.innerWidth; h = window.innerHeight; c.width = w * d; c.height = h * d; g.setTransform(d, 0, 0, d, 0, 0); };
    size(); window.addEventListener("resize", size);
    const n = mode === "snow" ? 90 : mode === "stars" ? 70 : 0;
    const dots = Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, r: 0.8 + Math.random() * 2.2, v: 0.25 + Math.random() * 0.9, s: Math.random() * Math.PI * 2 }));
    const cols = Math.ceil(w / 18); const drops = Array.from({ length: cols }, () => Math.random() * -50);
    const glyphs = "01アイウエオカキクケコ{}<>/$#";
    const frame = (t: number) => {
      raf = requestAnimationFrame(frame);
      if (document.hidden || t - last < 33) return; last = t;
      if (mode === "matrix") {
        g.fillStyle = "rgba(0,0,0,.12)"; g.fillRect(0, 0, w, h); g.fillStyle = accent; g.font = "14px monospace";
        drops.forEach((y, i) => { g.globalAlpha = 0.55; g.fillText(glyphs[Math.floor(Math.random() * glyphs.length)]!, i * 18, y * 18); g.globalAlpha = 1; drops[i] = y * 18 > h && Math.random() > 0.975 ? 0 : y + 0.5; });
        return;
      }
      g.clearRect(0, 0, w, h);
      for (const d of dots) {
        if (mode === "snow") { d.y += d.v; d.x += Math.sin(d.s += 0.015) * 0.5; if (d.y > h + 4) { d.y = -4; d.x = Math.random() * w; } g.fillStyle = "rgba(255,255,255,.75)"; }
        else { d.s += 0.03; g.fillStyle = `rgba(255,255,255,${0.25 + 0.5 * Math.abs(Math.sin(d.s))})`; }
        g.beginPath(); g.arc(d.x, d.y, mode === "stars" ? d.r * 0.6 : d.r, 0, Math.PI * 2); g.fill();
      }
    };
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); window.removeEventListener("resize", size); g.clearRect(0, 0, w, h); };
  }, [mode, accent]);
  if (mode === "off") return null;
  return <canvas ref={ref} className="adm-fx" aria-hidden="true" data-testid="adm-fx" />;
}

/** Üst çubuktaki "Görünüm" açılır paneli. */
export function LookMenu({ look }: { look: ReturnType<typeof useAdminLook> }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="adm-look">
      <button type="button" className="hud-btn ghost" aria-expanded={open} aria-label="Görünüm" data-testid="look-btn" onClick={() => setOpen((v) => !v)}>🎨</button>
      {open ? (
        <div className="adm-look-pop" role="dialog" aria-label="Görünüm ayarları">
          <strong>Tema</strong>
          <div className="adm-dots">{ADMIN_THEMES.map((th) => <button key={th.id} type="button" className={`adm-dot${th.id === look.theme.id ? " on" : ""}`} style={{ background: th.accent }} title={th.label} aria-label={th.label} aria-pressed={th.id === look.theme.id} onClick={() => look.setTheme(th.id)} />)}</div>
          <strong>Efekt</strong>
          <div className="adm-fxs">{FX_LIST.map((f) => <button key={f.id} type="button" className={`hud-btn ghost${f.id === look.fx ? " on" : ""}`} aria-pressed={f.id === look.fx} onClick={() => look.setFx(f.id)}>{f.label}</button>)}</div>
        </div>
      ) : null}
    </div>
  );
}

/** Sayı animasyonu (0'dan hedefe). Azaltılmış harekette doğrudan hedef. */
export function CountUp({ n }: { n: number }) {
  const [v, setV] = useState(reduced() ? n : 0);
  useEffect(() => {
    if (reduced() || typeof requestAnimationFrame !== "function") { setV(n); return; }
    let raf = 0; const from = v, t0 = performance.now(), dur = 600;
    const tick = (t: number) => { const k = Math.min(1, (t - t0) / dur); setV(Math.round(from + (n - from) * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(tick); };
    raf = requestAnimationFrame(tick); return () => cancelAnimationFrame(raf);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [n]);
  return <>{v}</>;
}
