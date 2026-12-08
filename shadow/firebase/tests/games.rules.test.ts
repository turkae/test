import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { admin, anon, auditedBatch, closeEnv, getEnv, registered, seed, seedWorld, serverTimestamp, ts, unauth } from "./helpers";

let e: RulesTestEnvironment;
beforeAll(async () => { e = await getEnv(); });
afterAll(closeEnv);
beforeEach(async () => {
  await e.clearFirestore(); await seedWorld(e);
  await seed(e, async (db) => {
    const g = (slug: string, tier: string, enabled = true) => ({ slug, kind: "game", titleTr: slug, titleEn: slug, tier, enabled, order: 1, questions: ["q1"], updatedAt: ts(), auditId: "s" });
    await setDoc(doc(db, "games", "free1"), g("free1", "free"));
    await setDoc(doc(db, "games", "prem1"), g("prem1", "premium"));
    await setDoc(doc(db, "games", "off1"), g("off1", "free", false));
  });
});

const gameDoc = (slug: string, auditId: string, o: Record<string, unknown> = {}) => ({
  slug, kind: "game", titleTr: "Başlık", titleEn: "Title", tier: "free", enabled: true, order: 3, questions: ["a", "b"], updatedAt: serverTimestamp(), auditId, ...o,
});

describe("games — oyun tanımları", () => {
  it("giriş yapmış kullanıcı ücretsiz ve etkin oyunu okur; girişsiz okuyamaz", async () => {
    await assertSucceeds(getDoc(doc(registered(e, "u2"), "games", "free1")));
    await assertSucceeds(getDoc(doc(anon(e, "a"), "games", "free1")));
    await assertFails(getDoc(doc(unauth(e), "games", "free1")));
  });
  it("devre dışı oyun kullanıcıya görünmez; admin görür", async () => {
    await assertFails(getDoc(doc(registered(e, "u2"), "games", "off1")));
    await assertSucceeds(getDoc(doc(admin(e), "games", "off1")));
  });
  it("kullanıcılar oyun tanımı yazamaz/silemez (premium oyunu ücretsize çevirme dahil)", async () => {
    await assertFails(updateDoc(doc(registered(e, "u1"), "games", "prem1"), { tier: "free" }));
    await assertFails(setDoc(doc(registered(e, "u2"), "games", "yeni"), gameDoc("yeni", "x")));
    await assertFails(deleteDoc(doc(registered(e, "u2"), "games", "free1")));
  });
  it("admin oyunu audit'li oluşturur/günceller; audit'siz, fazla soru ve silme reddedilir", async () => {
    const a = admin(e);
    await assertSucceeds(auditedBatch(a, { target: "games/yeni", action: "game_upsert", writes: (b, id) => b.set(doc(a, "games", "yeni"), gameDoc("yeni", id)) }));
    await assertSucceeds(auditedBatch(a, { target: "games/prem1", action: "game_upsert", writes: (b, id) => b.set(doc(a, "games", "prem1"), gameDoc("prem1", id, { tier: "premium", enabled: false })) }));
    await assertFails(setDoc(doc(a, "games", "x2"), gameDoc("x2", "yok")));
    await assertFails(auditedBatch(a, { target: "games/x3", action: "game_upsert", writes: (b, id) => b.set(doc(a, "games", "x3"), gameDoc("x3", id, { questions: Array(51).fill("q") })) }));
    await assertFails(deleteDoc(doc(a, "games", "free1")));
  });
});

