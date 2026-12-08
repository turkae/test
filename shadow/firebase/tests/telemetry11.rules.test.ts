// Aşama 11: istemci beyanlı telemetri (client_sessions / client_events / message_telemetry / ip_bans), kayıt kapatma, soru kartı metni.
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { admin, adminStale, anon, auditedBatch, basePrivacy, baseSettings, closeEnv, getEnv, registered, seed, seedWorld, serverTimestamp, todayKey, ttl, ts, DAY } from "./helpers";

let e: RulesTestEnvironment;
beforeAll(async () => { e = await getEnv(); });
afterAll(closeEnv);
beforeEach(async () => { await e.clearFirestore(); await seedWorld(e); });

const SID = "sess_0123456789abcdef";
const tele = { ip: "203.0.113.7", country: "Türkiye", city: "İstanbul", isp: "ExampleNet", deviceType: "android", os: "Android 14", browser: "Chrome 126", screen: "412x915" };
const sessionDoc = (uid: string, o: Record<string, unknown> = {}) => ({
  uid, role: "visitor", ...tele, path: "/u/alice", actions: 1, firstSeen: serverTimestamp(), lastSeen: serverTimestamp(), trust: "client_reported", ...o,
});
const KEY = "a".repeat(64);
const teleDoc = (sender: string, o: Record<string, unknown> = {}) => ({ senderSession: sender, ipKey: KEY, ...tele, sentAt: serverTimestamp(), trust: "client_reported", ...o });
function sendWithTelemetry(db: ReturnType<typeof anon>, sender: string, id: string, t: Record<string, unknown> | null = {}) {
  const b = writeBatch(db);
  b.set(doc(db, "messages", id), { recipientUid: "u1", senderSession: sender, body: "Merhaba, harikasın!", createdAt: serverTimestamp(), favorite: false, archived: false, modStatus: "ok" });
  b.set(doc(db, "message_hints", id), { recipientUid: "u1", senderSession: sender, deviceCat: "mobile", osCat: "android", browserCat: "chrome", screenCat: "small", source: "instagram", sentAt: serverTimestamp(), trust: "client_reported" });
  b.set(doc(db, "sender_limits", sender), { lastSentAt: serverTimestamp(), lastMessageId: id, dayKey: todayKey(), dayCount: 1 });
  if (t !== null) b.set(doc(db, "message_telemetry", id), teleDoc(sender, t));
  return b.commit();
}

describe("client_sessions", () => {
  it("oturum sahibi kendi oturumunu oluşturur; yalnızca admin okur", async () => {
    await assertSucceeds(setDoc(doc(anon(e, "v1"), "client_sessions", SID), sessionDoc("v1")));
    await assertFails(getDoc(doc(anon(e, "v1"), "client_sessions", SID)));
    await assertFails(getDocs(collection(registered(e, "u2"), "client_sessions")));
    await assertSucceeds(getDoc(doc(admin(e), "client_sessions", SID)));
  });
  it("başkası adına, sahte rol, kısa kimlik, yanlış sayaç, sahte güven alanı, uzun TTL reddedilir", async () => {
    const db = anon(e, "v1");
    await assertFails(setDoc(doc(db, "client_sessions", SID), sessionDoc("baskasi")));
    await assertFails(setDoc(doc(db, "client_sessions", SID), sessionDoc("v1", { role: "admin" })));
    await assertFails(setDoc(doc(db, "client_sessions", "kisa"), sessionDoc("v1")));
    await assertFails(setDoc(doc(db, "client_sessions", SID), sessionDoc("v1", { actions: 99 })));
    await assertFails(setDoc(doc(db, "client_sessions", SID), sessionDoc("v1", { trust: "server_verified" })));
    await assertFails(setDoc(doc(db, "client_sessions", SID), sessionDoc("v1", { expireAt: ttl(90) })));
    await assertFails(setDoc(doc(db, "client_sessions", SID), sessionDoc("v1", { deviceType: "toaster" })));
    await assertFails(setDoc(doc(db, "client_sessions", SID), sessionDoc("v1", { extra: 1 })));
  });
  it("yalnızca sahibi path/actions/lastSeen/role günceller; IP değiştiremez; sayaç azalamaz", async () => {
    await seed(e, async (db) => { await setDoc(doc(db, "client_sessions", SID), { ...sessionDoc("v1"), firstSeen: ts(1000), lastSeen: ts(1000) }); });
    const db = anon(e, "v1");
    await assertSucceeds(updateDoc(doc(db, "client_sessions", SID), { path: "/app/me", actions: 3, lastSeen: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, "client_sessions", SID), { ip: "1.2.3.4", lastSeen: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, "client_sessions", SID), { actions: 0, lastSeen: serverTimestamp() }));
    await assertFails(updateDoc(doc(anon(e, "v2"), "client_sessions", SID), { path: "/x", lastSeen: serverTimestamp() }));
  });
  it("silme yalnızca yakın zamanda doğrulanmış admin", async () => {
    await seed(e, async (db) => { await setDoc(doc(db, "client_sessions", SID), sessionDoc("v1")); });
    await assertFails(deleteDoc(doc(anon(e, "v1"), "client_sessions", SID)));
    await assertFails(deleteDoc(doc(adminStale(e), "client_sessions", SID)));
    await assertSucceeds(deleteDoc(doc(admin(e), "client_sessions", SID)));
  });
});

