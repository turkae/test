import type { MessageKey } from "../shared/i18n";

export interface AdminModule {
  path: string;
  label: MessageKey;
}

// Kapsam: Super Admin'in 12 modülü. Hepsi Aşama 8'de gerçek işlevle doldurulacak.
export const ADMIN_MODULES: readonly AdminModule[] = [
  { path: "dashboard", label: "admin.nav.dashboard" },
  { path: "users", label: "admin.nav.users" },
  { path: "messages", label: "admin.nav.messages" },
  { path: "visitors", label: "admin.nav.visitors" },
  { path: "activity", label: "admin.nav.activity" },
  { path: "message-stats", label: "admin.nav.messageStats" },
  { path: "premium", label: "admin.nav.premium" },
  { path: "games", label: "admin.nav.games" },
  { path: "reports", label: "admin.nav.reports" },
  { path: "security", label: "admin.nav.security" },
  { path: "settings", label: "admin.nav.settings" },
  { path: "audit", label: "admin.nav.audit" },
];