describe("game_sessions", () => {
  const sess = (o: Record<string, unknown> = {}) => ({ ownerUid: "u2", gameId: "free1", status: "open", createdAt: serverTimestamp(), ...o });
  it("kayıtlı kullanıcı ücretsiz oyun oturumu açar", async () => { await assertSucceeds(setDoc(doc(registered(e, "u2"), "game_sessions", "s1"), sess())); });
  it("Premium olmayan kullanıcı Premium oyun oturumu AÇAMAZ; Premium kullanıcı açar", async () => {
    await assertFails(setDoc(doc(registered(e, "u2"), "game_sessions", "s1"), sess({ gameId: "prem1" })));
    await assertSucceeds(setDoc(doc(registered(e, "u1"), "game_sessions", "s2"), sess({ ownerUid: "u1", gameId: "prem1" })));
  });
  it("dev modunda (development) Premium oyun herkese açık; üretimde değil", async () => {
    await e.clearFirestore(); await seedWorld(e, { devMode: true, environment: "development" });
    await seed(e, (db) => setDoc(doc(db, "games", "prem1"), { slug: "prem1", kind: "game", titleTr: "p", titleEn: "p", tier: "premium", enabled: true, order: 1, questions: [], updatedAt: ts(), auditId: "s" }));
    await assertSucceeds(setDoc(doc(registered(e, "u2"), "game_sessions", "s1"), sess({ gameId: "prem1" })));
  });
  it("devre dışı veya olmayan oyun için oturum açılamaz", async () => {
    await assertFails(setDoc(doc(registered(e, "u2"), "game_sessions", "s1"), sess({ gameId: "off1" })));
    await assertFails(setDoc(doc(registered(e, "u2"), "game_sessions", "s1"), sess({ gameId: "yok" })));
  });
  it("anonim, askıdaki ve başkası adına oturum açılamaz; kapalı başlatılamaz", async () => {
    await assertFails(setDoc(doc(anon(e, "a"), "game_sessions", "s1"), sess({ ownerUid: "a" })));
    await assertFails(setDoc(doc(registered(e, "u3"), "game_sessions", "s1"), sess({ ownerUid: "u3" })));
    await assertFails(setDoc(doc(registered(e, "u2"), "game_sessions", "s1"), sess({ ownerUid: "u1" })));
    await assertFails(setDoc(doc(registered(e, "u2"), "game_sessions", "s1"), sess({ status: "closed" })));
  });
  it("oturum bağlantısı (id) ile giriş yapmış herkes açık oturumu okur; kapalı oturumu yalnızca sahip", async () => {
    await seed(e, async (db) => { await setDoc(doc(db, "game_sessions", "sA"), sess({ createdAt: ts() })); await setDoc(doc(db, "game_sessions", "sK"), sess({ status: "closed", createdAt: ts() })); });
    await assertSucceeds(getDoc(doc(anon(e, "g"), "game_sessions", "sA")));
    await assertFails(getDoc(doc(anon(e, "g"), "game_sessions", "sK")));
    await assertSucceeds(getDoc(doc(registered(e, "u2"), "game_sessions", "sK")));
    await assertFails(getDoc(doc(unauth(e), "game_sessions", "sA")));
  });
  it("oturum listesi yalnızca sahibine (sorguda ownerUid filtresiyle)", async () => {
    await seed(e, (db) => setDoc(doc(db, "game_sessions", "sA"), sess({ createdAt: ts() })));
    await assertSucceeds(getDocs(query(collection(registered(e, "u2"), "game_sessions"), where("ownerUid", "==", "u2"))));
    await assertFails(getDocs(query(collection(registered(e, "u1"), "game_sessions"), where("ownerUid", "==", "u2"))));
    await assertFails(getDocs(collection(anon(e, "g"), "game_sessions")));
  });
  it("yalnızca sahip oturumu kapatır; yeniden açamaz; başka alanı değiştiremez; başkası dokunamaz", async () => {
    await seed(e, (db) => setDoc(doc(db, "game_sessions", "sA"), sess({ createdAt: ts() })));
    await assertFails(updateDoc(doc(registered(e, "u1"), "game_sessions", "sA"), { status: "closed" }));
    await assertFails(updateDoc(doc(registered(e, "u2"), "game_sessions", "sA"), { gameId: "prem1" }));
    await assertFails(updateDoc(doc(registered(e, "u2"), "game_sessions", "sA"), { ownerUid: "u1" }));
    await assertSucceeds(updateDoc(doc(registered(e, "u2"), "game_sessions", "sA"), { status: "closed" }));
    await assertFails(updateDoc(doc(registered(e, "u2"), "game_sessions", "sA"), { status: "open" }));
  });
  it("yalnızca sahip oturumu siler", async () => {
    await seed(e, (db) => setDoc(doc(db, "game_sessions", "sA"), sess({ createdAt: ts() })));
    await assertFails(deleteDoc(doc(registered(e, "u1"), "game_sessions", "sA")));
    await assertSucceeds(deleteDoc(doc(registered(e, "u2"), "game_sessions", "sA")));
  });
});

