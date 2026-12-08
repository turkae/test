import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, setDoc, updateDoc, Timestamp } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { admin, anon, baseSettings, basePrivacy, closeEnv, DAY, getEnv, registered, seed, seedUser, seedWorld, serverTimestamp, unauth, writeBatch } from "./helpers";

let e: RulesTestEnvironment;
beforeAll(async () => { e = await getEnv(); });
afterAll(closeEnv);
beforeEach(async () => { await e.clearFirestore(); await seedWorld(e); });

const userDoc = (name: string, o: Record<string, unknown> = {}) => ({
  username: name, usernameLower: name.toLowerCase(), createdAt: serverTimestamp(), lastActiveAt: serverTimestamp(), status: "active",
  locale: "tr", settings: baseSettings, consent: { privacyVersion: "1.0", at: serverTimestamp() }, usernameChangedAt: null, ...o,
});
const profileDoc = (o: Record<string, unknown> = {}) => ({
  displayName: "Yeni", bio: "", avatarId: "a03", themeId: "t_default", privacy: basePrivacy, createdAt: serverTimestamp(), updatedAt: serverTimestamp(), ...o,
});
function register(db: ReturnType<typeof registered>, uid: string, name: string, o: { user?: Record<string, unknown>; profile?: Record<string, unknown> | null; un?: Record<string, unknown> | null; unName?: string } = {}) {
  const b = writeBatch(db);
  b.set(doc(db, "users", uid), userDoc(name, o.user));
  if (o.profile !== null) b.set(doc(db, "profiles", uid), profileDoc(o.profile ?? {}));
  if (o.un !== null) b.set(doc(db, "usernames", o.unName ?? name.toLowerCase()), { uid, createdAt: serverTimestamp(), ...o.un });
  return b.commit();
}

describe("kayıt (users + usernames + profiles aynı batch)", () => {
  it("kayıtlı kullanıcı geçerli kayıt yapabilir", async () => { await assertSucceeds(register(registered(e, "n1"), "n1", "Yeni_Kullanici".toLowerCase())); });
  it("büyük harfli kullanıcı adı: username orijinal, usernameLower küçük olmalı", async () => {
    const db = registered(e, "n1");
    await assertSucceeds(register(db, "n1", "NewUser", { unName: "newuser" }));
  });
  it("anonim oturum kayıt yapamaz", async () => { await assertFails(register(anon(e, "n1") as never, "n1", "anonuser")); });
  it("girişsiz kayıt yapamaz", async () => { await assertFails(register(unauth(e) as never, "n1", "nouser")); });
  it("başkasının UID'si adına kayıt yapılamaz", async () => { await assertFails(register(registered(e, "n1"), "u9", "baskasi")); });
  it("status='suspended' / 'banned' / 'deleted' ile kayıt olunamaz", async () => {
    for (const s of ["suspended", "banned", "deleted", "frozen"]) await assertFails(register(registered(e, "n1"), "n1", "durum" + s.length, { user: { status: s } }));
  });
  it("rıza (consent) yoksa kayıt reddedilir", async () => {
    const db = registered(e, "n1"); const b = writeBatch(db);
    const { consent: _c, ...noConsent } = userDoc("rizasiz"); void _c;
    b.set(doc(db, "users", "n1"), noConsent); b.set(doc(db, "profiles", "n1"), profileDoc()); b.set(doc(db, "usernames", "rizasiz"), { uid: "n1", createdAt: serverTimestamp() });
    await assertFails(b.commit());
  });
  it("kullanıcı adı alınmışsa kayıt reddedilir", async () => { await assertFails(register(registered(e, "n1"), "n1", "alice")); });
  it("kullanıcı adı büyük/küçük harf farkıyla alınamaz", async () => { await assertFails(register(registered(e, "n1"), "n1", "Alice", { unName: "alice" })); });
  it("rezerve ve biçimi bozuk kullanıcı adları reddedilir", async () => {
    for (const n of ["admin", "shadow", "ab", "bu_cok_uzun_bir_kullanici_adi_x", "bosluk var", "tr-ĞÜ", "a.b"]) await assertFails(register(registered(e, "n1"), "n1", n, { unName: n.toLowerCase() }));
  });
  it("usernames belgesi başka UID'ye işaret ederse reddedilir", async () => { await assertFails(register(registered(e, "n1"), "n1", "yeniad", { un: { uid: "u2" } })); });
  it("usernames belgesi olmadan veya profil olmadan kayıt reddedilir", async () => {
    await assertFails(register(registered(e, "n1"), "n1", "yeniad", { un: null }));
    await assertFails(register(registered(e, "n1"), "n1", "yeniad", { profile: null }));
  });
  it("aynı kullanıcı belgesini ikinci kez 'create' ile ezemez (update kurallarına tabi)", async () => {
    await assertFails(register(registered(e, "u1"), "u1", "alice2"));
  });
  it("zaman damgası sahte olamaz", async () => {
    await assertFails(register(registered(e, "n1"), "n1", "yeniad", { user: { createdAt: Timestamp.fromMillis(1000) } }));
  });
  it("kayıtta isPremium/role gibi ek alanlar reddedilir", async () => {
    await assertFails(register(registered(e, "n1"), "n1", "yeniad", { user: { isPremium: true } }));
    await assertFails(register(registered(e, "n1"), "n1", "yeniad2", { user: { role: "admin" } }));
  });
  it("profil: özel avatar URL'si ve premium tema reddedilir", async () => {
    await assertFails(register(registered(e, "n1"), "n1", "yeniad", { profile: { avatarId: "https://x.com/a.png" } }));
    await assertFails(register(registered(e, "n1"), "n1", "yeniad", { profile: { themeId: "p_neon" } }));
  });
});

