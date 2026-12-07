import {
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from "@firebase/rules-unit-testing";
import { doc, setDoc, Timestamp, type Firestore } from "firebase/firestore";
import { readFileSync } from "node:fs";

export const PROJECT = "demo-shadow";
let env: RulesTestEnvironment | undefined;

export async function getEnv(): Promise<RulesTestEnvironment> {
  if (env) return env;
  env = await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: {
      rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"),
      host: "127.0.0.1",
      port: 8080,
    },
  });
  return env;
}

export async function closeEnv() {
  cache.clear();
  await env?.cleanup();
  env = undefined;
}

const nowSec = () => Math.floor(Date.now() / 1000);

// Aynı kimlik için TEK Firestore örneği (batch içinde farklı örnekler karıştırılamaz).
const cache = new Map<string, Firestore>();
function ctx(e: RulesTestEnvironment, key: string, uid: string, token: () => Record<string, unknown>): Firestore {
  const k = JSON.stringify([key, uid]);
  let db = cache.get(k);
  if (!db) { db = e.authenticatedContext(uid, token()).firestore(); cache.set(k, db); }
  return db;
}

/** Kayıtlı (e-posta/şifre) kullanıcı. auth_time güncel. */
export function registered(e: RulesTestEnvironment, uid: string, extraClaims: Record<string, unknown> = {}) {
  return ctx(e, "reg" + JSON.stringify(extraClaims), uid, () => ({ auth_time: nowSec(), firebase: { sign_in_provider: "password" }, ...extraClaims }));
}
/** Anonim oturum (ziyaretçi / anonim gönderen). */
export function anon(e: RulesTestEnvironment, uid: string) {
  return ctx(e, "anon", uid, () => ({ auth_time: nowSec(), firebase: { sign_in_provider: "anonymous" } }));
}
/** Gerçek admin (admin_allowlist'te) — yakın zamanda yeniden doğrulanmış. */
export function admin(e: RulesTestEnvironment, uid = "admin1") {
  return registered(e, uid);
}
/** Gerçek admin ama oturum 1 saat önce açılmış (yeniden kimlik doğrulama YOK). */
export function adminStale(e: RulesTestEnvironment, uid = "admin1") {
  return ctx(e, "stale", uid, () => ({ auth_time: nowSec() - 3600, firebase: { sign_in_provider: "password" } }));
}
export const unauth = (e: RulesTestEnvironment) => e.unauthenticatedContext().firestore();

/** Kuralları atlayarak test verisi ekler (yalnızca test altyapısı; üretimde karşılığı Console/Admin SDK). */
export async function seed(e: RulesTestEnvironment, fn: (db: Firestore) => Promise<void>) {
  await e.withSecurityRulesDisabled(async (ctx) => fn(ctx.firestore()));
}

export const ts = (msAgo = 0) => Timestamp.fromMillis(Date.now() - msAgo);
export const DAY = 24 * 3600 * 1000;

export const baseSettings = { notifyMessages: true, notifyGames: true, notifySystem: true, showAsVisitor: false };
export const basePrivacy = { acceptingMessages: true, trackVisits: true, allowReactions: true };

export async function seedUser(
  db: Firestore,
  uid: string,
  name: string,
  opts: { status?: string; usernameChangedAt?: Timestamp | null; showAsVisitor?: boolean; privacy?: Partial<typeof basePrivacy> } = {},
) {
  await setDoc(doc(db, "users", uid), {
    username: name, usernameLower: name, createdAt: ts(30 * DAY), lastActiveAt: ts(DAY), status: opts.status ?? "active",
    locale: "tr", settings: { ...baseSettings, showAsVisitor: opts.showAsVisitor ?? false },
    consent: { privacyVersion: "1.0", at: ts(30 * DAY) }, usernameChangedAt: opts.usernameChangedAt ?? null,
  });
  await setDoc(doc(db, "usernames", name), { uid, createdAt: ts(30 * DAY) });
  await setDoc(doc(db, "profiles", uid), {
    displayName: name, bio: "", avatarId: "a01", themeId: "t_default",
    privacy: { ...basePrivacy, ...opts.privacy }, createdAt: ts(30 * DAY), updatedAt: ts(30 * DAY),
  });
}

