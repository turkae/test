// Aşama 6 Premium: GERÇEK Auth + Firestore emulator'leri ve GERÇEK firestore.rules. CANLI Firebase DEĞİL.
import { collection, doc, getDocs, setDoc, Timestamp, updateDoc } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loadAccount, registerWithEmail, resolveProfile, updateProfile, type Deps } from "../auth/accountService";
import { closeTestEnv, disposeApps, makeDeps, newUser, seedDb, testEnv } from "../auth/testkit";
import type { Hints } from "../domain/hints";
import { sendMessage } from "../messages/messageService";
import { subscribeSenderHints, type SenderHintView } from "../messages/senderHints";
import { listGames } from "./gamesAccess";

beforeAll(async () => { await testEnv(); });
afterAll(async () => { await disposeApps(); await closeTestEnv(); });
beforeEach(async () => { await (await testEnv()).clearFirestore(); });

const H: Hints = { deviceCat: "mobile", osCat: "android", browserCat: "chrome", screenCat: "small", source: "whatsapp" };
async function user(tag = "p") {
  const u = newUser(tag); const d = makeDeps("usr");
  const r = await registerWithEmail(d, { ...u, locale: "tr" });
  return { d, uid: r.uid, username: u.username };
}
const grant = (uid: string, over: Record<string, unknown> = {}) => seedDb(async (db) => {
  await setDoc(doc(db, "premium_entitlements", uid), { active: true, source: "dev", plan: "premium", grantedAt: Timestamp.now(), expiresAt: null, updatedAt: Timestamp.now(), auditId: "a", ...over });
});
const settings = (environment: string, premiumDevMode: boolean) => seedDb(async (db) => {
  await setDoc(doc(db, "admin_settings", "public"), { environment, premiumDevMode, maintenance: false, updatedAt: Timestamp.now(), auditId: "s" });
});
const setStatus = (uid: string, status: string) => seedDb(async (db) => { await updateDoc(doc(db, "users", uid), { status }); });
/** Kural düzeyinde Premium yoklaması: p_ tema yazımı (yalnızca isPremium ile izinli). */
const themeProbe = async (u: { d: Deps; uid: string }) => {
  await seedDb(async (db) => { await updateDoc(doc(db, "profiles", u.uid), { themeId: "t_default" }); });
  try { await updateProfile(u.d, u.uid, { themeId: "p_aurora" }); return true; } catch { return false; }
};
const waitFor = async <T,>(get: () => T | null, ms = 8000): Promise<T> => {
  const t0 = Date.now(); while (Date.now() - t0 < ms) { const v = get(); if (v !== null) return v; await new Promise((r) => setTimeout(r, 40)); }
  throw new Error("zaman aşımı");
};

describe("istemci Premium durumu kurallarla TUTARLI (tek yetki katmanı)", () => {
  const cases: Array<[string, (uid: string) => Promise<void>, boolean, string]> = [
    ["hiçbir şey", async () => {}, false, "none"],
    ["aktif entitlement", async (u) => grant(u), true, "entitlement"],
    ["süresi dolmuş entitlement", async (u) => grant(u, { expiresAt: Timestamp.fromMillis(Date.now() - 60_000) }), false, "none"],
    ["active=false entitlement", async (u) => grant(u, { active: false }), false, "none"],
    ["geliştirme modu + development", async () => settings("development", true), true, "dev_mode"],
    ["geliştirme modu + production (etkisiz)", async () => settings("production", true), false, "none"],
    ["development ama dev mod kapalı", async () => settings("development", false), false, "none"],
    ["production + geçerli entitlement (entitlement çalışır)", async (u) => { await settings("production", true); await grant(u); }, true, "entitlement"],
  ];
  for (const [name, setup, expected, source] of cases) {
    it(`${name}: istemci=${expected} ve kural da aynı sonucu verir`, async () => {
      const u = await user(); await setup(u.uid);
      const acc = await loadAccount(u.d, u.uid);
      expect(acc).toMatchObject({ premium: expected, premiumSource: source });
      expect(await themeProbe(u)).toBe(expected);              // kural, istemcinin hesapladığıyla aynı kararı verir
    });
  }
  it("donmuş hesap: entitlement + dev mod olsa bile Premium değil (istemci ve kural)", async () => {
    const u = await user(); await grant(u.uid); await settings("development", true); await setStatus(u.uid, "frozen");
    expect(await loadAccount(u.d, u.uid)).toMatchObject({ premium: false, premiumSource: "none" });
    expect(await themeProbe(u)).toBe(false);
  });
});