describe("users okuma/yazma", () => {
  it("sahip kendi belgesini okur; başkası okuyamaz", async () => {
    await assertSucceeds(getDoc(doc(registered(e, "u2"), "users", "u2")));
    await assertFails(getDoc(doc(registered(e, "u2"), "users", "u1")));
    await assertFails(getDoc(doc(anon(e, "a"), "users", "u1")));
    await assertFails(getDoc(doc(unauth(e), "users", "u1")));
  });
  it("kullanıcı listesi yalnızca admin", async () => {
    await assertFails(getDocs(collection(registered(e, "u2"), "users")));
    await assertSucceeds(getDocs(collection(admin(e), "users")));
  });
  it("askıya alınmış kullanıcı kendi belgesini okuyabilir (erişim hakkı) ama değiştiremez", async () => {
    const c = registered(e, "u3");
    await assertSucceeds(getDoc(doc(c, "users", "u3")));
    await assertFails(updateDoc(doc(c, "users", "u3"), { locale: "en" }));
    await assertFails(updateDoc(doc(c, "users", "u3"), { status: "active" }));   // kendini aklayamaz
    await assertFails(deleteDoc(doc(c, "users", "u3")));                           // silerek kaçamaz
  });
  it("yasaklı kullanıcı kendini aklayamaz/silemez", async () => {
    const c = registered(e, "u5");
    await assertFails(updateDoc(doc(c, "users", "u5"), { status: "active" }));
    await assertFails(deleteDoc(doc(c, "users", "u5")));
  });
  it("sahip ayar, dil, lastActiveAt günceller", async () => {
    const c = registered(e, "u2");
    await assertSucceeds(updateDoc(doc(c, "users", "u2"), { locale: "en" }));
    await assertSucceeds(updateDoc(doc(c, "users", "u2"), { settings: { ...baseSettings, showAsVisitor: true } }));
    await assertSucceeds(updateDoc(doc(c, "users", "u2"), { lastActiveAt: serverTimestamp() }));
  });
  it("sahip active <-> frozen geçişi yapabilir; 'suspended'/'banned'/'deleted' yapamaz", async () => {
    const c = registered(e, "u2");
    await assertSucceeds(updateDoc(doc(c, "users", "u2"), { status: "frozen" }));
    await assertSucceeds(updateDoc(doc(c, "users", "u2"), { status: "active" }));
    for (const s of ["suspended", "banned", "deleted"]) await assertFails(updateDoc(doc(c, "users", "u2"), { status: s }));
  });
  it("donmuş hesap sahibi kendini etkinleştirebilir", async () => { await assertSucceeds(updateDoc(doc(registered(e, "u4"), "users", "u4"), { status: "active" })); });
  it("sahip admin alanlarını (statusReason, auditId, isPremium, role) ekleyemez", async () => {
    const c = registered(e, "u2");
    for (const f of [{ statusReason: "x" }, { auditId: "x" }, { isPremium: true }, { role: "admin" }, { admin: true }])
      await assertFails(updateDoc(doc(c, "users", "u2"), f));
  });
  it("createdAt ve consent değiştirilemez", async () => {
    const c = registered(e, "u2");
    await assertFails(updateDoc(doc(c, "users", "u2"), { createdAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(c, "users", "u2"), { consent: { privacyVersion: "9", at: serverTimestamp() } }));
  });
  it("lastActiveAt sahte zamanla yazılamaz; ayar şeması bozulamaz", async () => {
    const c = registered(e, "u2");
    await assertFails(updateDoc(doc(c, "users", "u2"), { lastActiveAt: Timestamp.fromMillis(5) }));
    await assertFails(updateDoc(doc(c, "users", "u2"), { settings: { notifyMessages: true } }));
    await assertFails(updateDoc(doc(c, "users", "u2"), { locale: "de" }));
  });
  it("başkasının belgesini değiştiremez / silemez", async () => {
    const c = registered(e, "u2");
    await assertFails(updateDoc(doc(c, "users", "u1"), { locale: "en" }));
    await assertFails(deleteDoc(doc(c, "users", "u1")));
  });
  it("sahip kendi hesabını (belgesini) silebilir", async () => { await assertSucceeds(deleteDoc(doc(registered(e, "u2"), "users", "u2"))); });
});

describe("kullanıcı adı değiştirme", () => {
  async function rename(db: ReturnType<typeof registered>, uid: string, oldName: string, newName: string, o: { skipClaim?: boolean; keepOld?: boolean } = {}) {
    const b = writeBatch(db);
    b.update(doc(db, "users", uid), { username: newName, usernameLower: newName, usernameChangedAt: serverTimestamp() });
    if (!o.skipClaim) b.set(doc(db, "usernames", newName), { uid, createdAt: serverTimestamp() });
    if (!o.keepOld) b.delete(doc(db, "usernames", oldName));
    return b.commit();
  }
  it("ilk değişim (usernameChangedAt=null) serbest", async () => { await assertSucceeds(rename(registered(e, "u2"), "u2", "bob", "bobby")); });
  it("7 gün dolmadan ikinci değişim reddedilir", async () => {
    await seed(e, (db) => updateDoc(doc(db, "users", "u2"), { usernameChangedAt: Timestamp.fromMillis(Date.now() - DAY) }));
    await assertFails(rename(registered(e, "u2"), "u2", "bob", "bobby"));
  });
  it("7 günden sonra değişim serbest", async () => {
    await seed(e, (db) => updateDoc(doc(db, "users", "u2"), { usernameChangedAt: Timestamp.fromMillis(Date.now() - 8 * DAY) }));
    await assertSucceeds(rename(registered(e, "u2"), "u2", "bob", "bobby"));
  });
  it("alınmış ada değişim reddedilir", async () => { await assertFails(rename(registered(e, "u2"), "u2", "bob", "alice")); });
  it("yeni adı usernames'e yazmadan değişim reddedilir", async () => { await assertFails(rename(registered(e, "u2"), "u2", "bob", "bobby", { skipClaim: true })); });
  it("eski ad bırakılırsa (kullanıcı artık kullanmıyorsa silinebilir; kullanıyorsa silinemez)", async () => {
    const c = registered(e, "u2");
    await assertFails(deleteDoc(doc(c, "usernames", "bob")));  // hâlâ kullanıyor
  });
  it("rezerve adlara değişim reddedilir", async () => { await assertFails(rename(registered(e, "u2"), "u2", "bob", "admin")); });
  it("askıdaki kullanıcı ad değiştiremez", async () => { await assertFails(rename(registered(e, "u3"), "u3", "carol", "carolx")); });
});

describe("email_index (kayıtta canlı e-posta kontrolü)", () => {
  const h = "a".repeat(64);
  it("girişsiz tek belge okunur; liste yok", async () => {
    await assertSucceeds(getDoc(doc(unauth(e), "email_index", h)));
    await assertFails(getDocs(collection(unauth(e), "email_index")));
    await assertFails(getDocs(collection(admin(e), "email_index")));
  });
  it("yalnızca kendi uid'iyle yazılır; kimlik 64 hex olmalı; sahibi siler", async () => {
    const c = registered(e, "u2");
    await assertSucceeds(setDoc(doc(c, "email_index", h), { uid: "u2", createdAt: serverTimestamp() }));
    await assertFails(setDoc(doc(c, "email_index", "b".repeat(64)), { uid: "u9", createdAt: serverTimestamp() }));
    await assertFails(setDoc(doc(c, "email_index", "kisa"), { uid: "u2", createdAt: serverTimestamp() }));
    await assertFails(setDoc(doc(c, "email_index", "c".repeat(64)), { uid: "u2", createdAt: serverTimestamp(), email: "x@y.z" }));
    await assertFails(setDoc(doc(unauth(e), "email_index", "d".repeat(64)), { uid: "u2", createdAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(registered(e, "u3"), "email_index", h)));
    await assertSucceeds(deleteDoc(doc(c, "email_index", h)));
  });
});

describe("usernames", () => {
  it("herkes (girişsiz dahil, kayıt sihirbazı için) tek belge okuyabilir; liste yok", async () => {
    await assertSucceeds(getDoc(doc(anon(e, "a"), "usernames", "alice")));
    await assertSucceeds(getDoc(doc(registered(e, "u2"), "usernames", "alice")));
    await assertSucceeds(getDoc(doc(unauth(e), "usernames", "alice")));
    await assertFails(getDocs(collection(registered(e, "u2"), "usernames")));
    await assertFails(getDocs(collection(admin(e), "usernames")));
  });
  it("başkasının kullanıcı adı silinemez / güncellenemez / devralınamaz", async () => {
    const c = registered(e, "u2");
    await assertFails(deleteDoc(doc(c, "usernames", "alice")));
    await assertFails(updateDoc(doc(c, "usernames", "alice"), { uid: "u2" }));
    await assertFails(setDoc(doc(c, "usernames", "alice"), { uid: "u2", createdAt: serverTimestamp() }));
  });
  it("kayıtsız hesaba usernames belgesi açılamaz (kullanıcı belgesi olmadan)", async () => {
    await assertFails(setDoc(doc(registered(e, "n9"), "usernames", "hayalet"), { uid: "n9", createdAt: serverTimestamp() }));
  });
});

describe("profiles", () => {
  it("aktif hesabın profili herkese (girişli) açık; girişsiz kapalı", async () => {
    await assertSucceeds(getDoc(doc(anon(e, "a"), "profiles", "u2")));
    await assertSucceeds(getDoc(doc(registered(e, "u1"), "profiles", "u2")));
    await assertFails(getDoc(doc(unauth(e), "profiles", "u2")));
  });
  it("donmuş/askıdaki/yasaklı hesabın profili gizlenir (sahibi ve admin görebilir)", async () => {
    for (const uid of ["u3", "u4", "u5"]) {
      await assertFails(getDoc(doc(anon(e, "a"), "profiles", uid)));
      await assertFails(getDoc(doc(registered(e, "u2"), "profiles", uid)));
      await assertSucceeds(getDoc(doc(registered(e, uid), "profiles", uid)));
      await assertSucceeds(getDoc(doc(admin(e), "profiles", uid)));
    }
  });
  it("profil listesi yalnızca admin", async () => {
    await assertFails(getDocs(collection(registered(e, "u2"), "profiles")));
    await assertSucceeds(getDocs(collection(admin(e), "profiles")));
  });
  it("sahip profilini günceller; başkası güncelleyemez/silemez", async () => {
    await assertSucceeds(updateDoc(doc(registered(e, "u2"), "profiles", "u2"), { displayName: "Bobby", bio: "selam", avatarId: "a07", updatedAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(registered(e, "u1"), "profiles", "u2"), { displayName: "Hacked", updatedAt: serverTimestamp() }));
    await assertFails(deleteDoc(doc(registered(e, "u1"), "profiles", "u2")));
    await assertFails(updateDoc(doc(anon(e, "a"), "profiles", "u2"), { displayName: "Hacked", updatedAt: serverTimestamp() }));
  });
  it("gizlilik ayarları sahibi tarafından değişir", async () => {
    await assertSucceeds(updateDoc(doc(registered(e, "u2"), "profiles", "u2"), { privacy: { ...basePrivacy, acceptingMessages: false }, updatedAt: serverTimestamp() }));
  });
  it("galeriden profil resmi: küçük JPEG data URL kabul, başka biçim/aşırı büyük reddedilir", async () => {
    const d = doc(registered(e, "u2"), "profiles", "u2"); const ut = () => serverTimestamp();
    await assertSucceeds(updateDoc(d, { photo: "data:image/jpeg;base64," + "A".repeat(20000), updatedAt: ut() }));
    await assertFails(updateDoc(d, { photo: "data:image/svg+xml;base64,AAAA", updatedAt: ut() }));
    await assertFails(updateDoc(d, { photo: "https://x.com/a.jpg", updatedAt: ut() }));
    await assertFails(updateDoc(d, { photo: "data:image/jpeg;base64," + "A".repeat(61000), updatedAt: ut() }));
  });
  it("kart başlık işareti: ≤12 karakter (boş = gizli) kabul, uzun / metin dışı reddedilir", async () => {
    const d = doc(registered(e, "u2"), "profiles", "u2"); const ut = () => serverTimestamp();
    await assertSucceeds(updateDoc(d, { mark: "BENİM", updatedAt: ut() }));
    await assertSucceeds(updateDoc(d, { mark: "", updatedAt: ut() }));
    await assertFails(updateDoc(d, { mark: "x".repeat(13), updatedAt: ut() }));
    await assertFails(updateDoc(d, { mark: 5, updatedAt: ut() }));
  });
  it("geçersiz avatar / uzun bio / boş ad / ek alan reddedilir", async () => {
    const c = registered(e, "u2"); const d = doc(c, "profiles", "u2"); const ut = () => serverTimestamp();
    await assertFails(updateDoc(d, { avatarId: "javascript:1", updatedAt: ut() }));
    await assertFails(updateDoc(d, { bio: "x".repeat(161), updatedAt: ut() }));
    await assertFails(updateDoc(d, { displayName: "  ", updatedAt: ut() }));
    await assertFails(updateDoc(d, { isVerified: true, updatedAt: ut() }));
    await assertFails(updateDoc(d, { createdAt: ut(), updatedAt: ut() }));
  });
  it("Premium olmayan kullanıcı premium tema seçemez; Premium kullanıcı seçer", async () => {
    await assertFails(updateDoc(doc(registered(e, "u2"), "profiles", "u2"), { themeId: "p_aurora", updatedAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(registered(e, "u1"), "profiles", "u1"), { themeId: "p_aurora", updatedAt: serverTimestamp() }));
  });
  it("geliştirme modunda (development + bayrak) herkes premium tema seçebilir; üretimde bayrak etkisiz", async () => {
    await e.clearFirestore(); await seedWorld(e, { devMode: true, environment: "development" });
    await assertSucceeds(updateDoc(doc(registered(e, "u2"), "profiles", "u2"), { themeId: "p_aurora", updatedAt: serverTimestamp() }));
    await e.clearFirestore(); await seedWorld(e, { devMode: true, environment: "production" });
    await assertFails(updateDoc(doc(registered(e, "u2"), "profiles", "u2"), { themeId: "p_aurora", updatedAt: serverTimestamp() }));
  });
  it("askıdaki kullanıcı profilini güncelleyemez", async () => {
    await assertFails(updateDoc(doc(registered(e, "u3"), "profiles", "u3"), { displayName: "x", updatedAt: serverTimestamp() }));
  });
  it("admin profili audit'li moderasyonla düzeltir; audit'siz reddedilir", async () => {
    const a = admin(e); const b = writeBatch(a);
    b.set(doc(a, "admin_audit_logs", "pm1"), { adminUid: "admin1", action: "profile_moderate", targetPath: "profiles/u2", result: "success", at: serverTimestamp() });
    b.update(doc(a, "profiles", "u2"), { bio: "", auditId: "pm1" });
    await assertSucceeds(b.commit());
    await assertFails(updateDoc(doc(a, "profiles", "u2"), { bio: "x", auditId: "yok" }));
  });
  it("kullanıcı kendi profilini silebilir", async () => {
    await assertSucceeds(deleteDoc(doc(registered(e, "u2"), "profiles", "u2")));
  });
});

// seedUser kullanılmayan import uyarısını önlemek için referans
void seedUser;
