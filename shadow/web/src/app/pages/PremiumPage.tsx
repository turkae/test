import { Navigate } from "react-router-dom";
import { PREMIUM_FEATURES, featureAvailable } from "../../shared/premium/premium";
import { t, type MessageKey } from "../../shared/i18n";
import { useAuth } from "../auth/AuthContext";
import { Alert } from "../components/ui";

/**
 * "Premium Özellikler" tanıtım/durum ekranı. ÖDEME YOKTUR (gerçek ya da sahte): Premium yalnızca yönetici tarafından
 * (entitlement) veya geliştirme ortamında geliştirme modu ile açılır; kullanıcı kendini yükseltemez.
 */
export function PremiumPage() {
  const { phase, account } = useAuth();
  if (phase === "signedOut") return <Navigate to="/app/login" replace />;
  if (phase === "needsProfile") return <Navigate to="/app/me" replace />;
  if (phase !== "ready" || !account) return <p className="sh-muted">{t("common.loading")}</p>;
  const status = { active: account.premium, source: account.premiumSource, expiresAtMs: null };
  return (
    <div className="stack">
      <section className="sh-card stack" data-testid="premium-page">
        <h2 style={{ margin: 0 }}>{t("premium.title")}</h2>
        <div data-testid="premium-status">
          <span className={account.premium ? "sh-badge" : "sh-muted"}>{account.premium ? t("profile.premiumOn") : t("profile.premiumOff")}</span>
          {account.premiumSource === "dev_mode" ? <Alert kind="info">{t("premium.devMode")}</Alert> : null}
          {account.premiumSource === "entitlement" ? <div className="sh-muted">{t("premium.byAdmin")}</div> : null}
        </div>
        <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
          {PREMIUM_FEATURES.map((f) => (
            <li key={f.id} data-testid={`feature-${f.id}`}>
              <strong>{t(`premium.feature.${f.id}.title` as MessageKey)}</strong>{" "}
              <small className="sh-badge">{featureAvailable(f.id, status) ? t("premium.open") : t("common.premiumLocked")}</small>
              <div className="sh-muted">{t(`premium.feature.${f.id}.desc` as MessageKey)}</div>
            </li>
          ))}
        </ul>
        {!account.premium ? <Alert kind="info">{t("premium.howTo")}</Alert> : null}
        <small className="sh-muted">{t("premium.noPayment")}</small>
      </section>
    </div>
  );
}
