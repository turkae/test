import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { EmailAuthProvider, reauthenticateWithCredential } from "firebase/auth";
import { logout } from "../../shared/auth/accountService";
import { t } from "../../shared/i18n";
import { useLocale } from "../../shared/i18n/useLocale";
import { useAuth } from "../auth/AuthContext";
import { useInbox } from "../inbox/InboxContext";
import { ngl } from "../ngl/strings";
import { getRecovery, setRecovery } from "../ngl/local";
import { getLocale } from "../../shared/i18n";
import { androidBridge } from "../../shared/share/nativeShare";

const PersonIcon = () => <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4.2" fill="currentColor" /><path d="M3.8 21c.6-4.4 3.9-6.6 8.2-6.6s7.6 2.2 8.2 6.6z" fill="currentColor" /></svg>;
const GearIcon = () => <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19.4 13a7.7 7.7 0 0 0 0-2l2-1.6a.5.5 0 0 0 .1-.6l-1.9-3.3a.5.5 0 0 0-.6-.2l-2.4 1a7.5 7.5 0 0 0-1.7-1l-.4-2.5a.5.5 0 0 0-.5-.4h-3.8a.5.5 0 0 0-.5.4l-.4 2.5a7.5 7.5 0 0 0-1.7 1l-2.4-1a.5.5 0 0 0-.6.2L2.5 8.8a.5.5 0 0 0 .1.6l2 1.6a7.7 7.7 0 0 0 0 2l-2 1.6a.5.5 0 0 0-.1.6l1.9 3.3c.1.2.4.3.6.2l2.4-1c.5.4 1.1.7 1.7 1l.4 2.5c0 .2.3.4.5.4h3.8c.2 0 .5-.2.5-.4l.4-2.5c.6-.3 1.2-.6 1.7-1l2.4 1c.2.1.5 0 .6-.2l1.9-3.3a.5.5 0 0 0-.1-.6zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z" /></svg>;

/** Süper Admin sitesi: `VITE_ADMIN_URL` ya da proje kimliğinden türetilir (shadow-<id> → shadow-admin-<id>.web.app). Bağlantı YALNIZCA admin_allowlist'teki hesaba gösterilir. */
export function adminUrl(): string {
  const env = (import.meta.env["VITE_ADMIN_URL"] as string | undefined)?.trim();
  if (env) return env;
  const pid = (import.meta.env["VITE_FIREBASE_PROJECT_ID"] as string | undefined) ?? "";
  return `https://${pid.replace(/^shadow-/, "shadow-admin-")}.web.app`;
}

function goAdmin(email: string, code: string) {
  window.location.assign(`${adminUrl()}#sso=${encodeURIComponent(btoa(JSON.stringify({ e: email, p: code })))}`);
}
const L = (tr: string, en: string) => (getLocale() === "tr" ? tr : en);

/** "Bağlantı nasıl paylaşılır?" — kısa 3 adımlık anlatım. */
export function HowToShare({ onClose }: { onClose: () => void }) {
  const steps = [
    [L("Bağlantını kopyala", "Copy your link"), L("Ana ekranda kartının altındaki “bağlantıyı kopyala”ya dokun.", "Tap “copy link” under your card on the home screen.")],
    [L("Sosyal hesabına ekle", "Add it to your socials"), L("Instagram hikâyende bağlantı çıkartması, biyografinde ya da WhatsApp durumunda paylaş.", "Share it as an Instagram story link sticker, in your bio, or on WhatsApp status.")],
    [L("Mesajları bekle", "Wait for messages"), L("Bağlantıya tıklayanlar sana anonim mesaj yazar; “mesajla” sekmesinde görürsün.", "People who open the link send you anonymous messages; read them in the inbox tab.")],
  ];
  return (
    <div className="ngl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="ngl-sheetbox" role="dialog" aria-modal="true" aria-label={L("Bağlantı nasıl paylaşılır?", "How to share your link?")} data-testid="how-sheet">
        <button type="button" className="ngl-x" aria-label={t("common.cancel")} onClick={onClose}>✕</button>
        <h2>{L("Bağlantı nasıl paylaşılır?", "How to share your link?")}</h2>
        <ol className="ngl-steps">{steps.map(([h, d], i) => <li key={i}><b>{i + 1}</b><span><strong>{h}</strong><small>{d}</small></span></li>)}</ol>
        <button type="button" className="ngl-cta grad" onClick={onClose}>{L("Anladım", "Got it")}</button>
      </section>
    </div>
  );
}

