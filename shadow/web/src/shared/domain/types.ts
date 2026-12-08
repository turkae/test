import type { Timestamp } from "firebase/firestore";

export type AccountStatus = "active" | "frozen" | "suspended" | "banned" | "deleted";

export interface UserSettings {
  notifyMessages: boolean;
  notifyGames: boolean;
  notifySystem: boolean;
  showAsVisitor: boolean;
}
export interface PrivacySettings {
  acceptingMessages: boolean;
  trackVisits: boolean;
  allowReactions: boolean;
}

/** users/{uid} (özel hesap belgesi) */
export interface UserDoc {
  username: string;
  usernameLower: string;
  createdAt: Timestamp;
  lastActiveAt: Timestamp;
  status: AccountStatus;
  statusReason?: string;
  locale: "tr" | "en";
  settings: UserSettings;
  usernameChangedAt: Timestamp | null;
}
/** profiles/{uid} (herkese açık) */
export interface ProfileDoc {
  displayName: string;
  bio: string;
  avatarId: string;
  themeId: string;
  privacy: PrivacySettings;
  /** Soru kartı metni (≤80). Yoksa varsayılan gösterilir. */
  prompt?: string;
  /** Kartın büyük başlık işareti (≤12). Yoksa temanın işareti; boş metin = işaret gizli. */
  mark?: string;
  /** Galeriden yüklenen profil resmi (küçültülmüş JPEG data URL, ≤60 KB). Yoksa `avatarId` gösterilir. */
  photo?: string;
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
/** Kullanıcıya gösterilen birleşik hesap görünümü. */
export interface Account {
  uid: string;
  user: UserDoc;
  profile: ProfileDoc | null;
  /** Etkin Premium (entitlement VEYA geliştirme modu; kurallardaki isPremium ile aynı mantık). YALNIZCA OKUNUR; istemci yazamaz. */
  premium: boolean;
  /** Premium'un kaynağı: yönetici entitlement'ı, geliştirme modu ya da yok. */
  premiumSource: "entitlement" | "dev_mode" | "admin" | "none";
}

export const PRIVACY_POLICY_VERSION = "0.2-taslak";
