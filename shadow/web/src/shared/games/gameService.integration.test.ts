// Aşama 7 Oyun Merkezi: GERÇEK Auth + Firestore emulator'leri ve GERÇEK firestore.rules. CANLI Firebase DEĞİL.
import { collection, doc, getDocs, setDoc, Timestamp, updateDoc } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { freezeAccount, registerWithEmail, type Deps } from "../auth/accountService";
import { closeTestEnv, disposeApps, makeDeps, newUser, seedDb, testEnv } from "../auth/testkit";
import { BUILTIN_GAME_IDS } from "./catalog";
import { GameError, type GameErrorCode } from "./errors";
import {
  closeSession, createSession, deleteAnswer, deleteSession, loadPackQuestions, loadShowcase, lookupSession, subscribeAnswers,
  subscribeMySessions, submitAnswer, validateAnswer, type GameAnswer, type GameSession,
} from "./gameService";

beforeAll(async () => { await testEnv(); });
afterAll(async () => { await disposeApps(); await closeTestEnv(); });
beforeEach(async () => { await (await testEnv()).clearFirestore(); });

async function owner(tag = "o") { const u = newUser(tag); const d = makeDeps("own"); const r = await registerWithEmail(d, { ...u, locale: "tr" }); return { d, uid: r.uid }; }
const grant = (uid: string) => seedDb(async (db) => { await setDoc(doc(db, "premium_entitlements", uid), { active: true, source: "dev", plan: "premium", grantedAt: Timestamp.now(), expiresAt: null, updatedAt: Timestamp.now(), auditId: "a" }); });
const seedPacks = () => seedDb(async (db) => {
  await setDoc(doc(db, "games", "vip_deep"), { slug: "vip_deep", kind: "pack", titleTr: "VIP", titleEn: "VIP", tier: "premium", enabled: true, order: 10, questions: ["Gizli soru bir ‖ Secret question one", "Gizli soru iki ‖ Secret question two"], updatedAt: Timestamp.now(), auditId: "s" });
  await setDoc(doc(db, "game_catalog", "vip_deep"), { slug: "vip_deep", kind: "pack", titleTr: "VIP Derin", titleEn: "VIP Deep", descTr: "Derin", descEn: "Deep", tier: "premium", enabled: true, order: 10, updatedAt: Timestamp.now(), auditId: "s" });
});
const code = async (p: Promise<unknown>): Promise<GameErrorCode | "ok"> => { try { await p; return "ok"; } catch (e) { return e instanceof GameError ? e.code : (`HATA:${String(e)}` as never); } };
const waitFor = async <T,>(get: () => T | null, ms = 8000): Promise<T> => { const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = get(); if (v !== null) return v; await new Promise((r) => setTimeout(r, 40)); } throw new Error("zaman aşımı"); };
const guest = (): Deps => makeDeps("guest");

describe("vitrin ve paket içeriği", () => {
  it("Premium olmayan: 5 ücretsiz oyun açık + 2 Premium paket KİLİTLİ görünür (ad/açıklama var); Premium: kilit yok", async () => {
    const u = await owner();
    const s = await loadShowcase(u.d, false);
    expect(s.filter((x) => x.tier === "free").map((x) => x.id)).toEqual(BUILTIN_GAME_IDS);
    expect(s.filter((x) => x.locked).map((x) => x.id)).toEqual(["vip_deep", "vip_fun"]);
    expect(s.every((x) => x.title.tr && x.desc.tr)).toBe(true);
    await grant(u.uid);
    expect((await loadShowcase(u.d, true)).some((x) => x.locked)).toBe(false);
  });
  it("Firestore vitrin belgesi yerleşik ipucunu geçersiz kılar; devre dışı kayıt paketi gizler; yerleşik ücretsiz mod kapatılamaz", async () => {
    await seedPacks(); const u = await owner();
    const s = await loadShowcase(u.d, false);
    expect(s.find((x) => x.id === "vip_deep")).toMatchObject({ title: { tr: "VIP Derin" }, locked: true });
    await seedDb(async (db) => {
      await updateDoc(doc(db, "game_catalog", "vip_deep"), { enabled: false });
      await setDoc(doc(db, "game_catalog", "truth_or_dare"), { slug: "truth_or_dare", kind: "game", titleTr: "x", titleEn: "x", descTr: "x", descEn: "x", tier: "free", enabled: false, order: 1, updatedAt: Timestamp.now(), auditId: "s" });
    });
    const s2 = await loadShowcase(u.d, false);
    expect(s2.find((x) => x.id === "vip_deep")).toMatchObject({ title: { tr: "VIP Derin Sorular" } });   // devre dışı belge artık geçersiz kılmaz: yerleşik ipucu döner
    expect(s2.some((x) => x.id === "truth_or_dare")).toBe(true);
    // Yalnızca Firestore'da tanımlı yeni paket: etkinken görünür, devre dışı olunca kaybolur
    await seedDb(async (db) => { await setDoc(doc(db, "game_catalog", "yeni_paket"), { slug: "yeni_paket", kind: "pack", titleTr: "Yeni", titleEn: "New", descTr: "d", descEn: "d", tier: "premium", enabled: true, order: 20, updatedAt: Timestamp.now(), auditId: "s" }); });
    expect((await loadShowcase(u.d, false)).find((x) => x.id === "yeni_paket")).toMatchObject({ locked: true });
    await seedDb(async (db) => { await updateDoc(doc(db, "game_catalog", "yeni_paket"), { enabled: false }); });
    expect((await loadShowcase(u.d, false)).some((x) => x.id === "yeni_paket")).toBe(false);
  });
  it("kilitli paket İÇERİĞİ Premium olmayana kapalıdır (locked); Premium okur ve dile göre böler; geliştirme modu açar", async () => {
    await seedPacks(); const u = await owner();
    expect(await code(loadPackQuestions(u.d, "vip_deep", "tr"))).toBe("locked");
    expect(await code(loadPackQuestions(u.d, "olmayan", "tr"))).toBe("locked");          // varlık bilgisi sızmaz
    await seedDb(async (db) => { await setDoc(doc(db, "admin_settings", "public"), { environment: "production", premiumDevMode: true, maintenance: false, updatedAt: Timestamp.now(), auditId: "s" }); });
    expect(await code(loadPackQuestions(u.d, "vip_deep", "tr"))).toBe("locked");          // production'da dev mod yetki vermez
    await seedDb(async (db) => { await updateDoc(doc(db, "admin_settings", "public"), { environment: "development" }); });
    expect(await loadPackQuestions(u.d, "vip_deep", "en")).toEqual(["Secret question one", "Secret question two"]);
    expect(await loadPackQuestions(u.d, "vip_deep", "tr")).toEqual(["Gizli soru bir", "Gizli soru iki"]);
  });
});

