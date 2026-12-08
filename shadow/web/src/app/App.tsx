import { Route, Routes, useLocation } from "react-router-dom";
import { FirebaseStatus } from "../shared/ui/FirebaseStatus";
import { t } from "../shared/i18n";
import { AuthProvider, useAuth } from "./auth/AuthContext";
import { tintOf, useTint } from "./ngl/tint";
import { themeById } from "../shared/domain/validators";
import { Announcement, Header } from "./components/Chrome";
import { InboxProvider } from "./inbox/InboxContext";
import { TelemetryTracker } from "./TelemetryTracker";
import { AccessGate } from "./AccessGate";
import { Landing } from "./pages/Landing";
import { ForgotPage, LoginPage, RegisterPage } from "./pages/AuthPages";
import { ProfilePage } from "./pages/ProfilePage";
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
/** Ekran kipi: açılış (gradyan), koyu sihirbaz, açık ana ekranlar ya da varsayılan çerçeve. */
export function screenMode(path: string): "splash" | "dark" | "light" | "plain" {
  if (path === "/") return "splash";
  if (/^\/app\/(register|login|forgot)\/?$/.test(path)) return "dark";
  if (/^\/app\/(me|inbox|profile|settings)\/?$/.test(path) || /^\/u\/[^/]+\/?$/.test(path) || /^\/[^/]+\/?$/.test(path)) return "light";
  return "plain";
}

export function App() {
  return (
    <AuthProvider>
      <InboxProvider>
      <AccessGate>
      <TelemetryTracker />
      <Shell />
      </AccessGate>
      </InboxProvider>
    </AuthProvider>
  );
}

function Shell() {
  const path = useLocation().pathname;
  const mode = screenMode(path);
  const { account } = useAuth();
  // Ana ekran ve herkese açık sayfa kendi tonunu verir; diğer ekranlar hesabın temasıyla boyanır.
  const own = account?.profile && /^\/app\/(inbox|profile|settings|visitors|games|premium)\/?$/.test(path) ? themeById(account.profile.themeId) : null;
  const [tf, tt] = own ? tintOf(own) : [undefined, undefined];
  useTint(tf, tt);
  return (
      <div className="stage">
      <main className={`app-shell phone mode-${mode}`}>
        {mode === "plain" ? <Header /> : null}
        {mode === "plain" || mode === "light" ? <Announcement /> : null}
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/app/login" element={<LoginPage />} />
          <Route path="/app/register" element={<RegisterPage />} />
          <Route path="/app/forgot" element={<ForgotPage />} />
          <Route path="/app/me" element={<MePage />} />
          <Route path="/app/profile" element={<ProfilePage />} />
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
        {mode === "plain" ? <><FirebaseStatus /><footer className="app-foot sh-muted">{t("brand.slogan")}</footer></> : null}
      </main>
      </div>
  );
}
