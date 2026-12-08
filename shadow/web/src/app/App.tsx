import { Route, Routes } from "react-router-dom";
import { FirebaseStatus } from "../shared/ui/FirebaseStatus";
import { t } from "../shared/i18n";
import { AuthProvider } from "./auth/AuthContext";
import { Announcement, Header } from "./components/Chrome";
import { InboxProvider } from "./inbox/InboxContext";
import { TelemetryTracker } from "./TelemetryTracker";
import { AccessGate } from "./AccessGate";
import { Landing } from "./pages/Landing";
import { ForgotPage, LoginPage, RegisterPage } from "./pages/AuthPages";
import { MePage } from "./pages/MePage";
import { InboxPage } from "./pages/InboxPage";
import { GamesPage } from "./pages/GamesPage";
import { GuestGamePage } from "./pages/GuestGamePage";
import { PremiumPage } from "./pages/PremiumPage";
import { VisitorsPage } from "./pages/VisitorsPage";
import { SettingsPage } from "./pages/SettingsPage";
import { PublicProfilePage } from "./pages/PublicProfilePage";
import { PrivacyPage } from "./pages/PrivacyPage";
import { NotFound } from "./pages/NotFound";

// Uygulama sayfaları `/app/*` altındadır; "app" kullanıcı adı olarak rezerve edildiği için
// herkese açık profil yolları (`/:username`) ile çakışmaz.
export function App() {
  return (
    <AuthProvider>
      <InboxProvider>
      <AccessGate>
      <TelemetryTracker />
      <div className="stage">
      <main className="app-shell phone">
        <Header />
        <Announcement />
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/app/login" element={<LoginPage />} />
          <Route path="/app/register" element={<RegisterPage />} />
          <Route path="/app/forgot" element={<ForgotPage />} />
          <Route path="/app/me" element={<MePage />} />
          <Route path="/app/inbox" element={<InboxPage />} />
          <Route path="/app/games" element={<GamesPage />} />
          <Route path="/g/:sessionId" element={<GuestGamePage />} />
          <Route path="/app/premium" element={<PremiumPage />} />
          <Route path="/app/visitors" element={<VisitorsPage />} />
          <Route path="/app/settings" element={<SettingsPage />} />
          <Route path="/app/privacy" element={<PrivacyPage />} />
          <Route path="/app/*" element={<NotFound />} />
          <Route path="/u/:username" element={<PublicProfilePage />} />
          <Route path="/:username" element={<PublicProfilePage />} />
          <Route path="*" element={<NotFound />} />
        </Routes>
        <FirebaseStatus />
        <footer className="app-foot sh-muted">{t("brand.slogan")}</footer>
      </main>
      </div>
      </AccessGate>
      </InboxProvider>
    </AuthProvider>
  );
}
