import { Link } from "react-router-dom";
import { t } from "../../shared/i18n";
import { useAuth } from "../auth/AuthContext";

export function Landing() {
  const { phase } = useAuth();
  return (
    <section className="sh-card">
      <h2>{t("app.landing.title")}</h2>
      <p className="sh-muted">{t("app.landing.lead")}</p>
      <div className="row">
        {phase === "ready" ? <Link className="btn btn-primary" to="/app/me">{t("landing.cta.profile")}</Link> : (
          <><Link className="btn btn-primary" to="/app/register">{t("landing.cta.register")}</Link><Link className="btn btn-ghost" to="/app/login">{t("landing.cta.login")}</Link></>
        )}
      </div>
      <p className="sh-notice">{t("app.stage.notice")}</p>
    </section>
  );
}
