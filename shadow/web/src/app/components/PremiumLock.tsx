import { Link } from "react-router-dom";
import type { PremiumFeatureId } from "../../shared/premium/premium";
import { t, type MessageKey } from "../../shared/i18n";
import { Alert } from "./ui";

/** Kilitli özellik bilgisi: neden kilitli, nasıl açılır (ödeme YOK; yönetici/geliştirme ortamı) ve tanıtım ekranına bağlantı. */
export function PremiumLock({ feature }: { feature: PremiumFeatureId }) {
  return (
    <div data-testid={`lock-${feature}`} className="stack">
      <h3>{t("visitors.locked.title")}</h3>
      <Alert kind="info">{t(`premium.feature.${feature}.desc` as MessageKey)} {t("visitors.locked.body")}</Alert>
      <Link to="/app/premium">{t("premium.seeAll")}</Link>
    </div>
  );
}
