// Aşama 7 (Oyun Merkezi) kural genişletmeleri: vitrin (game_catalog), yerleşik ücretsiz modlar, oturum istemi, yanıt seçimi.
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, updateDoc, where } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { admin, anon, auditedBatch, closeEnv, getEnv, registered, seed, serverTimestamp, seedWorld, ts, unauth } from "./helpers";

let e: RulesTestEnvironment;
beforeAll(async () => { e = await getEnv(); });
afterAll(closeEnv);

const cat = (slug: string, tier: string, enabled = true) => ({ slug, kind: tier === "premium" ? "pack" : "game", titleTr: "Başlık", titleEn: "Title", descTr: "Açıklama", descEn: "Desc", tier, enabled, order: 1, updatedAt: ts(), auditId: "s" });
beforeEach(async () => {
  await e.clearFirestore(); await seedWorld(e);
  await seed(e, async (db) => {
    await setDoc(doc(db, "game_catalog", "vip1"), cat("vip1", "premium"));
    await setDoc(doc(db, "game_catalog", "free1"), cat("free1", "free"));
    await setDoc(doc(db, "game_catalog", "off1"), cat("off1", "premium", false));
    await setDoc(doc(db, "games", "vip1"), { slug: "vip1", kind: "pack", titleTr: "v", titleEn: "v", tier: "premium", enabled: true, order: 1, questions: ["GİZLİ SORU"], updatedAt: ts(), auditId: "s" });
  });
});

describe("game_catalog — vitrin", () => {
  it("giriş yapmış herkes (anonim dahil) etkin vitrin kayıtlarını okur; girişsiz okuyamaz", async () => {
    await assertSucceeds(getDoc(doc(registered(e, "u2"), "game_catalog", "vip1")));
    await assertSucceeds(getDoc(doc(anon(e, "a"), "game_catalog", "vip1")));
    await assertFails(getDoc(doc(unauth(e), "game_catalog", "vip1")));
  });
  it("Premium olmayan kullanıcı vitrini LİSTELER; devre dışı kayıt görünmez", async () => {
    const r = await assertSucceeds(getDocs(query(collection(registered(e, "u2"), "game_catalog"), where("enabled", "==", true))));
    if (r.size !== 2) throw new Error(`2 etkin kayıt beklenirdi, ${r.size}`);
    await assertFails(getDocs(collection(registered(e, "u2"), "game_catalog")));          // kısıtsız sorgu reddedilir
    await assertFails(getDoc(doc(registered(e, "u2"), "game_catalog", "off1")));
    await assertSucceeds(getDoc(doc(admin(e), "game_catalog", "off1")));
  });
  it("vitrin görünürken içerik (games) Premium olmayana KAPALI kalır", async () => {
    await assertSucceeds(getDoc(doc(registered(e, "u2"), "game_catalog", "vip1")));
    await assertFails(getDoc(doc(registered(e, "u2"), "games", "vip1")));
    await assertSucceeds(getDoc(doc(registered(e, "u1"), "games", "vip1")));            // u1 Premium (seedWorld)
  });
  it("yazma yalnızca audit'li admin; soru alanı vitrine yazılamaz; silme yok; kullanıcı yazamaz", async () => {
    const a = admin(e);
    await assertSucceeds(auditedBatch(a, { target: "game_catalog/yeni", action: "game_upsert", writes: (b, id) => b.set(doc(a, "game_catalog", "yeni"), { ...cat("yeni", "premium"), updatedAt: serverTimestamp(), auditId: id }) }));
    await assertFails(auditedBatch(a, { target: "game_catalog/x2", action: "game_upsert", writes: (b, id) => b.set(doc(a, "game_catalog", "x2"), { ...cat("x2", "premium"), questions: ["sızıntı"], updatedAt: serverTimestamp(), auditId: id }) }));
    await assertFails(setDoc(doc(a, "game_catalog", "x3"), { ...cat("x3", "free"), updatedAt: serverTimestamp(), auditId: "yok" }));   // audit'siz
    await assertFails(deleteDoc(doc(a, "game_catalog", "free1")));
    await assertFails(setDoc(doc(registered(e, "u2"), "game_catalog", "hack"), cat("hack", "free")));
    await assertFails(updateDoc(doc(registered(e, "u1"), "game_catalog", "vip1"), { tier: "free" }));
  });
});

