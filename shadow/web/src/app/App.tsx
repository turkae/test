import { Route, Routes } from "react-router-dom";
import { FirebaseStatus } from "../shared/ui/FirebaseStatus";
import { t } from "../shared/i18n";
import { Landing } from "./pages/Landing";
import { ProfilePending } from "./pages/ProfilePending";
import { NotFound } from "./pages/NotFound";

// Not: "/admin" gibi ayrılmış yollar kullanıcı adı olarak alınamaz (Aşama 3'te kural olarak eklenecek).
export function App() {
  return (
    <main className="app-shell">
      <header>
        <h1 className="app-brand sh-neon">{t("brand.name")}</h1>
        <div className="app-slogan sh-muted">{t("brand.slogan")}</div>
      </header>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/:username" element={<ProfilePending />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <FirebaseStatus />
    </main>
  );
}
