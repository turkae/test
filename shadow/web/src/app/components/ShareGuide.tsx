import { useState, type ReactNode } from "react";
import { getLocale } from "../../shared/i18n";
import type { Platform } from "../ngl/strings";
import { PlatformIcon } from "./PlatformIcon";

const L = (tr: string, en: string) => (getLocale() === "tr" ? tr : en);

/** Küçük, özgün "ekran" çizimleri: rehber adımlarını anlatır (üçüncü taraf görsel kullanılmaz). */
const Shot = ({ children }: { children: ReactNode }) => <div className="sg-shot" aria-hidden="true">{children}</div>;
const Sticker = () => <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 12.5V8a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v8a4 4 0 0 0 4 4h4.5z" /><path d="M20 12.5c-4.5 0-7.5 3-7.5 7.5" /><circle cx="9" cy="10" r=".9" fill="currentColor" /><circle cx="15" cy="10" r=".9" fill="currentColor" /></svg>;
const Link = () => <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3A4 4 0 0 0 11 18.7l1-1" /></svg>;
const Finger = () => <span className="sg-finger" aria-hidden="true">👆</span>;

function IgSteps(): Array<{ title: ReactNode; shot: ReactNode }> {
  return [
    { title: <>{L("Şuna dokun:", "Tap the")} <span className="sg-ic"><Sticker /></span> {L("düğmesi", "button")}</>,
      shot: <Shot><div className="sg-bar"><i>‹</i><span /><b>Aa</b><b className="hot"><Sticker /></b><b>✦</b><b>⋯</b></div><Finger /><div className="sg-av" /></Shot> },
    { title: <>{L("Şuna dokun:", "Tap the")} <span className="sg-tag"><Link /> LINK</span> {L("etiketi", "sticker")}</>,
      shot: <Shot><div className="sg-grid"><span>POLL</span><span>QUIZ</span><span>#HASHTAG</span><span className="hot"><Link /> LINK</span><span>DONATION</span><span>COUNTDOWN</span></div></Shot> },
    { title: L("Bağlantını yapıştır!", "Paste your link!"),
      shot: <Shot><div className="sg-form"><small>{L("İptal", "Cancel")}</small><strong>{L("Bağlantı ekle", "Add Link")}</strong><small>URL</small><u>https://shadow…/u/kullanici</u><em>{L("Bağlantı panoya kopyalandı — yapıştır.", "Link is copied — just paste it.")}</em></div></Shot> },
    { title: L("Bağlantıyı çerçevele", "Frame the link"),
      shot: <Shot><div className="sg-final"><div className="sg-card" /><span className="sg-tag big"><Link /> SHADOW</span><div className="sg-arrows">↑ ↑ ↑</div></div></Shot> },
  ];
}

/**
 * NGL tarzı "Bağlantıyı hikâyene nasıl eklersin?" penceresi.
 * Instagram: 4 adım + son adımda "Instagram'da paylaş!". WhatsApp/Snapchat/X: tek adımlı kısa anlatım.
 */
export function ShareGuide({ platform, onClose, onGo, onPlatform }: { platform: Platform; onClose: () => void; onGo: () => void | Promise<void>; onPlatform?: (p: Platform) => void }) {
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const steps = platform === "instagram" ? IgSteps() : null;
  const last = !steps || step === steps.length - 1;
  const name = platform === "x" ? "X" : platform === "whatsapp" ? "WhatsApp" : platform === "snapchat" ? "Snapchat" : "Instagram";
  const go = async () => { if (busy) return; setBusy(true); try { await onGo(); } finally { setBusy(false); } };
  const single: Record<Exclude<Platform, "instagram">, string> = {
    whatsapp: L("Kartın bağlantısı Durum'a eklenir: “Durumum”a dokun, bağlantıyı yapıştır ve paylaş.", "The link is added to your Status: tap “My Status”, paste the link and share."),
    snapchat: L("Bağlantı kopyalanır ve paylaşım menüsü açılır: Snapchat'i seç, Snap'inin altına bağlantıyı yapıştır.", "The link is copied and the share sheet opens: pick Snapchat and paste the link on your Snap."),
    x: L("Gönderi penceresi bağlantıyla birlikte açılır: yazıyı düzenle ve paylaş.", "A post window opens with your link: edit the text and post."),
  };
  return (
    <div className="ngl-modal sg-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="sg-box" role="dialog" aria-modal="true" aria-label={L("Bağlantıyı hikâyene nasıl eklersin?", "How to add the link to your story?")} data-testid="share-guide">
        <button type="button" className="ngl-x" aria-label={L("Kapat", "Close")} onClick={onClose}>✕</button>
        <h2>{L("Bağlantıyı hikâyene nasıl eklersin?", "How do you add the link to your story?")}</h2>
        {onPlatform ? <PlatformPill value={platform} onChange={(p) => { setStep(0); onPlatform(p); }} className="sg-pf" /> : null}
        {steps ? (
          <>
            <ol className="sg-dots" aria-label={L("Adımlar", "Steps")}>{steps.map((_, i) => <li key={i}><button type="button" className={i === step ? "on" : ""} aria-current={i === step ? "step" : undefined} onClick={() => setStep(i)}>{i + 1}</button></li>)}</ol>
            <p className="sg-title" data-testid="guide-title">{steps[step]!.title}</p>
            {steps[step]!.shot}
          </>
        ) : (
          <>
            <div className="sg-single"><span className={`sg-pi sg-${platform}`}><PlatformIcon id={platform} size={34} /></span></div>
            <p className="sg-title">{single[platform as Exclude<Platform, "instagram">]}</p>
          </>
        )}
        {last
          ? <button type="button" className="sg-go" data-testid="guide-go" disabled={busy} onClick={() => void go()}><PlatformIcon id={platform} size={20} /> {L(`${name}'${platform === "whatsapp" ? "ta" : platform === "instagram" ? "da" : "te"} paylaş!`, `Share on ${name}!`)}</button>
          : <button type="button" className="sg-go" data-testid="guide-next" onClick={() => setStep((s) => s + 1)}>{L("Sonraki Adım", "Next step")}</button>}
      </section>
    </div>
  );
}

/** Platform seçici hap: gerçek platform simgeleri. */
export function PlatformPill({ value, onChange, className = "" }: { value: Platform; onChange: (p: Platform) => void; className?: string }) {
  const ids: Platform[] = ["instagram", "snapchat", "whatsapp", "x"];
  const label: Record<Platform, string> = { instagram: "Instagram", snapchat: "Snapchat", whatsapp: "WhatsApp", x: "X" };
  return (
    <div className={`ngl-pf ${className}`} role="radiogroup" aria-label={L("Platform", "Platform")}>
      {ids.map((id) => <button key={id} type="button" role="radio" aria-checked={value === id} aria-label={label[id]} className={`ngl-pf-b${value === id ? " on" : ""}`} onClick={() => onChange(id)}><PlatformIcon id={id} size={22} /></button>)}
    </div>
  );
}
