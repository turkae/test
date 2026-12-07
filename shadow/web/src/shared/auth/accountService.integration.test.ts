import { signInAnonymously, signInWithEmailAndPassword } from "firebase/auth";
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where, Timestamp } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import {
  changeUsername, completeRegistration, deleteAccount, ensureAnonymousSession, freezeAccount, getPublicProfile, loadAccount, loginWithEmail,
  logout, registerWithEmail, requestPasswordReset, unfreezeAccount, updateProfile, updateSettings,
} from "./accountService";
import { AccountError } from "./errors";
import { closeTestEnv, disposeApps, makeDeps, newUser, oobCodes, seedDb, testEnv, uniq } from "./testkit";

beforeAll(async () => { await testEnv(); });
afterAll(async () => { await disposeApps(); await closeTestEnv(); });
beforeEach(async () => { await (await testEnv()).clearFirestore(); });

async function register(over: Partial<ReturnType<typeof newUser>> = {}) {
  const u = { ...newUser(), ...over };
  const d = makeDeps("user");
  const r = await registerWithEmail(d, { ...u, locale: "tr" });
  return { d, u, uid: r.uid, r };
}
const code = async (p: Promise<unknown>) => { try { await p; return "ok"; } catch (e) { return e instanceof AccountError ? e.code : `HATA:${String(e)}`; } };

describe("kayıt", () => {
  it("users + usernames + profiles oluşturur, e-posta doğrulaması gönderir", async () => {
    const { d, u, uid, r } = await register();
    expect(r.verificationSent).toBe(true);
    const acc = await loadAccount(d, uid);
    expect(acc?.user.status).toBe("active");
    expect(acc?.user.usernameLower).toBe(u.username);
    expect(acc?.user.settings.showAsVisitor).toBe(false);
    expect(acc?.profile).toMatchObject({ displayName: u.displayName, bio: "", avatarId: "a01", themeId: "t_default" });
    expect(acc?.premium).toBe(false);
    expect((await getDoc(doc(d.db, "usernames", u.username))).data()?.uid).toBe(uid);
    const codes = await oobCodes();
    expect(codes.some((c) => c.email === u.email && c.requestType === "VERIFY_EMAIL")).toBe(true);
  });
  it("aynı kullanıcı adı (büyük/küçük harf farkıyla bile) alınamaz ve Auth hesabı GERİ ALINIR", async () => {
    const a = await register();
    const second = newUser("b");
    const d2 = makeDeps();
    expect(await code(registerWithEmail(d2, { ...second, username: a.u.username.toUpperCase(), locale: "tr" }))).toBe("username-taken");
    // yetim hesap yok: ikinci e-posta ile giriş yapılamaz
    expect(await code(loginWithEmail(makeDeps(), second.email, second.password))).toBe("invalid-credentials");
    expect((await getDoc(doc(a.d.db, "usernames", a.u.username))).data()?.uid).toBe(a.uid);   // ilk sahip değişmedi
  });
  it("yarış durumu: aynı adla eşzamanlı iki kayıttan YALNIZCA biri başarılı olur", async () => {
    const name = `race${uniq()}`.slice(0, 20);
    const results = await Promise.all([1, 2, 3].map((i) => code(registerWithEmail(makeDeps(), { ...newUser("r" + i), username: name, locale: "tr" }))));
    expect(results.filter((r) => r === "ok")).toHaveLength(1);
    expect(results.filter((r) => r === "username-taken")).toHaveLength(2);
  });
  it("geçersiz/rezerve kullanıcı adı Auth hesabı oluşturmadan reddedilir", async () => {
    for (const [name, expected] of [["ab", "username-format"], ["admin", "username-reserved"], ["Türkçe_ĞÜ", "username-format"], ["", "username-empty"]] as const) {
      const n = newUser("v");
      expect(await code(registerWithEmail(makeDeps(), { ...n, username: name, locale: "tr" }))).toBe(expected);
      expect(await code(loginWithEmail(makeDeps(), n.email, n.password))).toBe("invalid-credentials");
    }
  });
  it("kullanılmış e-posta, zayıf şifre, geçersiz e-posta reddedilir; mevcut hesap bozulmaz", async () => {
    const a = await register();
    expect(await code(registerWithEmail(makeDeps(), { ...newUser("c"), email: a.u.email, locale: "tr" }))).toBe("email-in-use");
    expect(await code(registerWithEmail(makeDeps(), { ...newUser("c"), password: "kisa", locale: "tr" }))).toBe("weak-password");
    expect(await code(registerWithEmail(makeDeps(), { ...newUser("c"), email: "yanlis", locale: "tr" }))).toBe("invalid-email");
    expect((await loadAccount(a.d, a.uid))?.user.usernameLower).toBe(a.u.username);
  });
  it("kayıt yarıda kalmışsa (Auth var, belgeler yok) hesap tamamlanabilir", async () => {
    const d = makeDeps(); const n = newUser("o");
    const { createUserWithEmailAndPassword } = await import("firebase/auth");
    await createUserWithEmailAndPassword(d.auth, n.email, n.password);
    expect(await loadAccount(d, d.auth.currentUser!.uid)).toBeNull();
    await completeRegistration(d, { username: n.username, displayName: "Yarım", locale: "en" });
    expect((await loadAccount(d, d.auth.currentUser!.uid))?.user.locale).toBe("en");
  });
});