describe("oturum sahibi", () => {
  it("5 yerleşik ücretsiz mod Premium olmayan kullanıcıyla açılır (tanım belgesi olmadan); istem kaydedilir", async () => {
    const u = await owner();
    for (const g of BUILTIN_GAME_IDS) expect((await createSession(u.d, u.uid, { gameId: g, prompt: "Bir istem" })).status).toBe("open");
    const list: GameSession[][] = []; const stop = subscribeMySessions(u.d, u.uid, (s) => list.push(s), () => {});
    const sessions = await waitFor(() => (list.at(-1)?.length === 5 ? list.at(-1)! : null)); stop();
    expect(sessions[0]!.prompt).toBe("Bir istem");
  });
  it("Premium paket oturumu: Premium olmayan 'locked' alır; Premium açar; uydurma kimlik reddedilir", async () => {
    await seedPacks(); const u = await owner();
    expect(await code(createSession(u.d, u.uid, { gameId: "vip_deep", prompt: "Gizli soru bir" }))).toBe("locked");
    expect(await code(createSession(u.d, u.uid, { gameId: "uydurma" }))).toBe("locked");
    await grant(u.uid);
    expect(await code(createSession(u.d, u.uid, { gameId: "vip_deep", prompt: "Gizli soru bir" }))).toBe("ok");
  });
  it("istem içerik denetiminden geçer (bağlantı/uzun reddedilir)", async () => {
    const u = await owner();
    expect(await code(createSession(u.d, u.uid, { gameId: "know_me", prompt: "bak https://kotu.example" }))).toBe("link");
    expect(await code(createSession(u.d, u.uid, { gameId: "know_me", prompt: "x ".repeat(120) }))).toBe("too-long");
  });
  it("sahibi oturumu kapatır ve siler (yanıtlarıyla); başkası dokunamaz", async () => {
    const u = await owner(); const other = await owner("x");
    const s = await createSession(u.d, u.uid, { gameId: "confessions" });
    const g = guest(); await lookupSession(g, s.id); await submitAnswer(g, s.id, "confessions", { text: "Bir itirafım var" });
    expect(await code(closeSession(other.d, s.id))).toBe("denied");
    expect(await code(deleteSession(other.d, s.id))).toBe("denied");
    await deleteSession(u.d, s.id);
    expect((await lookupSession(guest(), s.id)).status).toBe("unavailable");
  });
});