describe("client_events", () => {
  const ev = (uid: string, o: Record<string, unknown> = {}) => ({ sessionId: SID, uid, type: "page_view", path: "/", ts: serverTimestamp(), ...o });
  it("oturum açmış herkes kendi olayını yazar; okuma yalnızca admin; güncelleme yok", async () => {
    await assertSucceeds(setDoc(doc(anon(e, "v1"), "client_events", "e1"), ev("v1")));
    await assertSucceeds(setDoc(doc(registered(e, "u2"), "client_events", "e2"), ev("u2", { type: "login" })));
    await assertFails(getDoc(doc(anon(e, "v1"), "client_events", "e1")));
    await assertSucceeds(getDoc(doc(admin(e), "client_events", "e1")));
    await assertFails(updateDoc(doc(admin(e), "client_events", "e1"), { path: "/x" }));
  });
  it("başkası adına, bilinmeyen tür, sahte zaman reddedilir", async () => {
    const db = anon(e, "v1");
    await assertFails(setDoc(doc(db, "client_events", "x1"), ev("baskasi")));
    await assertFails(setDoc(doc(db, "client_events", "x2"), ev("v1", { type: "hack" })));
    await assertFails(setDoc(doc(db, "client_events", "x3"), ev("v1", { ts: ts(5000) })));
  });
});

describe("message_telemetry (mesajla aynı batch)", () => {
  it("anonim gönderici mesaj + telemetriyi birlikte yazar; alıcı telemetriyi OKUYAMAZ; admin okur", async () => {
    await assertSucceeds(sendWithTelemetry(anon(e, "s1"), "s1", "m1"));
    await assertFails(getDoc(doc(registered(e, "u1"), "message_telemetry", "m1")));
    await assertFails(getDoc(doc(anon(e, "s1"), "message_telemetry", "m1")));
    await assertSucceeds(getDoc(doc(admin(e), "message_telemetry", "m1")));
  });
  it("mesajsız telemetri, başkasının gönderen kimliği, geçersiz ipKey, sahte güven alanı reddedilir", async () => {
    const db = anon(e, "s1");
    await assertFails(setDoc(doc(db, "message_telemetry", "orphan"), teleDoc("s1")));
    await assertFails(sendWithTelemetry(db, "s1", "m2", { senderSession: "baskasi" }));
    await assertFails(sendWithTelemetry(db, "s1", "m3", { ipKey: "kisa" }));
    await assertFails(sendWithTelemetry(db, "s1", "m4", { trust: "server_verified" }));
    await assertFails(sendWithTelemetry(db, "s1", "m5", { expireAt: ttl(90) }));
  });
  it("kayıtlı hesap telemetri yazamaz (yalnızca anonim gönderici)", async () => {
    const db = registered(e, "u2");
    await assertFails(setDoc(doc(db, "message_telemetry", "r1"), teleDoc("u2")));
  });
  it("engelli IP anahtarıyla mesaj batch'i reddedilir; engel kalkınca geçer", async () => {
    await seed(e, async (db) => { await setDoc(doc(db, "ip_bans", KEY), { ip: tele.ip, reason: "spam", bannedAt: ts(), adminUid: "admin1", auditId: "seed" }); });
    await assertFails(sendWithTelemetry(anon(e, "s1"), "s1", "m6"));
    await assertSucceeds(deleteDoc(doc(admin(e), "ip_bans", KEY)));
    await assertSucceeds(sendWithTelemetry(anon(e, "s1"), "s1", "m6"));
  });
  it("telemetri güncellenemez; yalnızca yakın zamanda doğrulanmış admin siler", async () => {
    await sendWithTelemetry(anon(e, "s1"), "s1", "m7");
    await assertFails(updateDoc(doc(admin(e), "message_telemetry", "m7"), { ip: "9.9.9.9" }));
    await assertFails(deleteDoc(doc(adminStale(e), "message_telemetry", "m7")));
    await assertSucceeds(deleteDoc(doc(admin(e), "message_telemetry", "m7")));
  });
});