/** NGL tarzı üst çubuk: sol profil, ortada "paylaş | mesajla" başlıkları, sağda ayarlar menüsü. */
export function HomeTop({ tab }: { tab: "share" | "inbox" }) {
  const { deps, account } = useAuth();
  const { unread } = useInbox();
  const { locale, setLocale } = useLocale();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
  const [how, setHow] = useState(false);
  const [ask, setAsk] = useState(false);
  const [askPw, setAskPw] = useState("");
  const [askErr, setAskErr] = useState(false);
  /** Şifre önce DOĞRULANIR (yanlış kayıtlı şifre admin sitesinde sessizce başarısız olmasın); doğruysa tek dokunuşla geçilir. */
  const openAdmin = async (code: string) => {
    const u = deps?.auth.currentUser; const email = u?.email;
    if (!u || !email) { window.location.assign(adminUrl()); return; }
    try { await reauthenticateWithCredential(u, EmailAuthProvider.credential(email, code)); setRecovery(code); setAsk(false); setAskErr(false); goAdmin(email, code); }
    catch { setAskErr(true); setAsk(true); }
  };
  const isAdmin = account?.premiumSource === "admin";
  useEffect(() => setOpen(false), [loc.pathname]);
  return (
    <header className="ngl-top">
      <Link to="/app/profile" className="ngl-round" aria-label={t("nav.profile")} data-testid="open-profile"><PersonIcon /></Link>
      <nav className="ngl-tabs" aria-label="home">
        <NavLink to="/app/me" className={`ngl-tab${tab === "share" ? " on" : ""}`}>{ngl("share")}</NavLink>
        <NavLink to="/app/inbox" className={`ngl-tab${tab === "inbox" ? " on" : ""}`}>
          {ngl("message")}{unread > 0 ? <span className="ngl-badge" data-testid="tab-unread" aria-label={`${unread}`}>{unread > 99 ? "99+" : unread}</span> : null}
        </NavLink>
      </nav>
      <button type="button" className="ngl-round" aria-expanded={open} aria-label={t("nav.more")} onClick={() => setOpen((v) => !v)}><GearIcon /></button>
      {open ? (
        <div className="ngl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) setOpen(false); }}>
          <nav className="ngl-sheetbox" role="dialog" aria-modal="true" aria-label={L("Seçenekler", "Options")} data-testid="options-sheet">
            <button type="button" className="ngl-x" aria-label={t("common.cancel")} onClick={() => setOpen(false)}>✕</button>
            <h2>{L("Seçenekler", "Options")}</h2>
            {isAdmin ? (
              <a className="ngl-cmd" href={adminUrl()} data-testid="open-admin" onClick={(e) => {
                // Şifresiz tek dokunuşla giriş: e-posta + kurtarma kodu URL PARÇASINDA (#) taşınır (sunucuya gitmez); admin sitesi okuyunca adresten siler.
                e.preventDefault();
                const code = getRecovery();
                if (!code) { setAskErr(false); setAsk(true); return; }     // bu cihazda kayıtlı şifre yok → bir kez sorulur, sonra hep tek dokunuş
                void openAdmin(code);
              }}>
                <span className="ngl-cmd-ic" aria-hidden="true">🛰️</span>
                <span><strong>{L("Komuta Merkezi", "Command Center")}</strong><small>{L("Süper Admin · canlı mesaj akışı ve yönetim", "Super Admin · live feed & management")}</small></span>
                <span className="ngl-cmd-go" aria-hidden="true">›</span>
              </a>
            ) : null}
            <div className="ngl-opt-group">
              <button type="button" className="ngl-opt-row" data-testid="how-share" onClick={() => { setOpen(false); setHow(true); }}><span>{L("Bağlantı nasıl paylaşılır?", "How to share your link?")}</span><i>›</i></button>
              <Link className="ngl-opt-row" to="/app/profile"><span>{t("nav.profile")}</span><i>›</i></Link>
              <Link className="ngl-opt-row" to="/app/visitors"><span>{t("nav.visitors")}</span><i>›</i></Link>
              <Link className="ngl-opt-row" to="/app/games"><span>{t("nav.games")}</span><i>›</i></Link>
              <Link className="ngl-opt-row" to="/app/premium"><span>{t("nav.premium")}</span><i>›</i></Link>
              <Link className="ngl-opt-row" to="/app/settings" data-testid="open-settings"><span>{t("nav.settings")}</span><i>›</i></Link>
            </div>
            <div className="ngl-opt-group">
              <button type="button" className="ngl-opt-row" onClick={() => setLocale(locale === "tr" ? "en" : "tr")}><span>{locale === "tr" ? "English" : "Türkçe"}</span><i>›</i></button>
              <button type="button" className="ngl-opt-row out" onClick={async () => { androidBridge()?.disableNotifications?.(); if (deps) await logout(deps); setOpen(false); nav("/"); }}><span>{t("common.logout")}</span></button>
            </div>
          </nav>
        </div>
      ) : null}
      {how ? <HowToShare onClose={() => setHow(false)} /> : null}
      {ask ? (
        <div className="ngl-modal" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) setAsk(false); }}>
          <form className="ngl-sheetbox" role="dialog" aria-modal="true" aria-label={L("Komuta Merkezi", "Command Center")} data-testid="sso-ask"
            onSubmit={(e) => { e.preventDefault(); const pw = askPw.trim(); if (pw) { setAskPw(""); void openAdmin(pw); } }}>
            <button type="button" className="ngl-x" aria-label={t("common.cancel")} onClick={() => setAsk(false)}>✕</button>
            <h2>{L("Komuta Merkezi", "Command Center")}</h2>
            <p className="sh-muted">{L("Bu cihazda şifren kayıtlı değil. Bir kez gir; bu cihazda saklanır ve bir daha sorulmaz.", "Your password isn't stored on this device. Enter it once; it stays on this device.")}</p>
            {askErr ? <p role="alert" className="ngl-err">{L("Şifre eşleşmedi, tekrar dene.", "Password didn't match, try again.")}</p> : null}
            <input className="ngl-in" type="password" autoComplete="current-password" autoFocus placeholder={L("Şifre / kurtarma kodu", "Password / recovery code")} value={askPw} onChange={(e) => setAskPw(e.target.value)} />
            <button type="submit" className="ngl-cta grad" disabled={!askPw.trim()}>{L("Aç", "Open")}</button>
          </form>
        </div>
      ) : null}
    </header>
  );
}