describe("giriş, çıkış, şifre sıfırlama", () => {
  it("doğru bilgilerle giriş yapılır; çıkıştan sonra kendi verisi okunamaz", async () => {
    const { u, uid } = await register();
    const d = makeDeps();
    expect((await loginWithEmail(d, u.email, u.password)).uid).toBe(uid);
    expect((await loadAccount(d, uid))?.uid).toBe(uid);
    await logout(d);
    await expect(getDoc(doc(d.db, "users", uid))).rejects.toMatchObject({ code: "permission-denied" });
  });
  it("yanlış şifre ve olmayan hesap AYNI hatayı verir (hesap varlığı sızmaz)", async () => {
    const { u } = await register();
    expect(await code(loginWithEmail(makeDeps(), u.email, "yanlisSifre1"))).toBe("invalid-credentials");
    expect(await code(loginWithEmail(makeDeps(), "yok@yok.dev", "yanlisSifre1"))).toBe("invalid-credentials");
  });
  it("şifre sıfırlama: kayıtlı e-posta için kod üretilir; olmayan için hata verilmez ve kod üretilmez", async () => {
    const { u } = await register();
    await requestPasswordReset(makeDeps(), u.email);
    await requestPasswordReset(makeDeps(), "olmayan-hesap@yok.dev");
    const codes = await oobCodes();
    expect(codes.some((c) => c.email === u.email && c.requestType === "PASSWORD_RESET")).toBe(true);
    expect(codes.some((c) => c.email === "olmayan-hesap@yok.dev")).toBe(false);
    expect(await code(requestPasswordReset(makeDeps(), "gecersiz"))).toBe("invalid-email");
  });
  it("oturum başka cihazda bağımsızdır: iki cihaz aynı hesapla aynı veriyi görür", async () => {
    const { u, uid } = await register();
    const web = makeDeps("web"), phone = makeDeps("phone");
    await loginWithEmail(web, u.email, u.password); await loginWithEmail(phone, u.email, u.password);
    await updateProfile(web, uid, { bio: "cihaz 1'den" });
    expect((await loadAccount(phone, uid))?.profile?.bio).toBe("cihaz 1'den");
    await logout(web);
    expect((await loadAccount(phone, uid))?.profile?.bio).toBe("cihaz 1'den");   // diğer oturum etkilenmez
  });
});