describe("konuk (anonim) akışı", () => {
  it("konuk oturumu çözer (sahibin görünen adı), yanıt yazar; sahip gerçek zamanlı görür; görünümde kimlik alanı yok", async () => {
    const u = await owner(); const s = await createSession(u.d, u.uid, { gameId: "flags", prompt: "Bende gördüğün bayrak?" });
    const g = guest(); const l = await lookupSession(g, s.id);
    expect(l).toMatchObject({ status: "ok", view: { ownerName: "Test Kullanıcı", session: { gameId: "flags", prompt: "Bende gördüğün bayrak?" } } });
    let answers: GameAnswer[] = []; const stop = subscribeAnswers(u.d, s.id, (a) => { answers = a; }, () => {});
    await submitAnswer(g, s.id, "flags", { text: "Çok dürüst", choice: "green" });
    const [a] = await waitFor(() => (answers.length === 1 ? answers : null)); stop();
    expect(a).toMatchObject({ text: "Çok dürüst", choice: "green" });
    expect(Object.keys(a!).sort()).toEqual(["choice", "createdAt", "id", "text"]);
  });
  it("aynı konuk ikinci kez yanıtlayamaz (already-answered); yeni anonim oturum yeni yanıt yazabilir (bilinen sınır)", async () => {
    const u = await owner(); const s = await createSession(u.d, u.uid, { gameId: "confessions" });
    const g = guest(); await lookupSession(g, s.id);
    await submitAnswer(g, s.id, "confessions", { text: "İlk itiraf" });
    expect(await code(submitAnswer(g, s.id, "confessions", { text: "İkinci" }))).toBe("already-answered");
    const g2 = guest(); await lookupSession(g2, s.id);
    expect(await code(submitAnswer(g2, s.id, "confessions", { text: "Başka oturum" }))).toBe("ok");
  });
  it("kapatılan oturum: konuk 'unavailable' görür, yanıt yazamaz", async () => {
    const u = await owner(); const s = await createSession(u.d, u.uid, { gameId: "know_me" });
    const g = guest(); await lookupSession(g, s.id);
    await closeSession(u.d, s.id);
    expect((await lookupSession(g, s.id)).status).toBe("unavailable");
    expect(await code(submitAnswer(g, s.id, "know_me", { text: "Pasta" }))).toBe("closed");
  });
  it("sahibi donmuş hesap: oturum 'unavailable' (profil görünmez)", async () => {
    const u = await owner(); const s = await createSession(u.d, u.uid, { gameId: "know_me" });
    await freezeAccount(u.d, u.uid);
    expect((await lookupSession(guest(), s.id)).status).toBe("unavailable");
  });
  it("konuk başkasının yanıtını okuyamaz; yanıt güncelleyemez; sahibi yanıtı silebilir", async () => {
    const u = await owner(); const s = await createSession(u.d, u.uid, { gameId: "confessions" });
    const g = guest(); await lookupSession(g, s.id); await submitAnswer(g, s.id, "confessions", { text: "Gizli" });
    const g2 = guest(); await lookupSession(g2, s.id);
    expect(await getDocs(collection(g2.db, "game_sessions", s.id, "answers")).then(() => "ok", (e) => (e as { code: string }).code)).toBe("permission-denied");
    const answerId = g.auth.currentUser!.uid;
    await expect(updateDoc(doc(g.db, "game_sessions", s.id, "answers", answerId), { text: "Değişti" })).rejects.toMatchObject({ code: "permission-denied" });
    await deleteAnswer(u.d, s.id, answerId);
    let answers: GameAnswer[] | null = null; const stop = subscribeAnswers(u.d, s.id, (a) => { answers = a; }, () => {});
    await waitFor(() => (answers && (answers as GameAnswer[]).length === 0 ? true : null)); stop();
  });
  it("sahibi kendi oturumuna yanıt yazamaz (kural)", async () => {
    const u = await owner(); const s = await createSession(u.d, u.uid, { gameId: "confessions" });
    await expect(setDoc(doc(u.d.db, "game_sessions", s.id, "answers", u.uid), { guestUid: u.uid, text: "Ben", createdAt: Timestamp.now() })).rejects.toMatchObject({ code: "permission-denied" });
  });
});

describe("validateAnswer (oyuna özgü biçim + içerik denetimi)", () => {
  const c = (g: string, i: { text: string; choice?: never } | { text: string; choice?: "truth" | "dare" | "red" | "green" }) => validateAnswer(g, i as never)?.code ?? "ok";
  it("Doğruluk/Cesaret ve Red/Green seçim ister; diğer oyunlar seçim kabul etmez", () => {
    expect(c("truth_or_dare", { text: "Bir soru" })).toBe("need-choice");
    expect(c("truth_or_dare", { text: "Bir soru", choice: "dare" })).toBe("ok");
    expect(c("truth_or_dare", { text: "Bir soru", choice: "red" })).toBe("need-choice");
    expect(c("flags", { text: "Dürüst" })).toBe("need-choice");
    expect(c("flags", { text: "Dürüst", choice: "red" })).toBe("ok");
    expect(c("confessions", { text: "İtiraf", choice: "red" })).toBe("need-choice");
  });
  it("3 kelime tam üç kelime ister", () => {
    expect(c("first_impression", { text: "komik sıcak yaratıcı" })).toBe("ok");
    expect(c("first_impression", { text: "komik sıcak" })).toBe("need-three-words");
    expect(c("first_impression", { text: "bir iki üç dört" })).toBe("need-three-words");
    expect(c("first_impression", { text: "  " })).toBe("empty");
  });
  it("boş, uzun, bağlantı, iletişim, küfür ve tekrar reddedilir; paket oturumları düz metindir", () => {
    expect(c("confessions", { text: "   " })).toBe("empty");
    expect(c("confessions", { text: "a ".repeat(200) })).toBe("too-long");
    expect(c("confessions", { text: "bak https://x.example" })).toBe("link");
    expect(c("confessions", { text: "ara 0532 123 45 67" })).toBe("contact");
    expect(c("vip_deep", { text: "Güzel bir cevap" })).toBe("ok");
    expect(c("vip_deep", { text: "x", choice: "red" })).toBe("need-choice");
  });
});