describe("game_sessions/answers (konuk cevapları)", () => {
  const ans = (uid: string, o: Record<string, unknown> = {}) => ({ guestUid: uid, text: "Cevabım bu", createdAt: serverTimestamp(), ...o });
  beforeEach(async () => { await seed(e, async (db) => { await setDoc(doc(db, "game_sessions", "sA"), { ownerUid: "u2", gameId: "free1", status: "open", createdAt: ts() }); await setDoc(doc(db, "game_sessions", "sK"), { ownerUid: "u2", gameId: "free1", status: "closed", createdAt: ts() }); }); });
  it("anonim konuk açık oturuma cevap yazar", async () => { await assertSucceeds(setDoc(doc(anon(e, "g1"), "game_sessions", "sA", "answers", "g1"), ans("g1"))); });
  it("girişsiz cevap yazamaz; kapalı oturuma yazılamaz; sahibi kendi oturumuna yazamaz", async () => {
    await assertFails(setDoc(doc(unauth(e), "game_sessions", "sA", "answers", "g1"), ans("g1")));
    await assertFails(setDoc(doc(anon(e, "g1"), "game_sessions", "sK", "answers", "g1"), ans("g1")));
    await assertFails(setDoc(doc(registered(e, "u2"), "game_sessions", "sA", "answers", "u2"), ans("u2")));
  });
  it("başkası adına cevap, uzun/boş metin ve sahte zaman reddedilir", async () => {
    await assertFails(setDoc(doc(anon(e, "g1"), "game_sessions", "sA", "answers", "g2"), ans("g2")));
    await assertFails(setDoc(doc(anon(e, "g1"), "game_sessions", "sA", "answers", "g1"), ans("g2")));
    await assertFails(setDoc(doc(anon(e, "g1"), "game_sessions", "sA", "answers", "g1"), ans("g1", { text: "x".repeat(301) })));
    await assertFails(setDoc(doc(anon(e, "g1"), "game_sessions", "sA", "answers", "g1"), ans("g1", { text: " " })));
  });
  it("cevap değiştirilemez; konuk başkalarının cevabını okuyamaz; sahibi hepsini okur", async () => {
    await assertSucceeds(setDoc(doc(anon(e, "g1"), "game_sessions", "sA", "answers", "g1"), ans("g1")));
    await assertFails(setDoc(doc(anon(e, "g1"), "game_sessions", "sA", "answers", "g1"), ans("g1", { text: "yeni" })));
    await assertFails(updateDoc(doc(anon(e, "g1"), "game_sessions", "sA", "answers", "g1"), { text: "yeni" }));
    await assertSucceeds(getDoc(doc(anon(e, "g1"), "game_sessions", "sA", "answers", "g1")));
    await assertFails(getDoc(doc(anon(e, "g2"), "game_sessions", "sA", "answers", "g1")));
    await assertSucceeds(getDocs(collection(registered(e, "u2"), "game_sessions", "sA", "answers")));
    await assertFails(getDocs(collection(registered(e, "u1"), "game_sessions", "sA", "answers")));
  });
  it("cevabı konuk veya oturum sahibi siler; üçüncü kişi silemez", async () => {
    await seed(e, (db) => setDoc(doc(db, "game_sessions", "sA", "answers", "g1"), ans("g1", { createdAt: ts() })));
    await assertFails(deleteDoc(doc(anon(e, "g2"), "game_sessions", "sA", "answers", "g1")));
    await assertFails(deleteDoc(doc(registered(e, "u1"), "game_sessions", "sA", "answers", "g1")));
    await assertSucceeds(deleteDoc(doc(registered(e, "u2"), "game_sessions", "sA", "answers", "g1")));
  });
});

