import { Link, Navigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";
import { ngl } from "../ngl/strings";
import { t } from "../../shared/i18n";

/** Açılış: tam ekran gradyan, büyük marka ve tek düğme. Girişli kullanıcı doğrudan paylaş ekranına gider. */
export function Landing() {
  const { phase } = useAuth();
  if (phase === "ready") return <Navigate to="/app/me" replace />;
  return (
    <div className="ngl-splash">
      <div className="ngl-splash-mid"><h1 className="ngl-logo" aria-label={t("brand.name")}>{t("brand.name")}</h1></div>
      <div className="ngl-splash-bot">
        <Link className="ngl-cta white" to="/app/register" data-testid="start">{ngl("start")}</Link>
        <Link className="ngl-haveacc" to="/app/login">{ngl("haveAccount")}</Link>
        <p className="ngl-terms">{ngl("terms")} <Link to="/app/privacy">{ngl("termsLink")}</Link></p>
      </div>
    </div>
  );
}
