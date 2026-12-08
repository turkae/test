/** Yeni mesaj uyarı sesi: dosya gerektirmez (WebAudio ile iki kısa nota). Ses kapalıysa / izin yoksa sessizce geçer. */
let ctx: AudioContext | null = null;
export function playPing(): void {
  try {
    const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx ??= new AC();
    if (ctx.state === "suspended") void ctx.resume();
    const t0 = ctx.currentTime;
    [[880, 0], [1318.5, 0.16]].forEach(([f, d]) => {
      const o = ctx!.createOscillator(); const g = ctx!.createGain();
      o.type = "sine"; o.frequency.value = f!;
      g.gain.setValueAtTime(0.0001, t0 + d!); g.gain.exponentialRampToValueAtTime(0.35, t0 + d! + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + d! + 0.34);
      o.connect(g); g.connect(ctx!.destination); o.start(t0 + d!); o.stop(t0 + d! + 0.36);
    });
  } catch { /* ses desteklenmiyor */ }
}
