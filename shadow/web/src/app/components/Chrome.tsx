import { Link, useNavigate } from "react-router-dom";
import { logout } from "../../shared/auth/accountService";
import { t } from "../../shared/i18n";
import { useLocale } from "../../shared/i18n/useLocale";
import { useAuth } from "../auth/AuthContext";
import { Button } from "./ui";

export function Header() {
  const { phase, deps } = useAuth();
  const { locale, setLocale } = useLocale();
  const nav = useNavigate();
  return (
    <header className="hdr">
      <Link to="/" className="hdr-brand sh-neon">{t("brand.name")}</Link>
      <nav className="hdr-nav" aria-label="main">
        {phase === "ready" || phase === "needsProfile" ? (
          <>
            {phase === "ready" ? <Link to="/app/me">{t("nav.profile")}</Link> : null}
            {phase === "ready" ? <Link to="/app/inbox">{t("nav.inbox")}</Link> : null}
            {phase === "ready" ? <Link to="/app/visitors">{t("nav.visitors")}</Link> : null}
            {phase === "ready" ? <Link to="/app/games">{t("nav.games")}</Link> : null}
            {phase === "ready" ? <Link to="/app/premium">{t("nav.premium")}</Link> : null}
            {phase === "ready" ? <Link to="/app/settings">{t("nav.settings")}</Link> : null}
            <Button variant="ghost" onClick={async () => { if (deps) await logout(deps); nav("/"); }}>{t("common.logout")}</Button>
          </>
        ) : phase === "signedOut" ? (
          <><Link to="/app/login">{t("nav.login")}</Link><Link to="/app/register">{t("nav.register")}</Link></>
        ) : null}
        <button type="button" className="lang" aria-label={t("common.language")} onClick={() => setLocale(locale === "tr" ? "en" : "tr")}>{locale === "tr" ? "EN" : "TR"}</button>
      </nav>
    </header>
  );
}
