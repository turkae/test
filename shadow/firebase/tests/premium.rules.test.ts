import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, Timestamp, updateDoc, where } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { admin, adminStale, anon, auditedBatch, closeEnv, DAY, getEnv, registered, seed, seedWorld, serverTimestamp, ts, unauth } from "./helpers";

let e: RulesTestEnvironment;
beforeAll(async () => { e = await getEnv(); });
afterAll(closeEnv);
beforeEach(async () => { await e.clearFirestore(); await seedWorld(e); });

const ent = (id: string, o: Record<string, unknown> = {}) => ({
  active: true, source: "admin", plan: "premium", grantedAt: serverTimestamp(), expiresAt: null, updatedAt: serverTimestamp(), auditId: id, ...o,
});
const grant = (uid: string, o: Record<string, unknown> = {}, db = admin(e)) =>
  auditedBatch(db, { target: "premium_entitlements/" + uid, action: "premium_grant", writes: (b, id) => b.set(doc(db, "premium_entitlements", uid), ent(id, o)) });

describe("premium_entitlements — kullanıcı kendi Premium'unu DEĞİŞTİREMEZ", () => {
  it("normal kullanıcı kendine entitlement oluşturamaz (hiçbir kaynakla)", async () => {
    for (const source of ["dev", "admin", "billing"]) await assertFails(setDoc(doc(registered(e, "u2"), "premium_entitlements", "u2"), ent("x", { source })));
  });
  it("Premium kullanıcı kendi kaydını güncelleyemez/uzatamaz/silemez", async () => {
    const c = registered(e, "u1");
    await assertFails(updateDoc(doc(c, "premium_entitlements", "u1"), { expiresAt: Timestamp.fromMillis(Date.now() + 365 * DAY), updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(c, "premium_entitlements", "u1"), { active: true }));
    await assertFails(deleteDoc(doc(c, "premium_entitlements", "u1")));
  });
  it("başkasına Premium veremez; anonim ve girişsiz veremez", async () => {
    await assertFails(setDoc(doc(registered(e, "u2"), "premium_entitlements", "u6"), ent("x")));
    await assertFails(setDoc(doc(anon(e, "a"), "premium_entitlements", "a"), ent("x")));
    await assertFails(setDoc(doc(unauth(e), "premium_entitlements", "u2"), ent("x")));
  });
  it("kullanıcı users belgesine isPremium yazarak Premium olamaz", async () => {
    await assertFails(updateDoc(doc(registered(e, "u2"), "users", "u2"), { isPremium: true }));
    await assertFails(updateDoc(doc(registered(e, "u2"), "profiles", "u2"), { isPremium: true, updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(registered(e, "u2"), "profiles", "u2"), { themeId: "p_x", updatedAt: serverTimestamp() }));
  });
  it("sahte token claim'leri (isPremium:true) yetki vermez", async () => {
    const fake = registered(e, "u2", { isPremium: true, premium: true, admin: true });
    await assertFails(getDocs(query(collection(fake, "message_hints"), where("recipientUid", "==", "u2"))));
    await assertFails(updateDoc(doc(fake, "profiles", "u2"), { themeId: "p_x", updatedAt: serverTimestamp() }));
  });
  it("sahip kendi kaydını okur; başkası okuyamaz", async () => {
    await assertSucceeds(getDoc(doc(registered(e, "u1"), "premium_entitlements", "u1")));
    await assertFails(getDoc(doc(registered(e, "u2"), "premium_entitlements", "u1")));
    await assertFails(getDocs(collection(registered(e, "u2"), "premium_entitlements")));
    await assertSucceeds(getDocs(collection(admin(e), "premium_entitlements")));
  });
});

describe("premium_entitlements — admin yönetimi", () => {
  it("admin audit + yeniden doğrulama ile Premium verir", async () => { await assertSucceeds(grant("u2")); });
  it("geliştirme kaynaklı (source:'dev') ve süreli Premium verilebilir", async () => {
    await assertSucceeds(grant("u2", { source: "dev", expiresAt: Timestamp.fromMillis(Date.now() + DAY) }));
  });
  it("audit kaydı olmadan verilemez", async () => { await assertFails(setDoc(doc(admin(e), "premium_entitlements", "u2"), ent("yok"))); });
  it("yeniden kimlik doğrulaması eski admin veremez", async () => { await assertFails(grant("u2", {}, adminStale(e))); });
  it("'billing' kaynağı (gerçek ödeme) istemciden yazılamaz — sunucu doğrulaması gerektirir", async () => {
    await assertFails(grant("u2", { source: "billing" }));
  });
  it("geçmiş bitiş tarihi ve ek alanlar reddedilir", async () => {
    await assertFails(grant("u2", { expiresAt: Timestamp.fromMillis(Date.now() - DAY) }));
    await assertFails(grant("u2", { isLifetime: true }));
    await assertFails(grant("u2", { plan: "ultra" }));
  });
  it("admin Premium'u kapatır (active=false) audit'li; audit'siz kapatamaz; silemez", async () => {
    const a = admin(e);
    await assertSucceeds(auditedBatch(a, { target: "premium_entitlements/u1", action: "premium_revoke", writes: (b, id) => b.update(doc(a, "premium_entitlements", "u1"), { active: false, updatedAt: serverTimestamp(), auditId: id }) }));
    await assertFails(updateDoc(doc(a, "premium_entitlements", "u1"), { active: true, updatedAt: serverTimestamp(), auditId: "yok" }));
    await assertFails(deleteDoc(doc(a, "premium_entitlements", "u1")));
  });
  it("kapatılan Premium kullanıcı yetkisini hemen kaybeder", async () => {
    const a = admin(e);
    await assertSucceeds(getDocs(query(collection(registered(e, "u1"), "message_hints"), where("recipientUid", "==", "u1"))));
    await auditedBatch(a, { target: "premium_entitlements/u1", action: "premium_revoke", writes: (b, id) => b.update(doc(a, "premium_entitlements", "u1"), { active: false, updatedAt: serverTimestamp(), auditId: id }) });
    await assertFails(getDocs(query(collection(registered(e, "u1"), "message_hints"), where("recipientUid", "==", "u1"))));
  });
});

describe("Premium geçerliliği: süre, hesap durumu, geliştirme modu", () => {
  const hintsQ = (uid: string) => getDocs(query(collection(registered(e, uid), "message_hints"), where("recipientUid", "==", uid)));
  it("süresi dolmuş Premium geçersizdir", async () => {
    await seed(e, (db) => updateDoc(doc(db, "premium_entitlements", "u1"), { expiresAt: Timestamp.fromMillis(Date.now() - 1000) }));
    await assertFails(hintsQ("u1"));
  });
  it("süresi dolmamış süreli Premium geçerlidir", async () => {
    await seed(e, (db) => updateDoc(doc(db, "premium_entitlements", "u1"), { expiresAt: Timestamp.fromMillis(Date.now() + DAY) }));
    await assertSucceeds(hintsQ("u1"));
  });
  it("askıya alınan Premium kullanıcı Premium özelliklerini kullanamaz", async () => {
    await seed(e, (db) => updateDoc(doc(db, "users", "u1"), { status: "suspended" }));
    await assertFails(hintsQ("u1"));
  });
  it("dev modu AÇIK + development ortamı: tüm aktif kullanıcılar Premium sayılır", async () => {
    await e.clearFirestore(); await seedWorld(e, { devMode: true, environment: "development" });
    await assertSucceeds(hintsQ("u2"));
  });
  it("dev modunda bile askıdaki/yasaklı kullanıcı Premium olamaz", async () => {
    await e.clearFirestore(); await seedWorld(e, { devMode: true, environment: "development" });
    await assertFails(hintsQ("u3")); await assertFails(hintsQ("u5"));
  });
  it("dev modu KAPALI + development ortamı: Premium olmayan kullanıcı erişemez", async () => {
    await e.clearFirestore(); await seedWorld(e, { devMode: false, environment: "development" });
    await assertFails(hintsQ("u2"));
  });
  it("üretim ortamında dev bayrağı (hatalı şekilde true olsa bile) ETKİSİZDİR", async () => {
    await e.clearFirestore(); await seedWorld(e, { devMode: true, environment: "production" });
    await assertFails(hintsQ("u2"));
  });
  it("ayar belgesi yoksa Premium verilmez (güvenli varsayılan)", async () => {
    await seed(e, async (db) => { await deleteDoc(doc(db, "admin_settings", "public")); });
    await assertFails(hintsQ("u2"));
    await assertSucceeds(hintsQ("u1"));   // gerçek entitlement hâlâ geçerli
  });
  it("kullanıcı dev bayrağını açamaz", async () => {
    await e.clearFirestore(); await seedWorld(e, { environment: "development" });
    await assertFails(updateDoc(doc(registered(e, "u2"), "admin_settings", "public"), { premiumDevMode: true }));
    await assertFails(updateDoc(doc(registered(e, "u2", { admin: true }), "admin_settings", "public"), { premiumDevMode: true }));
  });
});

describe("Premium kapılı veriler: ziyaretçi, ipucu, oyun", () => {
  const visit = (o: Record<string, unknown> = {}) => ({ profileUid: "u1", visitorSession: "v1", dayKey: 20260101, firstAt: ts(), lastAt: ts(), count: 1, deviceCat: "mobile", osCat: "ios", browserCat: "safari", screenCat: "small", source: "direct", trust: "client_reported", ...o });
  beforeEach(async () => {
    await seed(e, async (db) => {
      await setDoc(doc(db, "visits", "v1_u1_20260101"), visit());
      await setDoc(doc(db, "visits", "v2_u2_20260101"), visit({ profileUid: "u2", visitorSession: "v2" }));
    });
  });
  it("Premium sahip kendi ziyaretlerini sorgular; Premium olmayan sorgulayamaz", async () => {
    await assertSucceeds(getDocs(query(collection(registered(e, "u1"), "visits"), where("profileUid", "==", "u1"))));
    await assertFails(getDocs(query(collection(registered(e, "u2"), "visits"), where("profileUid", "==", "u2"))));
  });
  it("Premium kullanıcı başkasının ziyaretlerini okuyamaz", async () => {
    await assertFails(getDocs(query(collection(registered(e, "u1"), "visits"), where("profileUid", "==", "u2"))));
    await assertFails(getDoc(doc(registered(e, "u1"), "visits", "v2_u2_20260101")));
  });
  it("ziyaretçi kendi ziyaret kaydını okuyamaz; admin okur", async () => {
    await assertFails(getDoc(doc(anon(e, "v1"), "visits", "v1_u1_20260101")));
    await assertSucceeds(getDoc(doc(admin(e), "visits", "v1_u1_20260101")));
  });
  it("Premium oyun yalnızca Premium kullanıcıya açılır", async () => {
    await seed(e, async (db) => {
      await setDoc(doc(db, "games", "g_free"), { slug: "g_free", kind: "game", titleTr: "A", titleEn: "A", tier: "free", enabled: true, order: 1, questions: [], updatedAt: ts(), auditId: "s" });
      await setDoc(doc(db, "games", "g_prem"), { slug: "g_prem", kind: "pack", titleTr: "B", titleEn: "B", tier: "premium", enabled: true, order: 2, questions: ["q"], updatedAt: ts(), auditId: "s" });
    });
    await assertSucceeds(getDoc(doc(registered(e, "u2"), "games", "g_free")));
    await assertFails(getDoc(doc(registered(e, "u2"), "games", "g_prem")));
    await assertSucceeds(getDoc(doc(registered(e, "u1"), "games", "g_prem")));
    // Kural 'enabled == true' koşulunu içerdiği için sorgu bu filtreyi de TAŞIMALIDIR (aksi hâlde Firestore listeyi reddeder).
    const q = (uid: string, tier: string) => getDocs(query(collection(registered(e, uid), "games"), where("enabled", "==", true), where("tier", "==", tier)));
    await assertSucceeds(q("u1", "premium"));
    await assertFails(q("u2", "premium"));
    await assertSucceeds(q("u2", "free"));
    await assertFails(getDocs(query(collection(registered(e, "u2"), "games"), where("tier", "==", "free"))));   // enabled filtresi eksik → reddedilir
  });
});

describe("Super Admin: tüm Premium özellikler otomatik açık (admin_allowlist)", () => {
  it("admin entitlement'ı olmadan Premium tema yazabilir; normal kullanıcı yazamaz", async () => {
    await seed(e, async (db) => { const { seedUser } = await import("./helpers"); await seedUser(db, "admin1", "yonetici"); });
    await assertSucceeds(updateDoc(doc(admin(e), "profiles", "admin1"), { themeId: "p_aurora", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(registered(e, "u2"), "profiles", "u2"), { themeId: "p_aurora", updatedAt: serverTimestamp() }));
  });
  it("admin_allowlist'te olmayan hesap kendini admin yapamaz (belge yazılamaz) ve Premium temaya erişemez", async () => {
    await assertFails(setDoc(doc(registered(e, "u2"), "admin_allowlist", "u2"), { addedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(registered(e, "u2", { admin: true }), "profiles", "u2"), { themeId: "p_ember", updatedAt: serverTimestamp() }));
  });
});
