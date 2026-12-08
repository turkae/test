import { isFirebaseConfigured } from "../firebase/config";
import { t } from "../i18n";

/** Yalnızca yapılandırma EKSİKSE uyarır; yapılandırma varsa hiçbir şey göstermez (son kullanıcıya teknik not yok). */
export function FirebaseStatus() {
  if (isFirebaseConfigured()) return null;
  return <div className="sh-notice" role="status">{t("firebase.notConfigured")}</div>;
}
