import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { admin, adminStale, anon, auditedBatch, closeEnv, getEnv, registered, seedWorld, serverTimestamp, unauth, writeBatch } from "./helpers";

let e: RulesTestEnvironment;
beforeAll(async () => { e = await getEnv(); });
afterAll(closeEnv);
beforeEach(async () => { await e.clearFirestore(); await seedWorld(e); });

const FAKE = { admin: true, isAdmin: true, role: "admin", superadmin: true, isPremium: true, premium: true };

describe("admin_allowlist", () => {
  it("admin kendi kaydını okuyabilir", async () => { await assertSucceeds(getDoc(doc(admin(e), "admin_allowlist", "admin1"))); });
  it("normal kullanıcı admin kaydını okuyamaz", async () => { await assertFails(getDoc(doc(registered(e, "u2"), "admin_allowlist", "admin1"))); });
  it("liste alınamaz (admin dahil)", async () => { await assertFails(getDocs(collection(admin(e), "admin_allowlist"))); });
  it("kimse yazamaz: kullanıcı kendini ekleyemez", async () => { await assertFails(setDoc(doc(registered(e, "u2"), "admin_allowlist", "u2"), { addedAt: serverTimestamp() })); });
  it("kimse yazamaz: admin bile (yalnızca Console)", async () => {
    await assertFails(setDoc(doc(admin(e), "admin_allowlist", "u2"), { addedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(admin(e), "admin_allowlist", "admin1")));
  });
  it("sahte admin claim'i allowlist'e yazdıramaz", async () => { await assertFails(setDoc(doc(registered(e, "u2", FAKE), "admin_allowlist", "u2"), { addedAt: serverTimestamp() })); });
  it("anonim ve girişsiz okuyamaz", async () => {
    await assertFails(getDoc(doc(anon(e, "x"), "admin_allowlist", "admin1")));
    await assertFails(getDoc(doc(unauth(e), "admin_allowlist", "admin1")));
  });
});

describe("sahte admin claim'i (admin:true, role:admin...) yetki VERMEZ", () => {
  const fake = () => registered(e, "u2", FAKE);
  it("audit loglarını okuyamaz/yazamaz", async () => {
    await assertFails(getDocs(collection(fake(), "admin_audit_logs")));
    await assertFails(setDoc(doc(fake(), "admin_audit_logs", "a1"), { adminUid: "u2", action: "admin_login", targetPath: "x", result: "success", at: serverTimestamp() }));
  });
  it("özel admin ayarlarını okuyamaz, ayarları değiştiremez", async () => {
    await assertFails(getDoc(doc(fake(), "admin_settings", "moderation")));
    await assertFails(updateDoc(doc(fake(), "admin_settings", "public"), { premiumDevMode: true }));
  });
  it("kullanıcı listesini okuyamaz, başkasının durumunu değiştiremez", async () => {
    await assertFails(getDocs(collection(fake(), "users")));
    await assertFails(updateDoc(doc(fake(), "users", "u1"), { status: "banned" }));
  });
  it("kendine Premium veremez", async () => {
    await assertFails(setDoc(doc(fake(), "premium_entitlements", "u2"), {
      active: true, source: "admin", plan: "premium", grantedAt: serverTimestamp(), expiresAt: null, updatedAt: serverTimestamp(), auditId: "z",
    }));
  });
  it("mesajları okuyamaz", async () => { await assertFails(getDocs(collection(fake(), "messages"))); });
  it("admin kapsamlı toplulaştırma yazamaz", async () => {
    await assertFails(setDoc(doc(fake(), "analytics_daily", "global_20260101"), { scope: "global", dayKey: 20260101, computedAt: serverTimestamp(), computedBy: "u2", trust: "client_derived" }));
  });
});

describe("admin_audit_logs", () => {
  const entry = (o: Record<string, unknown> = {}) => ({ adminUid: "admin1", action: "admin_login", targetPath: "session", result: "success", at: serverTimestamp(), ...o });
  it("admin kayıt ekleyebilir ve okuyabilir", async () => {
    await assertSucceeds(setDoc(doc(admin(e), "admin_audit_logs", "a1"), entry()));
    await assertSucceeds(getDoc(doc(admin(e), "admin_audit_logs", "a1")));
    await assertSucceeds(getDocs(collection(admin(e), "admin_audit_logs")));
  });
  it("kayıt güncellenemez veya silinemez (append-only)", async () => {
    await assertSucceeds(setDoc(doc(admin(e), "admin_audit_logs", "a1"), entry()));
    await assertFails(updateDoc(doc(admin(e), "admin_audit_logs", "a1"), { result: "error" }));
    await assertFails(deleteDoc(doc(admin(e), "admin_audit_logs", "a1")));
  });
  it("başka admin adına kayıt yazılamaz", async () => { await assertFails(setDoc(doc(admin(e), "admin_audit_logs", "a1"), entry({ adminUid: "baska" }))); });
  it("sahte zaman damgası reddedilir", async () => { await assertFails(setDoc(doc(admin(e), "admin_audit_logs", "a1"), entry({ at: new Date(2020, 1, 1) }))); });
  it("bilinmeyen eylem ve fazla alan reddedilir", async () => {
    await assertFails(setDoc(doc(admin(e), "admin_audit_logs", "a1"), entry({ action: "rm_rf" })));
    await assertFails(setDoc(doc(admin(e), "admin_audit_logs", "a2"), entry({ extra: 1 })));
  });
  it("admin olmayan okuyamaz/yazamaz", async () => {
    await assertFails(setDoc(doc(registered(e, "u2"), "admin_audit_logs", "a1"), entry({ adminUid: "u2" })));
    await assertFails(getDocs(collection(registered(e, "u2"), "admin_audit_logs")));
    await assertFails(getDocs(collection(unauth(e), "admin_audit_logs")));
  });
});

describe("audit log olmadan kritik işlem YAPILAMAZ", () => {
  const status = (s: string, id: string) => ({ status: s, statusReason: "test", auditId: id });
  it("audit'li batch ile kullanıcı askıya alınabilir", async () => {
    await assertSucceeds(auditedBatch(admin(e), { target: "users/u2", writes: (b, id) => b.update(doc(admin(e), "users", "u2"), status("suspended", id)) }));
  });
  it("tek başına (audit kaydı olmadan) durum değişikliği reddedilir", async () => {
    await assertFails(updateDoc(doc(admin(e), "users", "u2"), status("suspended", "yok")));
  });
  it("auditId'siz durum değişikliği reddedilir", async () => { await assertFails(updateDoc(doc(admin(e), "users", "u2"), { status: "banned" })); });
  it("eski (önceden var olan) audit kaydı yeniden kullanılamaz", async () => {
    await assertSucceeds(auditedBatch(admin(e), { target: "users/u2", auditId: "eski", writes: (b, id) => b.update(doc(admin(e), "users", "u2"), status("suspended", id)) }));
    await assertFails(updateDoc(doc(admin(e), "users", "u2"), status("banned", "eski")));
  });
  it("başka hedef için yazılmış audit kaydı geçersizdir", async () => {
    await assertFails(auditedBatch(admin(e), { target: "users/u1", writes: (b, id) => b.update(doc(admin(e), "users", "u2"), status("banned", id)) }));
  });
  it("audit kaydı batch'te yoksa (yalnızca auditId uydurulmuş) reddedilir", async () => {
    const b = writeBatch(admin(e)); b.update(doc(admin(e), "users", "u2"), status("banned", "uydurma")); await assertFails(b.commit());
  });
  it("sonradan audit yazmak işe yaramaz: işlem ayrı, audit sonra", async () => {
    await assertFails(updateDoc(doc(admin(e), "users", "u2"), status("banned", "sonradan")));
    await assertSucceeds(setDoc(doc(admin(e), "admin_audit_logs", "sonradan"), { adminUid: "admin1", action: "user_status_change", targetPath: "users/u2", result: "success", at: serverTimestamp() }));
    await assertFails(updateDoc(doc(admin(e), "users", "u2"), status("banned", "sonradan")));
  });
  it("yeniden kimlik doğrulaması eski admin kritik işlem yapamaz", async () => {
    await assertFails(auditedBatch(adminStale(e), { target: "users/u2", writes: (b, id) => b.update(doc(adminStale(e), "users", "u2"), status("banned", id)) }));
  });
  it("admin 'frozen' durumunu (yalnızca kullanıcı) ya da geçersiz durumu veremez", async () => {
    await assertFails(auditedBatch(admin(e), { target: "users/u2", writes: (b, id) => b.update(doc(admin(e), "users", "u2"), status("frozen", id)) }));
    await assertFails(auditedBatch(admin(e), { target: "users/u2", writes: (b, id) => b.update(doc(admin(e), "users", "u2"), status("god", id)) }));
  });
  it("admin kullanıcı belgesinde durum dışı alan değiştiremez (ör. kullanıcı adı)", async () => {
    await assertFails(auditedBatch(admin(e), { target: "users/u2", writes: (b, id) => b.update(doc(admin(e), "users", "u2"), { ...status("banned", id), username: "hacked", usernameLower: "hacked" }) }));
  });
  it("admin olmayan kullanıcı audit kaydıyla bile başkasını yasaklayamaz", async () => {
    const u = registered(e, "u2");
    await assertFails(auditedBatch(u, { adminUid: "u2", target: "users/u1", writes: (b, id) => b.update(doc(u, "users", "u1"), status("banned", id)) }));
  });
  it("kullanıcı kendi hesabını 'suspended' veya 'banned' yapamaz", async () => {
    await assertFails(updateDoc(doc(registered(e, "u2"), "users", "u2"), { status: "suspended" }));
  });
  it("askıya alınan hesabı admin yeniden etkinleştirebilir", async () => {
    await assertSucceeds(auditedBatch(admin(e), { target: "users/u3", writes: (b, id) => b.update(doc(admin(e), "users", "u3"), status("active", id)) }));
  });
  it("sistemden silme = status 'deleted' (audit'li); belge fiziksel silinemez", async () => {
    await assertSucceeds(auditedBatch(admin(e), { target: "users/u2", writes: (b, id) => b.update(doc(admin(e), "users", "u2"), status("deleted", id)) }));
    await assertFails(deleteDoc(doc(admin(e), "users", "u1")));
  });
});

describe("admin_settings", () => {
  const upd = (b: ReturnType<typeof writeBatch>, db: ReturnType<typeof admin>, id: string, o: Record<string, unknown>) =>
    b.update(doc(db, "admin_settings", "public"), { premiumDevMode: false, maintenance: false, environment: "production", updatedAt: serverTimestamp(), auditId: id, ...o });
  it("her giriş yapmış oturum 'public' ayarı okuyabilir; girişsiz okuyamaz", async () => {
    await assertSucceeds(getDoc(doc(registered(e, "u2"), "admin_settings", "public")));
    await assertSucceeds(getDoc(doc(anon(e, "x"), "admin_settings", "public")));
    await assertFails(getDoc(doc(unauth(e), "admin_settings", "public")));
  });
  it("özel ayar belgelerini yalnızca admin okur", async () => {
    await assertSucceeds(getDoc(doc(admin(e), "admin_settings", "moderation")));
    await assertFails(getDoc(doc(registered(e, "u2"), "admin_settings", "moderation")));
  });
  it("kullanıcı public ayarı yazamaz (geliştirme bayrağı dahil)", async () => {
    await assertFails(updateDoc(doc(registered(e, "u2"), "admin_settings", "public"), { premiumDevMode: true }));
    await assertFails(setDoc(doc(registered(e, "u2"), "admin_settings", "yeni"), { a: 1 }));
  });
  it("üretim ortamında dev Premium bayrağı AÇILAMAZ (admin dahil)", async () => {
    await assertFails(auditedBatch(admin(e), { target: "admin_settings/public", action: "settings_update", writes: (b, id) => upd(b, admin(e), id, { premiumDevMode: true }) }));
  });
  it("environment alanı istemciden 'development'a çevrilemez", async () => {
    await assertFails(auditedBatch(admin(e), { target: "admin_settings/public", action: "settings_update", writes: (b, id) => upd(b, admin(e), id, { environment: "development", premiumDevMode: true }) }));
  });
  it("bakım modu audit + yeniden kimlik doğrulama ile değişir; audit'siz ve bayat oturumla değişmez", async () => {
    await assertSucceeds(auditedBatch(admin(e), { target: "admin_settings/public", action: "settings_update", writes: (b, id) => upd(b, admin(e), id, { maintenance: true }) }));
    await assertFails(updateDoc(doc(admin(e), "admin_settings", "public"), { maintenance: false, updatedAt: serverTimestamp(), auditId: "yok", premiumDevMode: false, environment: "production" }));
    await assertFails(auditedBatch(adminStale(e), { target: "admin_settings/public", action: "settings_update", writes: (b, id) => upd(b, adminStale(e), id, { maintenance: false }) }));
  });
  it("'public' belgesi yoksa admin yalnızca production + dev kapalı olarak, audit'li oluşturabilir", async () => {
    await e.withSecurityRulesDisabled(async (c) => { await deleteDoc(doc(c.firestore(), "admin_settings", "public")); });
    const mk = (db: ReturnType<typeof admin>, id: string, o: Record<string, unknown>) => (b: ReturnType<typeof writeBatch>) =>
      b.set(doc(db, "admin_settings", "public"), { premiumDevMode: false, maintenance: false, environment: "production", registrationsOpen: true, updatedAt: serverTimestamp(), auditId: id, ...o });
    await assertFails(auditedBatch(admin(e), { target: "admin_settings/public", action: "settings_update", writes: (b, id) => mk(admin(e), id, { environment: "development" })(b) }));
    await assertFails(auditedBatch(admin(e), { target: "admin_settings/public", action: "settings_update", writes: (b, id) => mk(admin(e), id, { premiumDevMode: true })(b) }));
    await assertFails(auditedBatch(admin(e), { target: "admin_settings/public", action: "settings_update", writes: (b, id) => mk(admin(e), id, { rol: "x" })(b) }));
    await assertFails(setDoc(doc(registered(e, "u2"), "admin_settings", "public"), { premiumDevMode: false, maintenance: false, environment: "production", updatedAt: serverTimestamp(), auditId: "x" }));
    await assertSucceeds(auditedBatch(admin(e), { target: "admin_settings/public", action: "settings_update", writes: (b, id) => mk(admin(e), id, {})(b) }));
  });
  it("ayar belgesi diğer adlarla oluşturulamaz, hiçbir ayar silinemez", async () => {
    await assertFails(setDoc(doc(admin(e), "admin_settings", "yeni"), { updatedAt: serverTimestamp(), auditId: "x" }));
    await assertFails(deleteDoc(doc(admin(e), "admin_settings", "public")));
  });
  it("geliştirme ortamında dev bayrağı admin tarafından audit'li açılabilir", async () => {
    await e.clearFirestore(); await seedWorld(e, { environment: "development" });
    await assertSucceeds(auditedBatch(admin(e), { target: "admin_settings/public", action: "premium_dev_mode", writes: (b, id) => upd(b, admin(e), id, { environment: "development", premiumDevMode: true }) }));
  });
});