describe("kullanıcı Premium'u veya ayar belgesini istemciden DEĞİŞTİREMEZ", () => {
  it("entitlement oluşturma/güncelleme, admin_settings yazma/güncelleme, kendi yetkisini genişletme reddedilir", async () => {
    const u = await user(); await grant(u.uid, { active: false }); await settings("production", false);
    const deny = async (p: Promise<unknown>) => expect(await p.then(() => "ok", (e) => (e as { code: string }).code)).toBe("permission-denied");
    await deny(updateDoc(doc(u.d.db, "premium_entitlements", u.uid), { active: true }));
    await deny(setDoc(doc(u.d.db, "premium_entitlements", u.uid), { active: true, source: "dev", plan: "premium" }));
    await deny(updateDoc(doc(u.d.db, "admin_settings", "public"), { premiumDevMode: true }));
    await deny(updateDoc(doc(u.d.db, "admin_settings", "public"), { environment: "development", premiumDevMode: true }));
    await deny(setDoc(doc(u.d.db, "admin_allowlist", u.uid), { addedAt: Timestamp.now() }));
    expect((await loadAccount(u.d, u.uid))!.premium).toBe(false);
  });
  it("kullanıcı kendi belgelerine premium/isPremium/role alanı ekleyemez", async () => {
    const u = await user();
    for (const f of ["premium", "isPremium", "role", "admin"]) {
      await expect(updateDoc(doc(u.d.db, "users", u.uid), { [f]: true })).rejects.toMatchObject({ code: "permission-denied" });
      await expect(updateDoc(doc(u.d.db, "profiles", u.uid), { [f]: true })).rejects.toMatchObject({ code: "permission-denied" });
    }
  });
});

describe("Premium temalar", () => {
  it("Premium olmayan p_ temayı kaydedemez (PREMIUM_REQUIRED); Premium olunca kaydeder; geliştirme modu da açar", async () => {
    const u = await user();
    await expect(updateProfile(u.d, u.uid, { themeId: "p_aurora" })).rejects.toMatchObject({ code: "premium-required" });
    await updateProfile(u.d, u.uid, { themeId: "t_rose" });
    await grant(u.uid);
    await updateProfile(u.d, u.uid, { themeId: "p_ember" });
    expect((await loadAccount(u.d, u.uid))!.profile!.themeId).toBe("p_ember");
  });
  it("Premium bitince mevcut tema kalır ama başka p_ tema seçilemez; ücretsiz temaya dönülebilir", async () => {
    const u = await user(); await grant(u.uid); await updateProfile(u.d, u.uid, { themeId: "p_ice" });
    await grant(u.uid, { active: false });
    await updateProfile(u.d, u.uid, { displayName: "Yeni Ad" });                       // tema değişmiyor → serbest
    await expect(updateProfile(u.d, u.uid, { themeId: "p_aurora" })).rejects.toMatchObject({ code: "premium-required" });
    await updateProfile(u.d, u.uid, { themeId: "t_default" });
  });
});