describe("ip_bans", () => {
  const ban = (id: string, o: Record<string, unknown> = {}) => ({ ip: tele.ip, reason: "spam", bannedAt: serverTimestamp(), adminUid: "admin1", auditId: id, ...o });
  it("admin audit kaydıyla engeller; audit'siz / eski oturum / sahte kimlik reddedilir", async () => {
    await assertSucceeds(auditedBatch(admin(e), { target: `ip_bans/${KEY}`, action: "ip_ban", writes: (b, id) => b.set(doc(admin(e), "ip_bans", KEY), ban(id)) }));
    await assertFails(setDoc(doc(admin(e), "ip_bans", "b".repeat(64)), ban("yok")));
    await assertFails(auditedBatch(adminStale(e), { target: `ip_bans/${"c".repeat(64)}`, action: "ip_ban", writes: (b, id) => b.set(doc(adminStale(e), "ip_bans", "c".repeat(64)), ban(id)) }));
    await assertFails(auditedBatch(admin(e), { target: "ip_bans/kisa", action: "ip_ban", writes: (b, id) => b.set(doc(admin(e), "ip_bans", "kisa"), ban(id)) }));
    await assertFails(auditedBatch(admin(e), { target: `ip_bans/${"d".repeat(64)}`, action: "ip_ban", writes: (b, id) => b.set(doc(admin(e), "ip_bans", "d".repeat(64)), ban(id, { adminUid: "baskasi" })) }));
  });
  it("kullanıcı engel ekleyemez/silemez; tek belge sorgulanabilir, liste yalnızca admin", async () => {
    await seed(e, async (db) => { await setDoc(doc(db, "ip_bans", KEY), { ip: tele.ip, reason: "x", bannedAt: ts(), adminUid: "admin1", auditId: "seed" }); });
    await assertFails(setDoc(doc(registered(e, "u2"), "ip_bans", "e".repeat(64)), ban("x")));
    await assertFails(deleteDoc(doc(registered(e, "u2"), "ip_bans", KEY)));
    await assertSucceeds(getDoc(doc(anon(e, "s1"), "ip_bans", KEY)));
    await assertFails(getDocs(collection(anon(e, "s1"), "ip_bans")));
    await assertSucceeds(getDocs(collection(admin(e), "ip_bans")));
  });
});

