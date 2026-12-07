import { t } from "../../shared/i18n";

export function Landing() {
  return (
    <section className="sh-card">
      <h2>{t("app.landing.title")}</h2>
      <p className="sh-muted">{t("app.landing.lead")}</p>
      <p className="sh-notice">{t("app.stage.notice")}</p>
    </section>
  );
}
