import { useEffect, useState } from "react";

const reduced = () => typeof window === "undefined" || typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;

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