describe("gönderen ipuçları (Premium) ve gizlilik sınırları", () => {
  async function setup() {
    const r = await user("r"); const v = makeDeps("vis");
    await resolveProfile(v, r.username);
    const sent = await sendMessage(v, { recipientUid: r.uid, body: "Selam", hints: H });
    return { r, v, sent };
  }
  it("Premium değilken sorgu reddedilir → kilitli", async () => {
    const { r } = await setup(); let locked = false; let data = false;
    const stop = subscribeSenderHints(r.d, r.uid, () => { data = true; }, () => { locked = true; }, () => {});
    await waitFor(() => (locked ? true : null)); stop(); expect(data).toBe(false);
  });
  it("Premium iken yalnızca kaba kategoriler + gönderim zamanı gelir; senderSession/IP/kimlik YOK; başka alıcının ipucu yok", async () => {
    const { r, v, sent } = await setup(); await grant(r.uid);
    const other = await setup2(sent.id); void other;
    let map: Map<string, SenderHintView> | null = null;
    const stop = subscribeSenderHints(r.d, r.uid, (m) => { map = m; }, () => {}, () => {});
    const m = await waitFor(() => map);
    stop();
    expect([...m.keys()]).toEqual([sent.id]);
    const h = m.get(sent.id)!;
    expect(Object.keys(h).sort()).toEqual(["browserCat", "deviceCat", "id", "osCat", "screenCat", "sentAt", "source", "trust"]);
    expect(h).toMatchObject({ deviceCat: "mobile", osCat: "android", browserCat: "chrome", screenCat: "small", source: "whatsapp", trust: "client_reported" });
    expect(h.sentAt).toBeInstanceOf(Date);
    expect(JSON.stringify(h)).not.toContain(v.auth.currentUser!.uid);
  });
  async function setup2(_first: string) { const r2 = await user("r2"); const v2 = makeDeps("vis2"); await resolveProfile(v2, r2.username); await sendMessage(v2, { recipientUid: r2.uid, body: "Başka", hints: H }); return r2; }
  it("gönderen (ziyaretçi) ve başka kullanıcı ipucu okuyamaz; ipucu güncellenemez/silinemez", async () => {
    const { r, v, sent } = await setup(); await grant(r.uid);
    const stranger = await user("x"); await grant(stranger.uid);
    for (const d of [v, stranger.d])
      expect(await getDocs(collection(d.db, "message_hints")).then(() => "ok", (e) => (e as { code: string }).code)).toBe("permission-denied");
    await expect(updateDoc(doc(r.d.db, "message_hints", sent.id), { source: "tiktok" })).rejects.toMatchObject({ code: "permission-denied" });
  });
});

describe("oyun / paket kilit altyapısı (Aşama 7 için)", () => {
  const g = (slug: string, tier: "free" | "premium", enabled = true, order = 1) => seedDb(async (db) => {
    await setDoc(doc(db, "games", slug), { slug, kind: "game", titleTr: slug, titleEn: slug, tier, enabled, order, questions: ["a?"], updatedAt: Timestamp.now(), auditId: "g" });
  });
  it("Premium olmayan yalnızca etkin ücretsizleri görür; Premium kısıtsız sorgu ve zorla premium sorgusu reddedilir; Premium hepsini görür", async () => {
    await g("serbest", "free", true, 1); await g("kapali", "free", false, 2); await g("ozel", "premium", true, 3); await g("ozel-kapali", "premium", false, 4);
    const u = await user();
    expect((await listGames(u.d, false)).map((x) => x.slug)).toEqual(["serbest"]);
    await expect(listGames(u.d, true)).rejects.toMatchObject({ code: "permission-denied" });             // istemci Premium diye sorgulasa bile
    await expect(getDocs(collection(u.d.db, "games"))).rejects.toMatchObject({ code: "permission-denied" });
    await grant(u.uid);
    expect((await listGames(u.d, true)).map((x) => x.slug)).toEqual(["serbest", "ozel"]);
  });
  it("geliştirme modu Premium oyun listesini açar; production'da açmaz; donmuş hesap açamaz", async () => {
    await g("ozel", "premium"); const u = await user();
    await settings("production", true);
    await expect(listGames(u.d, true)).rejects.toMatchObject({ code: "permission-denied" });
    await settings("development", true);
    expect((await listGames(u.d, true)).map((x) => x.slug)).toEqual(["ozel"]);
    await setStatus(u.uid, "frozen");
    await expect(listGames(u.d, true)).rejects.toMatchObject({ code: "permission-denied" });
  });
});
