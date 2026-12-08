import type { ComponentType } from "react";
import type { MessageKey } from "../shared/i18n";
import { ActivityLog, AuditPage, Dashboard, MessageStatsPage, SecurityPage, VisitorsStats } from "./pages/Overview";
import { MessagesPage, ReportsPage } from "./pages/Content";
import { PremiumPage, UsersPage } from "./pages/People";
import { GamesAdmin, SettingsPage } from "./pages/System";
import { TelemetryPage } from "./pages/Telemetry";
import { LiveFeedPage } from "./pages/Live";

export type ModuleGroup = "KOMUTA" | "İZLEME" | "KULLANICI & İÇERİK" | "YÖNETİM";
export interface AdminModule {
  path: string;
  label: MessageKey;
  component: ComponentType;
  icon: string;
  group: ModuleGroup;
  /** Genel Bakış'taki modül kartında ve komut paletinde gösterilen tek cümlelik açıklama. */
  desc: string;
}

// Super Admin'in 14 modülü (Aşama 8: hepsi gerçek işlevle bağlıdır).
export const ADMIN_MODULES: readonly AdminModule[] = [
  { path: "live", label: "admin.nav.liveFeed", component: LiveFeedPage, icon: "live", group: "KOMUTA", desc: "Kullanıcıların birbirine attığı her anonim mesaj anında düşer: kim, kime, hangi link, IP, cihaz." },
  { path: "dashboard", label: "admin.nav.dashboard", component: Dashboard, icon: "dashboard", group: "KOMUTA", desc: "Tüm sistemin tek bakışta özeti ve her modüle hızlı erişim." },
  { path: "users", label: "admin.nav.users", component: UsersPage, icon: "users", group: "KULLANICI & İÇERİK", desc: "Kullanıcı ara, hesabı askıya al/yasakla, kullanıcının tüm geçmişini gör." },
  { path: "messages", label: "admin.nav.messages", component: MessagesPage, icon: "messages", group: "KULLANICI & İÇERİK", desc: "Tüm mesajlar: ara, filtrele, işaretle veya kaldır." },
  { path: "telemetry", label: "admin.nav.telemetry", component: TelemetryPage, icon: "telemetry", group: "İZLEME", desc: "Canlı oturumlar, tekil IP'ler, mesaj gönderenler, IP engelleme." },
  { path: "visitors", label: "admin.nav.visitors", component: VisitorsStats, icon: "visitors", group: "İZLEME", desc: "Ziyaretçi sayıları: cihaz, kaynak ve gün dağılımı." },
  { path: "activity", label: "admin.nav.activity", component: ActivityLog, icon: "activity", group: "İZLEME", desc: "Uygulama içi olayların zaman çizelgesi ve türlere göre dağılım." },
  { path: "message-stats", label: "admin.nav.messageStats", component: MessageStatsPage, icon: "stats", group: "KULLANICI & İÇERİK", desc: "Anonim mesaj istatistikleri: günlere, saatlere ve cihazlara göre." },
  { path: "premium", label: "admin.nav.premium", component: PremiumPage, icon: "premium", group: "YÖNETİM", desc: "Premium ver/al, süreli veya süresiz; mevcut yetkileri listele." },
  { path: "games", label: "admin.nav.games", component: GamesAdmin, icon: "games", group: "YÖNETİM", desc: "Oyun kataloğu: ekle, aç/kapat, toplu içe aktar." },
  { path: "reports", label: "admin.nav.reports", component: ReportsPage, icon: "reports", group: "KULLANICI & İÇERİK", desc: "Kullanıcı şikâyetleri: incele, karar ver." },
  { path: "security", label: "admin.nav.security", component: SecurityPage, icon: "security", group: "İZLEME", desc: "Güvenlik olayları: incele, işaretle, not düş." },
  { path: "settings", label: "admin.nav.settings", component: SettingsPage, icon: "settings", group: "YÖNETİM", desc: "Bakım modu, duyuru, yeni kayıt, log temizliği." },
  { path: "audit", label: "admin.nav.audit", component: AuditPage, icon: "audit", group: "YÖNETİM", desc: "Yöneticilerin yaptığı her işlemin denetim kaydı." },
];

/** Sade gezinme: 14 modül 5 ana bölümde toplanır; bölüm içinde alt sekmeler görünür. Yollar değişmez (komut paleti/derin bağlantılar çalışır). */
export interface AdminSection { id: string; label: string; icon: string; paths: readonly string[] }
export const ADMIN_SECTIONS: readonly AdminSection[] = [
  { id: "home", label: "Ana Sayfa", icon: "home", paths: ["dashboard", "live"] },
  { id: "people", label: "Kullanıcılar", icon: "users", paths: ["users", "premium"] },
  { id: "content", label: "Mesajlar", icon: "messages", paths: ["messages", "reports", "message-stats"] },
  { id: "watch", label: "İzleme", icon: "telemetry", paths: ["telemetry", "visitors", "activity", "security"] },
  { id: "manage", label: "Yönetim", icon: "settings", paths: ["settings", "games", "audit"] },
];
export const sectionOf = (path: string): AdminSection => ADMIN_SECTIONS.find((s) => s.paths.includes(path)) ?? ADMIN_SECTIONS[0]!;
/** Alt sekme kısa adları. */
export const TAB_LABEL: Record<string, string> = {
  dashboard: "Genel bakış", live: "Canlı akış", users: "Kullanıcılar", premium: "Premium", messages: "Tüm mesajlar", reports: "Şikâyetler", "message-stats": "İstatistik",
  telemetry: "Canlı oturumlar", visitors: "Ziyaretçiler", activity: "Etkinlik", security: "Güvenlik", settings: "Ayarlar", games: "Oyunlar", audit: "Denetim kaydı",
};
