import { Link, Navigate } from "react-router-dom";
import { cardPrompt } from "../../shared/domain/questions";
import { getLocale, t } from "../../shared/i18n";
import { useAuth } from "../auth/AuthContext";
import { QuestionCard } from "../components/QuestionCard";

/** Karşılama: yeni gelen doğrudan kayıt akışına yönlenir (geliştirme aşaması metni yok). Girişli kullanıcı doğrudan OYNA ekranına gider. */
export function Landing() {
  const { phase } = useAuth();
  if (phase === "ready") return <Navigate to="/app/me" replace />;
  return (
    <div className="stack">
      <QuestionCard username="shadow" avatarId="a05" prompt={cardPrompt(undefined, getLocale())} themeId="t_default" />
      <section className="sh-card stack center">
        <h2>{t("welcome.title")}</h2>
        <p className="sh-muted">{t("welcome.lead")}</p>
        <Link className="btn btn-primary btn-block" to="/app/register">{t("welcome.cta")}</Link>
        <p className="sh-muted">{t("welcome.have")} <Link to="/app/login">{t("landing.cta.login")}</Link></p>
        <small className="sh-muted">{t("welcome.fast")}</small>
      </section>
    </div>
  );
}