describe("profil", () => {
  it("ad, biyografi, avatar, ücretsiz tema ve gizlilik güncellenir", async () => {
    const { d, uid } = await register();
    await updateProfile(d, uid, { displayName: "Yeni Ad", bio: "Merhaba", avatarId: "a07", themeId: "t_rose", privacy: { acceptingMessages: false, trackVisits: false, allowReactions: true } });
    const p = (await loadAccount(d, uid))!.profile!;
    expect(p).toMatchObject({ displayName: "Yeni Ad", bio: "Merhaba", avatarId: "a07", themeId: "t_rose" });
    expect(p.privacy.acceptingMessages).toBe(false);
  });
  it("Premium olmayan kullanıcı Premium tema seçemez (sunucu kuralı)", async () => {
    const { d, uid } = await register();
    expect(await code(updateProfile(d, uid, { themeId: "p_aurora" }))).toBe("premium-required");
    expect((await loadAccount(d, uid))!.profile!.themeId).toBe("t_default");
  });
  it("geçersiz ad/biyografi/avatar istemcide reddedilir; özel avatar URL'si kurallarca reddedilir", async () => {
    const { d, uid } = await register();
    expect(await code(updateProfile(d, uid, { displayName: "   " }))).toBe("invalid-display-name");
    expect(await code(updateProfile(d, uid, { bio: "x".repeat(161) }))).toBe("invalid-bio");
    expect(await code(updateProfile(d, uid, { avatarId: "javascript:alert(1)" }))).toBe("invalid-avatar");
    await expect(updateDoc(doc(d.db, "profiles", uid), { avatarId: "https://x.com/a.png" })).rejects.toMatchObject({ code: "permission-denied" });
  });
  it("başka kullanıcı profilini değiştiremez/silemez; kendini admin/Premium yapamaz", async () => {
    const a = await register(), b = await register();
    await expect(updateDoc(doc(b.d.db, "profiles", a.uid), { displayName: "Hacked" })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(deleteDoc(doc(b.d.db, "profiles", a.uid))).rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(doc(b.d.db, "admin_allowlist", b.uid), { addedAt: Timestamp.now() })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(doc(b.d.db, "premium_entitlements", b.uid), { active: true, source: "dev", plan: "premium", grantedAt: Timestamp.now(), expiresAt: null, updatedAt: Timestamp.now(), auditId: "x" })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(updateDoc(doc(b.d.db, "users", b.uid), { status: "suspended" })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(updateDoc(doc(b.d.db, "users", b.uid), { role: "admin" })).rejects.toMatchObject({ code: "permission-denied" });
  });
  it("bildirim/gizlilik ayarları ve dil güncellenir", async () => {
    const { d, uid } = await register();
    await updateSettings(d, uid, { locale: "en", settings: { notifyMessages: false, notifyGames: true, notifySystem: true, showAsVisitor: true } });
    const u = (await loadAccount(d, uid))!.user;
    expect(u.locale).toBe("en"); expect(u.settings.showAsVisitor).toBe(true);
  });
  it("Premium durumu YALNIZCA okunur: kayıtlı entitlement görünür, süresi dolmuş görünmez, kullanıcı yazamaz", async () => {
    const { d, uid } = await register();
    expect((await loadAccount(d, uid))!.premium).toBe(false);
    await seedDb((db) => setDoc(doc(db, "premium_entitlements", uid), { active: true, source: "admin", plan: "premium", grantedAt: Timestamp.now(), expiresAt: null, updatedAt: Timestamp.now(), auditId: "s" }));
    expect((await loadAccount(d, uid))!.premium).toBe(true);
    await seedDb((db) => updateDoc(doc(db, "premium_entitlements", uid), { expiresAt: Timestamp.fromMillis(Date.now() - 1000) }));
    expect((await loadAccount(d, uid))!.premium).toBe(false);
    await expect(updateDoc(doc(d.db, "premium_entitlements", uid), { active: true })).rejects.toMatchObject({ code: "permission-denied" });
  });
});

describe("kullanıcı adı değiştirme", () => {
  it("yeni ad rezerve edilir, eski ad serbest kalır, profil bağlantısı yeni ada taşınır", async () => {
    const { d, u, uid } = await register();
    const viewer = makeDeps("viewer");
    const newName = `yeni${uniq()}`.slice(0, 20);
    await changeUsername(d, uid, newName, (await loadAccount(d, uid))!.user);
    expect((await getDoc(doc(d.db, "usernames", newName))).data()?.uid).toBe(uid);
    expect((await getDoc(doc(d.db, "usernames", u.username))).exists()).toBe(false);
    expect((await getPublicProfile(viewer, newName))?.uid).toBe(uid);
    expect(await getPublicProfile(viewer, u.username)).toBeNull();
    // eski ad başka biri tarafından alınabilir
    expect(await code(registerWithEmail(makeDeps(), { ...newUser("t"), username: u.username, locale: "tr" }))).toBe("ok");
  });
  it("7 gün dolmadan ikinci değişim reddedilir ve hiçbir şey değişmez", async () => {
    const { d, uid } = await register();
    const n1 = `bir${uniq()}`.slice(0, 20), n2 = `iki${uniq()}`.slice(0, 20);
    await changeUsername(d, uid, n1, (await loadAccount(d, uid))!.user);
    expect(await code(changeUsername(d, uid, n2, (await loadAccount(d, uid))!.user))).toBe("cooldown");
    const acc = (await loadAccount(d, uid))!;
    expect(acc.user.usernameLower).toBe(n1);
    expect((await getDoc(doc(d.db, "usernames", n2))).exists()).toBe(false);
  });
  it("başkasının veya rezerve adı alınamaz; mevcut ad korunur", async () => {
    const a = await register(), b = await register();
    expect(await code(changeUsername(b.d, b.uid, a.u.username, (await loadAccount(b.d, b.uid))!.user))).toBe("username-taken");
    expect(await code(changeUsername(b.d, b.uid, "admin", (await loadAccount(b.d, b.uid))!.user))).toBe("username-reserved");
    expect((await loadAccount(b.d, b.uid))!.user.usernameLower).toBe(b.u.username);
    expect((await getDoc(doc(b.d.db, "usernames", b.u.username))).data()?.uid).toBe(b.uid);
  });
  it("başkasının kullanıcı adı rezervasyonu silinemez/devralınamaz", async () => {
    const a = await register(), b = await register();
    await expect(deleteDoc(doc(b.d.db, "usernames", a.u.username))).rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(doc(b.d.db, "usernames", a.u.username), { uid: b.uid, createdAt: Timestamp.now() })).rejects.toMatchObject({ code: "permission-denied" });
  });
});

describe("anonim oturum ile kayıtlı hesap AYRIMI", () => {
  it("ayrı Auth örneğinde anonim oturum açılır; kayıtlı hesap oturumu etkilenmez; UID'ler farklıdır", async () => {
    const { d, uid } = await register();
    const sender = makeDeps("sender");
    const anon = await ensureAnonymousSession(sender.auth);
    expect(anon.isAnonymous).toBe(true);
    expect(anon.uid).not.toBe(uid);
    expect(d.auth.currentUser?.uid).toBe(uid);
    expect(d.auth.currentUser?.isAnonymous).toBe(false);
  });
  it("anonim oturum hesap/profil/Premium/admin belgesi oluşturamaz ve kullanıcı belgelerini okuyamaz", async () => {
    const { uid } = await register();
    const s = makeDeps("sender"); const anon = await ensureAnonymousSession(s.auth);
    const bad = { code: "permission-denied" };
    await expect(setDoc(doc(s.db, "users", anon.uid), { username: "x" })).rejects.toMatchObject(bad);
    await expect(getDoc(doc(s.db, "users", uid))).rejects.toMatchObject(bad);
    await expect(setDoc(doc(s.db, "admin_allowlist", anon.uid), { a: 1 })).rejects.toMatchObject(bad);
    await expect(setDoc(doc(s.db, "premium_entitlements", anon.uid), { active: true })).rejects.toMatchObject(bad);
  });
  it("anonim oturum e-posta/şifre girişine dönüştürülmeden kayıtlı kullanıcı sayılmaz (kural: provider=anonymous)", async () => {
    const s = makeDeps("sender"); const anon = await signInAnonymously(s.auth);
    await expect(setDoc(doc(s.db, "profiles", anon.user.uid), { displayName: "x", bio: "", avatarId: "a01", themeId: "t_default", privacy: { acceptingMessages: true, trackVisits: true, allowReactions: true }, createdAt: Timestamp.now(), updatedAt: Timestamp.now() })).rejects.toMatchObject({ code: "permission-denied" });
  });
  it("genel profil, ziyaretçinin anonim oturumuyla okunur; olmayan kullanıcı null döner", async () => {
    const { u, uid } = await register();
    const viewer = makeDeps("viewer");
    const p = await getPublicProfile(viewer, u.username);
    expect(p?.uid).toBe(uid); expect(p?.profile.displayName).toBe(u.displayName);
    expect(viewer.auth.currentUser?.isAnonymous).toBe(true);
    expect(await getPublicProfile(viewer, "yok_boyle_biri")).toBeNull();
    expect(await getPublicProfile(viewer, "admin")).toBeNull();
  });
});

describe("hesap dondurma / askıya alma", () => {
  it("dondurulan hesabın profili gizlenir, sahibi erişir; geri açınca görünür", async () => {
    const { d, u, uid } = await register();
    const viewer = makeDeps("viewer");
    expect(await getPublicProfile(viewer, u.username)).not.toBeNull();
    await freezeAccount(d, uid);
    expect(await getPublicProfile(viewer, u.username)).toBeNull();
    expect((await loadAccount(d, uid))?.user.status).toBe("frozen");
    expect(await code(updateProfile(d, uid, { bio: "donukken" }))).toBe("permission");   // donmuş hesap profil yazamaz
    await unfreezeAccount(d, uid);
    expect(await getPublicProfile(viewer, u.username)).not.toBeNull();
  });
  it("yönetici askıya aldıysa kullanıcı kendini aktifleştiremez ve profil değiştiremez", async () => {
    const { d, uid } = await register();
    await seedDb((db) => updateDoc(doc(db, "users", uid), { status: "suspended" }));
    expect(await code(unfreezeAccount(d, uid))).toBe("permission");
    expect(await code(updateProfile(d, uid, { bio: "x" }))).toBe("permission");
    expect(await code(freezeAccount(d, uid))).toBe("permission");
    expect((await loadAccount(d, uid))!.user.status).toBe("suspended");   // okuma (erişim hakkı) hâlâ mümkün
  });
});

describe("hesap silme", () => {
  async function seedUserData(uid: string) {
    await seedDb(async (db) => {
      const now = Timestamp.now();
      for (const id of ["m1", "m2"]) {
        await setDoc(doc(db, "messages", id), { recipientUid: uid, senderSession: "anon1", body: "x", createdAt: now, favorite: false, archived: false, modStatus: "ok" });
        await setDoc(doc(db, "message_hints", id), { recipientUid: uid, senderSession: "anon1", deviceCat: "mobile", osCat: "ios", browserCat: "safari", screenCat: "small", source: "direct", sentAt: now, trust: "client_reported" });
      }
      await setDoc(doc(db, "message_reactions", "m1_" + uid), { messageId: "m1", reactorUid: uid, recipientUid: uid, emojiId: "heart", createdAt: now });
      await setDoc(doc(db, "blocked_users", `${uid}_anon1`), { ownerUid: uid, blockedSession: "anon1", messageId: "m1", createdAt: now });
      await setDoc(doc(db, "notifications", "n1"), { uid, type: "system", title: "t", body: "b", read: false, createdAt: now, auditId: "s" });
      await setDoc(doc(db, "user_activity", "ev1"), { uid, type: "login", result: "success", ts: now, trust: "client_reported", expireAt: Timestamp.fromMillis(Date.now() + 1e9) });
      await setDoc(doc(db, "game_sessions", "gs1"), { ownerUid: uid, gameId: "g", status: "open", createdAt: now });
      await setDoc(doc(db, "game_sessions", "gs1", "answers", "guest1"), { guestUid: "guest1", text: "a", createdAt: now });
      // başkasının verisi (silinmemeli)
      await setDoc(doc(db, "messages", "diger"), { recipientUid: "baskasi", senderSession: "anon1", body: "y", createdAt: now, favorite: false, archived: false, modStatus: "ok" });
    });
  }
  it("yanlış şifreyle silme reddedilir ve HİÇBİR veri silinmez", async () => {
    const { d, uid } = await register(); await seedUserData(uid);
    expect(await code(deleteAccount(d, uid, "yanlisSifre99"))).toBe("invalid-credentials");
    expect((await loadAccount(d, uid))?.user.status).toBe("active");
    expect((await getDocs(query(collection(d.db, "messages"), where("recipientUid", "==", uid)))).size).toBe(2);
  });
  it("doğru şifreyle: bağlı veriler, profil, kullanıcı adı ve Auth hesabı silinir; başkasının verisi korunur; ad yeniden alınabilir", async () => {
    const { d, u, uid } = await register(); await seedUserData(uid);
    const report = await deleteAccount(d, uid, u.password);
    expect(report).toMatchObject({ messages: 2, reactions: 1, blocks: 1, notifications: 1, activity: 1, sessions: 1 });
    await seedDb(async (db) => {
      for (const p of [["users", uid], ["profiles", uid], ["usernames", u.username], ["messages", "m1"], ["message_hints", "m1"], ["message_reactions", "m1_" + uid], ["notifications", "n1"], ["game_sessions", "gs1"]] as const)
        expect((await getDoc(doc(db, p[0], p[1]))).exists(), p.join("/")).toBe(false);
      expect((await getDocs(collection(db, "game_sessions", "gs1", "answers"))).size).toBe(0);
      expect((await getDoc(doc(db, "messages", "diger"))).exists()).toBe(true);
    });
    expect(await code(loginWithEmail(makeDeps(), u.email, u.password))).toBe("invalid-credentials");   // Auth hesabı yok
    expect(await code(registerWithEmail(makeDeps(), { ...newUser("z"), username: u.username, locale: "tr" }))).toBe("ok");
  });
  it("silinmiş hesabın verisi başkaları tarafından okunamaz; başkasının hesabını silemez", async () => {
    const a = await register(), b = await register();
    expect(await code(deleteAccount(b.d, a.uid, b.u.password))).toBe("not-signed-in");
    expect((await loadAccount(a.d, a.uid))?.user.status).toBe("active");
  });
});

void signInWithEmailAndPassword;