describe("game_sessions — yerleşik ücretsiz modlar ve istem", () => {
  const sess = (o: Record<string, unknown> = {}) => ({ ownerUid: "u2", gameId: "truth_or_dare", status: "open", createdAt: serverTimestamp(), ...o });
  it("yerleşik 5 ücretsiz mod, Firestore'da tanım belgesi OLMADAN Premium olmayan kullanıcı tarafından açılır", async () => {
    for (const g of ["truth_or_dare", "know_me", "confessions", "flags", "first_impression"])
      await assertSucceeds(setDoc(doc(registered(e, "u2"), "game_sessions", `s_${g}`), sess({ gameId: g })));
  });
  it("yerleşik olmayan kimlik tanım belgesi ister: Premium paket Premium olmayana KAPALI, Premium'a açık; olmayan kimlik kapalı", async () => {
    await assertFails(setDoc(doc(registered(e, "u2"), "game_sessions", "s1"), sess({ gameId: "vip1" })));
    await assertSucceeds(setDoc(doc(registered(e, "u1"), "game_sessions", "s2"), sess({ ownerUid: "u1", gameId: "vip1", prompt: "Gizli bir sorum var" })));
    await assertFails(setDoc(doc(registered(e, "u2"), "game_sessions", "s3"), sess({ gameId: "uydurma_mod" })));
    await assertFails(setDoc(doc(registered(e, "u2"), "game_sessions", "s4"), sess({ gameId: "Truth_or_dare" })));      // büyük/küçük harf tuzağı
  });
  it("anonim ve başkası adına yerleşik oyun da açılamaz", async () => {
    await assertFails(setDoc(doc(anon(e, "a"), "game_sessions", "s1"), sess({ ownerUid: "a" })));
    await assertFails(setDoc(doc(registered(e, "u2"), "game_sessions", "s1"), sess({ ownerUid: "u1" })));
  });
  it("istem (prompt) isteğe bağlıdır: 1–200 karakter dize; boş, uzun ve dize olmayan reddedilir; başka alan yazılamaz", async () => {
    const u = registered(e, "u2");
    await assertSucceeds(setDoc(doc(u, "game_sessions", "p1"), sess({ prompt: "Bir sır söyle" })));
    await assertSucceeds(setDoc(doc(u, "game_sessions", "p2"), sess({ prompt: "x".repeat(200) })));
    await assertFails(setDoc(doc(u, "game_sessions", "p3"), sess({ prompt: "" })));
    await assertFails(setDoc(doc(u, "game_sessions", "p4"), sess({ prompt: "x".repeat(201) })));
    await assertFails(setDoc(doc(u, "game_sessions", "p5"), sess({ prompt: 5 })));
    await assertFails(setDoc(doc(u, "game_sessions", "p6"), sess({ extra: true })));
  });
});

describe("answers — seçim alanı", () => {
  const ans = (uid: string, o: Record<string, unknown> = {}) => ({ guestUid: uid, text: "Cevap", createdAt: serverTimestamp(), ...o });
  beforeEach(async () => { await seed(e, (db) => setDoc(doc(db, "game_sessions", "sA"), { ownerUid: "u2", gameId: "flags", status: "open", createdAt: ts() })); });
  it("choice yalnızca truth|dare|red|green; yok da olabilir (eski biçim geçerli)", async () => {
    await assertSucceeds(setDoc(doc(anon(e, "g1"), "game_sessions", "sA", "answers", "g1"), ans("g1")));
    await assertSucceeds(setDoc(doc(anon(e, "g2"), "game_sessions", "sA", "answers", "g2"), ans("g2", { choice: "red" })));
    await assertSucceeds(setDoc(doc(anon(e, "g3"), "game_sessions", "sA", "answers", "g3"), ans("g3", { choice: "dare" })));
    await assertFails(setDoc(doc(anon(e, "g4"), "game_sessions", "sA", "answers", "g4"), ans("g4", { choice: "blue" })));
    await assertFails(setDoc(doc(anon(e, "g5"), "game_sessions", "sA", "answers", "g5"), ans("g5", { choice: 1 })));
    await assertFails(setDoc(doc(anon(e, "g6"), "game_sessions", "sA", "answers", "g6"), ans("g6", { other: "x" })));
  });
  it("yanıt güncellenemez; sahip okur, başka konuk başkasının yanıtını okuyamaz; kapalı oturuma yazılamaz", async () => {
    await assertSucceeds(setDoc(doc(anon(e, "g1"), "game_sessions", "sA", "answers", "g1"), ans("g1", { choice: "green" })));
    await assertFails(updateDoc(doc(anon(e, "g1"), "game_sessions", "sA", "answers", "g1"), { choice: "red" }));
    await assertSucceeds(getDoc(doc(registered(e, "u2"), "game_sessions", "sA", "answers", "g1")));
    await assertFails(getDoc(doc(anon(e, "g2"), "game_sessions", "sA", "answers", "g1")));
    await assertSucceeds(updateDoc(doc(registered(e, "u2"), "game_sessions", "sA"), { status: "closed" }));
    await assertFails(setDoc(doc(anon(e, "g9"), "game_sessions", "sA", "answers", "g9"), ans("g9")));
  });
});

describe("seed/games.premium.json — yönetici içe aktarma verisi kurallara uyar", () => {
  const seedJson = JSON.parse(readFileSync(new URL("../seed/games.premium.json", import.meta.url), "utf8")) as { games: Record<string, Record<string, unknown>>; game_catalog: Record<string, Record<string, unknown>> };
  it("her games ve game_catalog belgesi audit'li admin yazımıyla kabul edilir; paketler premium ve ≤50 soru", async () => {
    const a = admin(e);
    for (const [slug, d] of Object.entries(seedJson.games)) {
      await assertSucceeds(auditedBatch(a, { target: `games/${slug}`, action: "game_upsert", writes: (b, id) => b.set(doc(a, "games", slug), { ...d, updatedAt: serverTimestamp(), auditId: id }) }));
      if (d["tier"] !== "premium" || (d["questions"] as string[]).length > 50 || !(d["questions"] as string[]).every((q) => q.includes("‖"))) throw new Error(`${slug}: seed biçimi hatalı`);
    }
    for (const [slug, d] of Object.entries(seedJson.game_catalog)) {
      await assertSucceeds(auditedBatch(a, { target: `game_catalog/${slug}`, action: "game_upsert", writes: (b, id) => b.set(doc(a, "game_catalog", slug), { ...d, updatedAt: serverTimestamp(), auditId: id }) }));
      if ("questions" in d) throw new Error("vitrinde soru olmamalı");
    }
  });
});
