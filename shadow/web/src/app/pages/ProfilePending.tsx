import { useParams } from "react-router-dom";
import { t } from "../../shared/i18n";

export function ProfilePending() {
  const { username } = useParams();
  return (
    <section className="sh-card">
      <h2>@{username}</h2>
      <p className="sh-notice">{t("app.profile.pending")}</p>
    </section>
  );
}