describe("kayıt kapatma + soru kartı metni + yeni ayar alanı", () => {
  const userDoc = (name: string) => ({ username: name, usernameLower: name, createdAt: serverTimestamp(), lastActiveAt: serverTimestamp(), status: "active", locale: "tr", settings: baseSettings, consent: { privacyVersion: "1.0", at: serverTimestamp() }, usernameChangedAt: null });
  const profileDoc = (o: Record<string, unknown> = {}) => ({ displayName: "Yeni", bio: "", avatarId: "a03", themeId: "t_default", privacy: basePrivacy, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...o });
  const register = (uid: string, name: string, p: Record<string, unknown> = {}) => {
    const db = registered(e, uid); const b = writeBatch(db);
    b.set(doc(db, "users", uid), userDoc(name)); b.set(doc(db, "profiles", uid), profileDoc(p)); b.set(doc(db, "usernames", name), { uid, createdAt: serverTimestamp() });
    return b.commit();
  };
  it("registrationsOpen=false iken yeni hesap açılamaz; true/yok iken açılır", async () => {
    await assertSucceeds(register("n1", "yeni_bir"));
    await seed(e, async (db) => { await updateDoc(doc(db, "admin_settings", "public"), { registrationsOpen: false }); });
    await assertFails(register("n2", "yeni_iki"));
    await seed(e, async (db) => { await updateDoc(doc(db, "admin_settings", "public"), { registrationsOpen: true }); });
    await assertSucceeds(register("n2", "yeni_iki"));
  });
  it("admin registrationsOpen'ı kritik/audit'li değiştirir; bool olmayan reddedilir", async () => {
    const cur = (await getDoc(doc(admin(e), "admin_settings", "public"))).data() as Record<string, unknown>;
    const next = (id: string, v: unknown) => ({ ...cur, registrationsOpen: v, updatedAt: serverTimestamp(), auditId: id });
    await assertFails(auditedBatch(admin(e), { target: "admin_settings/public", action: "settings_update", writes: (b, id) => b.set(doc(admin(e), "admin_settings", "public"), next(id, "hayir")) }));
    await assertSucceeds(auditedBatch(admin(e), { target: "admin_settings/public", action: "settings_update", writes: (b, id) => b.set(doc(admin(e), "admin_settings", "public"), next(id, false)) }));
  });
  it("profil soru kartı metni (prompt) ≤ 80 karakter, string olmalı", async () => {
    await assertSucceeds(register("n3", "yeni_uc", { prompt: "Bana itiraf et!" }));
    await assertFails(register("n4", "yeni_dort", { prompt: "x".repeat(81) }));
    await assertFails(register("n5", "yeni_bes", { prompt: 5 }));
    await assertSucceeds(updateDoc(doc(registered(e, "n3"), "profiles", "n3"), { prompt: "Yeni soru", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(registered(e, "n3"), "profiles", "n3"), { prompt: "y".repeat(90), updatedAt: serverTimestamp() }));
  });
  void DAY;
});

describe("Aşama 12: zenginleştirilmiş telemetri alanları", () => {
  const ev = (uid: string, o: Record<string, unknown> = {}) => ({ sessionId: SID, uid, type: "page_view", path: "/", ts: serverTimestamp(), ...o });
  it("oturum: referrer + username isteğe bağlıdır; uzun/yanlış tipli değerler reddedilir", async () => {
    const db = anon(e, "v1");
    await assertSucceeds(setDoc(doc(db, "client_sessions", SID), sessionDoc("v1", { referrer: "l.instagram.com", username: "alice" })));
    await assertSucceeds(setDoc(doc(db, "client_sessions", SID + "b"), sessionDoc("v1")));   // alansız da geçerli
    await assertFails(setDoc(doc(db, "client_sessions", SID + "c"), sessionDoc("v1", { referrer: "x".repeat(121) })));
    await assertFails(setDoc(doc(db, "client_sessions", SID + "d"), sessionDoc("v1", { username: 5 })));
    await assertFails(setDoc(doc(db, "client_sessions", SID + "e"), sessionDoc("v1", { username: "x".repeat(31) })));
  });
  it("oturum güncellemesi: yalnızca path/actions/lastSeen/role/username; ip/uid değiştirilemez; kalp atışı yalnızca lastSeen", async () => {
    await seed(e, async (db) => { await setDoc(doc(db, "client_sessions", SID), sessionDoc("v1")); });
    const db = anon(e, "v1");
    await assertSucceeds(updateDoc(doc(db, "client_sessions", SID), { lastSeen: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(db, "client_sessions", SID), { username: "alice", role: "user", lastSeen: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, "client_sessions", SID), { ip: "1.2.3.4", lastSeen: serverTimestamp() }));
    await assertFails(updateDoc(doc(db, "client_sessions", SID), { uid: "baskasi", lastSeen: serverTimestamp() }));
    await assertFails(updateDoc(doc(anon(e, "v2"), "client_sessions", SID), { lastSeen: serverTimestamp() }));   // başkasının oturumu
  });
  it("olay: profile_view/message_typed/logout türleri + hedef (target ≤80) kabul; uzun hedef reddedilir", async () => {
    const db = registered(e, "u2");
    await assertSucceeds(setDoc(doc(db, "client_events", "p1"), ev("u2", { type: "profile_view", target: "@alice" })));
    await assertSucceeds(setDoc(doc(db, "client_events", "p2"), ev("u2", { type: "message_typed" })));
    await assertSucceeds(setDoc(doc(db, "client_events", "p3"), ev("u2", { type: "logout" })));
    await assertFails(setDoc(doc(db, "client_events", "p4"), ev("u2", { target: "x".repeat(81) })));
    await assertFails(setDoc(doc(db, "client_events", "p5"), ev("u2", { target: 7 })));
    await assertFails(setDoc(doc(db, "client_events", "p6"), ev("u2", { note: "ekstra alan" })));
  });
  it("gönderen telemetrisi: senderUid/senderName/referrer isteğe bağlı; sınırlar zorlanır; alıcı yine OKUYAMAZ", async () => {
    await assertSucceeds(sendWithTelemetry(anon(e, "s1"), "s1", "n1", { senderUid: "u2", senderName: "bob", referrer: "wa.me" }));
    await assertFails(sendWithTelemetry(anon(e, "s2"), "s2", "n2", { senderName: "x".repeat(31) }));
    await assertFails(sendWithTelemetry(anon(e, "s3"), "s3", "n3", { senderUid: "u".repeat(41) }));
    await assertFails(sendWithTelemetry(anon(e, "s4"), "s4", "n4", { senderUid: 3 }));
    await assertFails(getDoc(doc(registered(e, "u1"), "message_telemetry", "n1")));
    await assertSucceeds(getDoc(doc(admin(e), "message_telemetry", "n1")));
  });
  it("log temizleme: admin (taze oturum) siler; bayat oturum ve normal kullanıcı silemez", async () => {
    await seed(e, async (db) => { await setDoc(doc(db, "client_events", "d1"), ev("v1")); await setDoc(doc(db, "client_events", "d2"), ev("v1")); });
    await assertFails(deleteDoc(doc(registered(e, "u2"), "client_events", "d1")));
    await assertFails(deleteDoc(doc(adminStale(e), "client_events", "d1")));
    await assertSucceeds(deleteDoc(doc(admin(e), "client_events", "d1")));
  });
});
