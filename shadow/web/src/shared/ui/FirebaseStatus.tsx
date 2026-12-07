import { isFirebaseConfigured } from "../firebase/config";
import { t } from "../i18n";

export function FirebaseStatus() {
  const ok = isFirebaseConfigured();
  return (
    <div className={ok ? "sh-notice ok" : "sh-notice"} role="status">
      {ok ? t("firebase.configured") : t("firebase.notConfigured")}
    </div>
  );
}