/** Standart dünya: admin1, alice(u1, premium), bob(u2), carol(u3 askıda), dave(u4 donuk), eve(u5 yasaklı), erin(u6 normal). */
export async function seedWorld(e: RulesTestEnvironment, opts: { devMode?: boolean; environment?: string } = {}) {
  await seed(e, async (db) => {
    await setDoc(doc(db, "admin_allowlist", "admin1"), { addedAt: ts() });
    await seedUser(db, "u1", "alice");
    await seedUser(db, "u2", "bob");
    await seedUser(db, "u3", "carol", { status: "suspended" });
    await seedUser(db, "u4", "dave", { status: "frozen" });
    await seedUser(db, "u5", "eve", { status: "banned" });
    await seedUser(db, "u6", "erin", { showAsVisitor: true });
    await setDoc(doc(db, "premium_entitlements", "u1"), {
      active: true, source: "admin", plan: "premium", grantedAt: ts(DAY), expiresAt: null, updatedAt: ts(DAY), auditId: "seed",
    });
    await setDoc(doc(db, "admin_settings", "public"), {
      environment: opts.environment ?? "production", premiumDevMode: opts.devMode ?? false, maintenance: false,
      updatedAt: ts(DAY), auditId: "seed",
    });
    await setDoc(doc(db, "admin_settings", "moderation"), { updatedAt: ts(DAY), auditId: "seed", words: ["x"] });
  });
}

import { serverTimestamp, writeBatch, type WriteBatch } from "firebase/firestore";
export { serverTimestamp, writeBatch };

let auditSeq = 0;
/** Admin yazması + AYNI batch'te audit kaydı. `writes` hedef belge yazmalarını ekler. */
export function auditedBatch(
  db: Firestore,
  o: { target: string; action?: string; auditId?: string; adminUid?: string; writes: (b: WriteBatch, auditId: string) => void },
) {
  const id = o.auditId ?? `audit_${++auditSeq}_${Date.now()}`;
  const b = writeBatch(db);
  b.set(doc(db, "admin_audit_logs", id), {
    adminUid: o.adminUid ?? "admin1", action: o.action ?? "user_status_change", targetPath: o.target,
    result: "success", at: serverTimestamp(),
  });
  o.writes(b, id);
  return b.commit();
}

/** Anonim gönderici için mesaj + ipucu + hız sınırı batch'i. */
export function sendBatch(
  db: Firestore,
  o: {
    msgId: string; sender: string; recipient: string; body?: string; limit?: Record<string, unknown> | null; hint?: Record<string, unknown> | null;
    msg?: Record<string, unknown>; update?: boolean; dayCount?: number;
  },
) {
  const b = writeBatch(db);
  const dk = (() => { const d = new Date(); return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); })();
  b.set(doc(db, "messages", o.msgId), {
    recipientUid: o.recipient, senderSession: o.sender, body: o.body ?? "Merhaba, harikasın!", createdAt: serverTimestamp(),
    favorite: false, archived: false, modStatus: "ok", ...o.msg,
  });
  if (o.hint !== null)
    b.set(doc(db, "message_hints", o.msgId), {
      recipientUid: o.recipient, senderSession: o.sender, deviceCat: "mobile", osCat: "android", browserCat: "chrome",
      screenCat: "small", source: "instagram", sentAt: serverTimestamp(), trust: "client_reported", ...o.hint,
    });
  if (o.limit !== null)
    b.set(doc(db, "sender_limits", o.sender), {
      lastSentAt: serverTimestamp(), lastMessageId: o.msgId, dayKey: dk, dayCount: o.dayCount ?? 1, ...o.limit,
    });
  return b.commit();
}
export const todayKey = () => { const d = new Date(); return d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate(); };

/** Saklama süresi (TTL) alanı: şimdi + gün. */
export const ttl = (days: number) => Timestamp.fromMillis(Date.now() + days * DAY);
