import { Route, Routes } from "react-router-dom";
import { isFirebaseConfigured } from "../shared/firebase/config";
import { t } from "../shared/i18n";
import { ADMIN_MODULES } from "./modules";

/**
 * AŞAMA 1 DURUMU: Kimlik doğrulama ve yetki kontrolü henüz YOK.
 * Bu yüzden panel içeriği hiçbir koşulda gösterilmez; yalnızca kilit ekranı vardır.
 * Menü yapısı, modüllerin kapsamını göstermek için kilit ekranında listelenir ama tıklanamaz.
 * Gerçek erişim kontrolü (Firebase Auth + admin_allowlist + Rules) Aşama 2 ve 8'de eklenecek.
 */
export function AdminApp() {
  return (
    <Routes>
      <Route path="/*" element={<AccessGate />} />
    </Routes>
  );
}

function AccessGate() {
  const configured = isFirebaseConfigured();
  return (
    <div className="adm-gate">
      <div className="sh-card adm-gate-card">
        <h1 className="sh-neon">{t("brand.name")} · {t("admin.title")}</h1>
        <h2>{t("admin.denied.title")}</h2>
        <p className="sh-notice" role="alert">
          {configured ? t("admin.denied.noAuthYet") : t("admin.denied.notConfigured")}
        </p>
        <ul className="adm-planned" aria-label="planned modules">
          {ADMIN_MODULES.map((m) => (
            <li key={m.path} className="sh-muted">{t(m.label)}</li>
          ))}
        </ul>
      </div>
    </div>
  );
}

