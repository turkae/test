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
  createdAt: Timestamp;
  updatedAt: Timestamp;
}
/** Kullanıcıya gösterilen birleşik hesap görünümü. */
export interface Account {
  uid: string;
  user: UserDoc;
  profile: ProfileDoc | null;
  /** premium_entitlements/{uid}.active — YALNIZCA OKUNUR; istemci yazamaz (kurallar reddeder). */
  premium: boolean;
}

export const PRIVACY_POLICY_VERSION = "0.1-taslak";
