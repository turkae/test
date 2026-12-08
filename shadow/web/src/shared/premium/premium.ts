/**
 * Tek, tutarlı Premium yetki katmanı (Aşama 6).
 *
 * GERÇEK yetki firestore.rules'taki `isPremium(uid)`'dir:
 *   userActive(uid) && (entitlementActive(uid) || devPremium())
 * Bu modül kuralları AYNEN yansıtarak yalnızca arayüzün "kilitli/açık" durumunu hesaplar; istemci bu değeri değiştirse bile
 * Premium'a bağlı okuma/yazmalar kurallarca reddedilir. Kullanıcı kendi `premium_entitlements` veya `admin_settings/public`
 * belgesini yazamaz (kurallar + testler). Geliştirme modu YALNIZCA `environment == 'development'` iken etkilidir.
 */
import { doc, getDoc, type Firestore, type Timestamp } from "firebase/firestore";
import type { AccountStatus as UserStatus } from "../domain/types";

export type PremiumSource = "entitlement" | "dev_mode" | "admin" | "none";
export interface PremiumStatus {
  active: boolean;
  source: PremiumSource;
  /** Yalnızca `entitlement` için; null = süresiz. */
  expiresAtMs: number | null;
}
export const NO_PREMIUM: PremiumStatus = { active: false, source: "none", expiresAtMs: null };

/** Ham girdiler: sağlayıcıdan gelir. */
/** Super Admin (admin_allowlist/{uid} belgesi VAR) tüm Premium özelliklere otomatik sahiptir; kurallardaki `adminUid(uid)` ile aynı mantık. */
export interface EntitlementSnapshot { active: boolean; expiresAtMs: number | null; source?: string }
export interface PublicSettingsSnapshot { environment?: string; premiumDevMode?: boolean }

/**
 * Entitlement sağlayıcı soyutlaması. Bugün tek gerçek sağlayıcı Firestore'daki yönetici tarafından yazılan belgedir.
 * Gelecekte Google Play Billing / web ödeme, sunucu tarafı doğrulama ile AYNI `premium_entitlements` belgesini
 * (source='billing') yazan bir arka uç üzerinden bu arayüze bağlanır; istemci ödeme sonucuna güvenip yetki VERMEZ.
 * Bu aşamada ödeme/sahte ödeme akışı YOKTUR.
 */
export interface EntitlementProvider {
  load(uid: string): Promise<{ entitlement: EntitlementSnapshot | null; settings: PublicSettingsSnapshot | null; admin?: boolean }>;
}

export class FirestoreEntitlementProvider implements EntitlementProvider {
  constructor(private readonly db: Firestore) {}
  async load(uid: string) {
    const [e, s, a] = await Promise.all([
      getDoc(doc(this.db, "premium_entitlements", uid)).catch(() => null),
      getDoc(doc(this.db, "admin_settings", "public")).catch(() => null),
      getDoc(doc(this.db, "admin_allowlist", uid)).catch(() => null),
    ]);
    const ed = e?.exists() ? (e.data() as { active?: boolean; expiresAt?: Timestamp | null; source?: string }) : null;
    return {
      entitlement: ed ? { active: ed.active === true, expiresAtMs: ed.expiresAt ? ed.expiresAt.toMillis() : null, source: ed.source } : null,
      settings: s?.exists() ? (s.data() as PublicSettingsSnapshot) : null,
      admin: a?.exists() === true,
    };
  }
}

/** Saf: kural `isPremium` ile aynı mantık. */
export function evaluatePremium(i: {
  userStatus: UserStatus; entitlement: EntitlementSnapshot | null; settings: PublicSettingsSnapshot | null; nowMs: number; admin?: boolean;
}): PremiumStatus {
  if (i.admin === true) return { active: true, source: "admin", expiresAtMs: null };   // adminUid(uid): hesap durumundan bağımsız
  if (i.userStatus !== "active") return NO_PREMIUM;                                // userActive(uid)
  const e = i.entitlement;
  if (e && e.active && (e.expiresAtMs === null || e.expiresAtMs > i.nowMs)) return { active: true, source: "entitlement", expiresAtMs: e.expiresAtMs };
  const s = i.settings;
  if (s && s.premiumDevMode === true && s.environment === "development") return { active: true, source: "dev_mode", expiresAtMs: null };
  return NO_PREMIUM;
}

// ---------------------------------------------------------------------------------------------
// Özellik kataloğu (tek kaynak): hangi özellik Premium'a bağlı ve NEREDE zorlanıyor
// ---------------------------------------------------------------------------------------------
export type PremiumFeatureId = "visitors" | "senderHints" | "themes" | "inboxFilters" | "premiumGames" | "premiumPacks";
export interface PremiumFeature { id: PremiumFeatureId; enforcedBy: "rules" | "ui"; stage: number }
export const PREMIUM_FEATURES: readonly PremiumFeature[] = [
  { id: "visitors", enforcedBy: "rules", stage: 5 },       // visits okuma
  { id: "senderHints", enforcedBy: "rules", stage: 6 },    // message_hints okuma
  { id: "themes", enforcedBy: "rules", stage: 6 },         // profiles.themeId p_*
  { id: "inboxFilters", enforcedBy: "ui", stage: 6 },      // ipucu filtreleri ipucu verisine bağlıdır (kural düzeyi); filtre arayüzü UI
  { id: "premiumGames", enforcedBy: "rules", stage: 7 },   // games tier=premium okuma
  { id: "premiumPacks", enforcedBy: "rules", stage: 7 },
];
export const featureAvailable = (_id: PremiumFeatureId, s: PremiumStatus) => s.active;

/** Ayrı, test edilebilir yükleyici. */
export async function loadPremiumStatus(provider: EntitlementProvider, uid: string, userStatus: UserStatus, nowMs = Date.now()): Promise<PremiumStatus> {
  const { entitlement, settings, admin } = await provider.load(uid);
  return evaluatePremium({ userStatus, entitlement, settings, nowMs, admin: admin === true });
}