describe("broadcasts (SHADOW YÖNETİM duyurusu)", () => {
  const bc = (id: string, o: Record<string, unknown> = {}) => ({ title: "Duyuru", body: "Merhaba", createdAt: serverTimestamp(), auditId: id, ...o });
  it("kullanıcı oluşturamaz; admin audit'li oluşturur, kayıtlı kullanıcı okur, anonim okuyamaz", async () => {
    await assertFails(setDoc(doc(registered(e, "u2"), "broadcasts", "b1"), bc("x")));
    const a = admin(e);
    await assertSucceeds(auditedBatch(a, { target: "broadcasts/b1", action: "notification_send", writes: (b, id) => b.set(doc(a, "broadcasts", "b1"), bc(id)) }));
    await assertFails(setDoc(doc(a, "broadcasts", "b2"), bc("yok")));
    await assertFails(auditedBatch(a, { target: "broadcasts/b3", action: "notification_send", writes: (b, id) => b.set(doc(a, "broadcasts", "b3"), bc(id, { body: "x".repeat(301) })) }));
    await assertSucceeds(getDoc(doc(registered(e, "u2"), "broadcasts", "b1")));
    await assertFails(getDoc(doc(anon(e, "a"), "broadcasts", "b1")));
    await assertFails(deleteDoc(doc(registered(e, "u2"), "broadcasts", "b1")));
    await assertSucceeds(deleteDoc(doc(a, "broadcasts", "b1")));
  });
});

describe("notifications", () => {
  const note = (uid: string, id: string, o: Record<string, unknown> = {}) => ({ uid, type: "system", title: "Merhaba", body: "Duyuru", read: false, createdAt: serverTimestamp(), auditId: id, ...o });
  it("kullanıcı kendine veya başkasına bildirim OLUŞTURAMAZ (sahte bildirim riski)", async () => {
    await assertFails(setDoc(doc(registered(e, "u2"), "notifications", "n1"), note("u2", "x")));
    await assertFails(setDoc(doc(registered(e, "u2"), "notifications", "n2"), note("u1", "x")));
    await assertFails(setDoc(doc(anon(e, "a"), "notifications", "n3"), note("a", "x")));
  });
  it("admin audit'li bildirim gönderir; audit'siz veya okunmuş olarak gönderemez", async () => {
    const a = admin(e);
    await assertSucceeds(auditedBatch(a, { target: "notifications/n1", action: "notification_send", writes: (b, id) => b.set(doc(a, "notifications", "n1"), note("u2", id)) }));
    await assertFails(setDoc(doc(a, "notifications", "n2"), note("u2", "yok")));
    await assertFails(auditedBatch(a, { target: "notifications/n3", action: "notification_send", writes: (b, id) => b.set(doc(a, "notifications", "n3"), note("u2", id, { read: true })) }));
    await assertFails(auditedBatch(a, { target: "notifications/n4", action: "notification_send", writes: (b, id) => b.set(doc(a, "notifications", "n4"), note("u2", id, { type: "phishing" })) }));
  });
  it("alıcı okur, okundu işaretler, siler; başkası okuyamaz/değiştiremez", async () => {
    await seed(e, (db) => setDoc(doc(db, "notifications", "n1"), note("u2", "s", { createdAt: ts() })));
    await assertSucceeds(getDoc(doc(registered(e, "u2"), "notifications", "n1")));
    await assertSucceeds(getDocs(query(collection(registered(e, "u2"), "notifications"), where("uid", "==", "u2"))));
    await assertFails(getDoc(doc(registered(e, "u1"), "notifications", "n1")));
    await assertFails(getDocs(query(collection(registered(e, "u1"), "notifications"), where("uid", "==", "u2"))));
    await assertSucceeds(updateDoc(doc(registered(e, "u2"), "notifications", "n1"), { read: true }));
    await assertFails(updateDoc(doc(registered(e, "u1"), "notifications", "n1"), { read: true }));
    await assertFails(deleteDoc(doc(registered(e, "u1"), "notifications", "n1")));
    await assertSucceeds(deleteDoc(doc(registered(e, "u2"), "notifications", "n1")));
  });
  it("alıcı bildirim içeriğini/alıcısını değiştiremez", async () => {
    await seed(e, (db) => setDoc(doc(db, "notifications", "n1"), note("u2", "s", { createdAt: ts() })));
    await assertFails(updateDoc(doc(registered(e, "u2"), "notifications", "n1"), { title: "Sahte" }));
    await assertFails(updateDoc(doc(registered(e, "u2"), "notifications", "n1"), { uid: "u1" }));
  });
});
