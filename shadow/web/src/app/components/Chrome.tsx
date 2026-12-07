import { useEffect, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { doc, getDoc } from "firebase/firestore";
import { logout } from "../../shared/auth/accountService";
import { t } from "../../shared/i18n";
import { useLocale } from "../../shared/i18n/useLocale";
import { useAuth } from "../auth/AuthContext";
import { useInbox } from "../inbox/InboxContext";
import { Button } from "./ui";

/** Üst çubuk: marka + dil + (giriş yapılmışsa) menü. Sekmeler `TabBar` içindedir. */
export function Header() {
  const { phase, deps } = useAuth();
  const { locale, setLocale } = useLocale();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setOpen(false), [loc.pathname]);
  const ready = phase === "ready";
  return (
    <header className="hdr">
      <h1 className="hdr-h1"><Link to={ready ? "/app/me" : "/"} className="hdr-brand sh-neon">{t("brand.name")}</Link></h1>
      <div className="hdr-actions">
        <button type="button" className="lang" aria-label={t("common.language")} onClick={() => setLocale(locale === "tr" ? "en" : "tr")}>{locale === "tr" ? "EN" : "TR"}</button>
        {phase === "signedOut" ? <><Link className="hdr-link" to="/app/login">{t("nav.login")}</Link></> : null}
        {ready ? <button type="button" className="icon-btn" aria-expanded={open} aria-label={t("nav.more")} onClick={() => setOpen((v) => !v)}>⚙</button> : null}
      </div>
      {ready && open ? (
        <nav className="menu-sheet" aria-label="main">
          <Link to="/app/me">{t("nav.profile")}</Link>
          <Link to="/app/inbox">{t("nav.inbox")}</Link>
          <Link to="/app/visitors">{t("nav.visitors")}</Link>
          <Link to="/app/games">{t("nav.games")}</Link>
          <Link to="/app/premium">{t("nav.premium")}</Link>
          <Link to="/app/settings">{t("nav.settings")}</Link>
          <Button variant="ghost" onClick={async () => { if (deps) await logout(deps); setOpen(false); nav("/"); }}>{t("common.logout")}</Button>
        </nav>
      ) : null}
    </header>
  );
}

/** OYNA | GELEN KUTUSU sekmeleri (okunmamış rozetiyle). Yalnızca ana iki ekranda gösterilir. */
export function TabBar() {
  const { unread } = useInbox();
  return (
    <div className="seg" role="tablist" aria-label="home">
      <NavLink to="/app/me" role="tab" className={({ isActive }) => `seg-tab${isActive ? " on" : ""}`}>{t("nav.play")}</NavLink>
      <NavLink to="/app/inbox" role="tab" className={({ isActive }) => `seg-tab${isActive ? " on" : ""}`}>
        {t("nav.inboxTab")}{unread > 0 ? <span className="seg-badge" data-testid="tab-unread" aria-label={`${unread}`}>{unread > 99 ? "99+" : unread}</span> : null}
      </NavLink>
    </div>
  );
}

/** Yönetici duyurusu / bakım uyarısı: admin_settings/public (oturum açmış herkes okuyabilir). Okunamazsa sessiz. */
export function Announcement() {
  const { deps, phase, user } = useAuth();
  const [info, setInfo] = useState<{ text: string; maintenance: boolean } | null>(null);
  useEffect(() => {
    if (!deps || !user || phase === "loading") return;
    let alive = true;
    getDoc(doc(deps.db, "admin_settings", "public")).then((s) => {
      if (!alive || !s.exists()) return;
      const d = s.data() as { announcement?: string; maintenance?: boolean };
      if ((d.announcement && d.announcement.trim()) || d.maintenance) setInfo({ text: d.announcement?.trim() ?? "", maintenance: !!d.maintenance });
    }).catch(() => {});
    return () => { alive = false; };
  }, [deps, user, phase]);
  if (!info) return null;
  return <div className="banner" role="status" data-testid="announcement">{info.maintenance ? <strong>{t("banner.maintenance")} </strong> : null}{info.text}</div>;
}
