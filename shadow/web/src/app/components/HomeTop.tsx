import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { logout } from "../../shared/auth/accountService";
import { t } from "../../shared/i18n";
import { useLocale } from "../../shared/i18n/useLocale";
import { useAuth } from "../auth/AuthContext";
import { useInbox } from "../inbox/InboxContext";
import { ngl } from "../ngl/strings";

const PersonIcon = () => <svg width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4.2" fill="currentColor" /><path d="M3.8 21c.6-4.4 3.9-6.6 8.2-6.6s7.6 2.2 8.2 6.6z" fill="currentColor" /></svg>;
const GearIcon = () => <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M19.4 13a7.7 7.7 0 0 0 0-2l2-1.6a.5.5 0 0 0 .1-.6l-1.9-3.3a.5.5 0 0 0-.6-.2l-2.4 1a7.5 7.5 0 0 0-1.7-1l-.4-2.5a.5.5 0 0 0-.5-.4h-3.8a.5.5 0 0 0-.5.4l-.4 2.5a7.5 7.5 0 0 0-1.7 1l-2.4-1a.5.5 0 0 0-.6.2L2.5 8.8a.5.5 0 0 0 .1.6l2 1.6a7.7 7.7 0 0 0 0 2l-2 1.6a.5.5 0 0 0-.1.6l1.9 3.3c.1.2.4.3.6.2l2.4-1c.5.4 1.1.7 1.7 1l.4 2.5c0 .2.3.4.5.4h3.8c.2 0 .5-.2.5-.4l.4-2.5c.6-.3 1.2-.6 1.7-1l2.4 1c.2.1.5 0 .6-.2l1.9-3.3a.5.5 0 0 0-.1-.6zM12 15.5A3.5 3.5 0 1 1 12 8.5a3.5 3.5 0 0 1 0 7z" /></svg>;

/** Süper Admin sitesi: `VITE_ADMIN_URL` ya da proje kimliğinden türetilir (shadow-<id> → shadow-admin-<id>.web.app). Bağlantı YALNIZCA admin_allowlist'teki hesaba gösterilir. */
export function adminUrl(): string {
  const env = (import.meta.env["VITE_ADMIN_URL"] as string | undefined)?.trim();
  if (env) return env;
  const pid = (import.meta.env["VITE_FIREBASE_PROJECT_ID"] as string | undefined) ?? "";
  return `https://${pid.replace(/^shadow-/, "shadow-admin-")}.web.app`;
}

/** NGL tarzı üst çubuk: sol profil, ortada "paylaş | mesajla" başlıkları, sağda ayarlar menüsü. */
export function HomeTop({ tab }: { tab: "share" | "inbox" }) {
  const { deps, account } = useAuth();
  const { unread } = useInbox();
  const { locale, setLocale } = useLocale();
  const nav = useNavigate();
  const loc = useLocation();
  const [open, setOpen] = useState(false);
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
        <nav className="menu-sheet" aria-label="main">
          <Link to="/app/profile">{t("nav.profile")}</Link>
          <Link to="/app/visitors">{t("nav.visitors")}</Link>
          <Link to="/app/games">{t("nav.games")}</Link>
          {account?.premiumSource === "admin" ? <a href={adminUrl()} data-testid="open-admin">🛰️ Komuta Merkezi (Süper Admin)</a> : null}
          <Link to="/app/premium">{t("nav.premium")}</Link>
          <Link to="/app/settings">{t("nav.settings")}</Link>
          <button type="button" className="menu-btn" onClick={() => setLocale(locale === "tr" ? "en" : "tr")}>{locale === "tr" ? "English" : "Türkçe"}</button>
          <button type="button" className="menu-btn" onClick={async () => { if (deps) await logout(deps); setOpen(false); nav("/"); }}>{t("common.logout")}</button>
        </nav>
      ) : null}
    </header>
  );
}
