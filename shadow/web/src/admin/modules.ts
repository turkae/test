import type { ComponentType } from "react";
import type { MessageKey } from "../shared/i18n";
import { ActivityLog, AuditPage, Dashboard, MessageStatsPage, SecurityPage, VisitorsStats } from "./pages/Overview";
import { MessagesPage, ReportsPage } from "./pages/Content";
import { PremiumPage, UsersPage } from "./pages/People";
import { GamesAdmin, SettingsPage } from "./pages/System";
import { TelemetryPage } from "./pages/Telemetry";
import { LiveFeedPage } from "./pages/Live";

export interface AdminModule {
  path: string;
  label: MessageKey;
  component: ComponentType;
}

// Super Admin'in 14 modülü (Aşama 8: hepsi gerçek işlevle bağlıdır).
export const ADMIN_MODULES: readonly AdminModule[] = [
  { path: "dashboard", label: "admin.nav.dashboard", component: Dashboard },
  { path: "users", label: "admin.nav.users", component: UsersPage },
  { path: "messages", label: "admin.nav.messages", component: MessagesPage },
  { path: "live", label: "admin.nav.liveFeed", component: LiveFeedPage },
  { path: "telemetry", label: "admin.nav.telemetry", component: TelemetryPage },
  { path: "visitors", label: "admin.nav.visitors", component: VisitorsStats },
  { path: "activity", label: "admin.nav.activity", component: ActivityLog },
  { path: "message-stats", label: "admin.nav.messageStats", component: MessageStatsPage },
  { path: "premium", label: "admin.nav.premium", component: PremiumPage },
  { path: "games", label: "admin.nav.games", component: GamesAdmin },
  { path: "reports", label: "admin.nav.reports", component: ReportsPage },
  { path: "security", label: "admin.nav.security", component: SecurityPage },
  { path: "settings", label: "admin.nav.settings", component: SettingsPage },
  { path: "audit", label: "admin.nav.audit", component: AuditPage },
];
