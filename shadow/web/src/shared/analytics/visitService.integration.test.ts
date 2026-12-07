// Aşama 5 ziyaretçi analitiği: GERÇEK Auth + Firestore emulator'leri ve GERÇEK firestore.rules. CANLI Firebase DEĞİL.
import { collection, doc, getDoc, getDocs, setDoc, Timestamp, updateDoc } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { freezeAccount, registerWithEmail, resolveProfile, updateProfile, type Deps } from "../auth/accountService";
import { closeTestEnv, disposeApps, makeDeps, newUser, seedDb, testEnv } from "../auth/testkit";
import type { Hints } from "../domain/hints";
import type { ProfileDoc } from "../domain/types";
import { utcDayKey } from "../messages/messageService";
import { _resetSeenForTests, aggregateVisits, clearVisits, loadVisitStats, recordVisit, type VisitDoc } from "./visitService";

beforeAll(async () => { await testEnv(); });
afterAll(async () => { await disposeApps(); await closeTestEnv(); });
beforeEach(async () => { await (await testEnv()).clearFirestore(); _resetSeenForTests(); });

const H: Hints = { deviceCat: "mobile", osCat: "android", browserCat: "chrome", screenCat: "small", source: "instagram" };

async function owner() {
  const u = newUser("o"); const d = makeDeps("owner");
  const r = await registerWithEmail(d, { ...u, locale: "tr" });
  return { d, uid: r.uid, username: u.username };
}
/** Ziyaretçi: ayrı oturum; profil çözümü + ziyaret kaydı (sayfanın yaptığı gibi). */
async function visit(uid: string, username: string, v: Deps = makeDeps("vis"), ownUid?: string) {
  const l = await resolveProfile(v, username);
  if (l.status !== "ok") return { v, out: null, l };
  const out = await recordVisit(v, { profileUid: uid, profile: l.profile.profile, hints: H, ownUid });
  return { v, out, l };
}
const grantPremium = (uid: string) => seedDb(async (db) => {
  await setDoc(doc(db, "premium_entitlements", uid), { active: true, source: "dev", plan: "premium", grantedAt: Timestamp.now(), expiresAt: null, updatedAt: Timestamp.now(), auditId: "a" });
});
const allVisits = async () => { let out: Array<Record<string, unknown> & { id: string }> = []; await seedDb(async (db) => { out = (await getDocs(collection(db, "visits"))).docs.map((x) => ({ id: x.id, ...x.data() })); }); return out; };
const setTrack = (o: { d: Deps; uid: string }, trackVisits: boolean) => updateProfile(o.d, o.uid, { privacy: { acceptingMessages: true, trackVisits, allowReactions: true } });

describe("ziyaret kaydı", () => {
  it("anonim ziyaretçi kaydı yazılır: yalnızca kaba kategoriler, client_reported, ~180 gün TTL; IP/UA/kimlik alanı YOK", async () => {
    const o = await owner(); const { v, out } = await visit(o.uid, o.username);
    expect(out).toEqual({ status: "recorded" });
    const [r] = await allVisits();
    const sid = v.auth.currentUser!.uid;
    expect(r!.id).toBe(`${sid}_${o.uid}_${utcDayKey()}`);
    expect(Object.keys(r!).sort()).toEqual(["browserCat", "count", "dayKey", "deviceCat", "expireAt", "firstAt", "id", "lastAt", "osCat", "profileUid", "screenCat", "source", "trust", "visitorSession"]);
    expect(r).toMatchObject({ trust: "client_reported", count: 1, deviceCat: "mobile", source: "instagram", profileUid: o.uid });
    expect("visitorUid" in r!).toBe(false);
    const days = ((r!["expireAt"] as Timestamp).toMillis() - Date.now()) / 86_400_000;
    expect(days).toBeGreaterThan(179); expect(days).toBeLessThan(181);
  });

  it("kendi profilini ziyaret (kayıtlı oturum açıkken) sayılmaz; kurallar da kendi UID'siyle yazmayı reddeder", async () => {
    const o = await owner();
    const l = await resolveProfile(makeDeps("x"), o.username);
    if (l.status !== "ok") throw new Error("profil yok");
    const out = await recordVisit(makeDeps("x2"), { profileUid: o.uid, profile: l.profile.profile, hints: H, ownUid: o.uid });
    expect(out).toEqual({ status: "skipped", reason: "own_profile" });
    expect(await allVisits()).toHaveLength(0);
    // kural düzeyi: sahibin kendi oturumu kendi profili için create yapamaz
    await expect(setDoc(doc(o.d.db, "visits", `${o.uid}_${o.uid}_${utcDayKey()}`), { profileUid: o.uid, visitorSession: o.uid })).rejects.toMatchObject({ code: "permission-denied" });
  });

  it("trackVisits kapalıyken kayıt yazılmaz (istemci atlar; kural da reddeder)", async () => {
    const o = await owner(); await setTrack(o, false);
    const { out, v } = await visit(o.uid, o.username);
    expect(out).toEqual({ status: "skipped", reason: "tracking_off" });
    expect(await allVisits()).toHaveLength(0);
    // istemci kontrolü atlansa bile kural reddeder
    const prof = (await getDoc(doc(o.d.db, "profiles", o.uid))).data() as ProfileDoc;
    const forced = await recordVisit(v, { profileUid: o.uid, profile: { ...prof, privacy: { ...prof.privacy, trackVisits: true } }, hints: H });
    expect(forced.status).not.toBe("recorded");
    expect(await allVisits()).toHaveLength(0);
  });

  it("dondurulmuş hesap: profil 'closed' döner, kayıt yazılmaz", async () => {
    const o = await owner(); await freezeAccount(o.d, o.uid);
    const { out, l } = await visit(o.uid, o.username);
    expect(l.status).toBe("closed"); expect(out).toBeNull();
    expect(await allVisits()).toHaveLength(0);
  });

  it("askıdaki hesap: kural, profil okunabilse bile kaydı reddeder", async () => {
    const o = await owner();
    const v = makeDeps("vis"); const l = await resolveProfile(v, o.username);
    if (l.status !== "ok") throw new Error("profil yok");
    await seedDb(async (db) => { await updateDoc(doc(db, "users", o.uid), { status: "suspended" }); });
    const out = await recordVisit(v, { profileUid: o.uid, profile: l.profile.profile, hints: H });
    expect(out.status).not.toBe("recorded");
    expect(await allVisits()).toHaveLength(0);
  });

  it("aynı gün ikinci ziyaret: sekme içi tekrar atlanır; yeni oturum ≥30 sn sonra sayaç artırır; <30 sn artırmaz", async () => {
    const o = await owner(); const { v } = await visit(o.uid, o.username);
    const l = await resolveProfile(v, o.username); if (l.status !== "ok") throw new Error();
    expect(await recordVisit(v, { profileUid: o.uid, profile: l.profile.profile, hints: H })).toEqual({ status: "skipped", reason: "already_recorded" });
    _resetSeenForTests();
    // 30 sn dolmadı: sayaç artmaz (sessizce atlanır, hata fırlatmaz)
    expect(await recordVisit(v, { profileUid: o.uid, profile: l.profile.profile, hints: H })).toEqual({ status: "skipped", reason: "not_allowed" });
    expect((await allVisits())[0]!["count"]).toBe(1);
    // kaydı eskit (yalnızca test) → artış kabul edilir
    const [r] = await allVisits();
    await seedDb(async (db) => { await updateDoc(doc(db, "visits", r!.id), { lastAt: Timestamp.fromMillis(Date.now() - 120_000) }); });
    _resetSeenForTests();
    expect(await recordVisit(v, { profileUid: o.uid, profile: l.profile.profile, hints: H })).toEqual({ status: "counted" });
    expect((await allVisits())[0]!["count"]).toBe(2);
  });

  it("kural sınırları: sayaç ≤50, ikincil alanlar değiştirilemez, başkası adına yazılamaz", async () => {
    const o = await owner(); const { v } = await visit(o.uid, o.username);
    const [r] = await allVisits(); const ref = doc(v.db, "visits", r!.id);
    await seedDb(async (db) => { await updateDoc(doc(db, "visits", r!.id), { count: 50, lastAt: Timestamp.fromMillis(Date.now() - 120_000) }); });
    await expect(updateDoc(ref, { count: 51, lastAt: Timestamp.now() })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(updateDoc(ref, { source: "tiktok" })).rejects.toMatchObject({ code: "permission-denied" });
    const other = makeDeps("other"); await resolveProfile(other, o.username);
    await expect(setDoc(doc(other.db, "visits", `${v.auth.currentUser!.uid}_${o.uid}_${utcDayKey() }`), { profileUid: o.uid })).rejects.toMatchObject({ code: "permission-denied" });
  });

  it("ziyaret kaydında visitorUid (kimlik) anonim oturumdan yazılamaz", async () => {
    const o = await owner(); const v = makeDeps("vis"); const l = await resolveProfile(v, o.username);
    if (l.status !== "ok") throw new Error(); const sid = v.auth.currentUser!.uid;
    await expect(setDoc(doc(v.db, "visits", `${sid}_${o.uid}_${utcDayKey()}`), {
      profileUid: o.uid, visitorSession: sid, visitorUid: sid, dayKey: utcDayKey(), firstAt: Timestamp.now(), lastAt: Timestamp.now(), count: 1,
      ...H, trust: "client_reported", expireAt: Timestamp.fromMillis(Date.now() + 180 * 86_400_000),
    })).rejects.toMatchObject({ code: "permission-denied" });
  });
});

describe("istatistikler ve Premium kilidi", () => {
  it("Premium olmayan sahip sorguda reddedilir → 'locked'; kendi kendini yükseltemez", async () => {
    const o = await owner(); await visit(o.uid, o.username);
    expect(await loadVisitStats(o.d, o.uid)).toEqual({ status: "locked" });
    // kullanıcı kendi entitlement belgesini yazamaz
    await expect(setDoc(doc(o.d.db, "premium_entitlements", o.uid), { active: true, source: "dev", plan: "premium", grantedAt: Timestamp.now(), expiresAt: null, updatedAt: Timestamp.now(), auditId: "x" })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(setDoc(doc(o.d.db, "admin_settings", "public"), { premiumDevMode: true, environment: "development" })).rejects.toMatchObject({ code: "permission-denied" });
    expect(await loadVisitStats(o.d, o.uid)).toEqual({ status: "locked" });
  });

  it("Premium sahip (yönetici tarafından verilmiş) istatistikleri görür; ziyaretçi kimliği/IP yok", async () => {
    const o = await owner();
    await visit(o.uid, o.username); await visit(o.uid, o.username);
    await grantPremium(o.uid);
    const res = await loadVisitStats(o.d, o.uid);
    if (res.status !== "ok") throw new Error(res.status);
    expect(res.stats).toMatchObject({ total: 2, today: 2, last7: 2, last30: 2, uniqueSessions: 2, trust: "client_reported" });
    expect(res.stats.device).toEqual([{ key: "mobile", n: 2 }]);
    expect(res.stats.source).toEqual([{ key: "instagram", n: 2 }]);
    expect(JSON.stringify(res)).not.toMatch(/visitorUid|ip/i);
  });

  it("geliştirme modu (admin_settings/public, environment=development) kilidi açar; production'da açmaz", async () => {
    const o = await owner(); await visit(o.uid, o.username);
    await seedDb(async (db) => { await setDoc(doc(db, "admin_settings", "public"), { premiumDevMode: true, environment: "production" }); });
    expect((await loadVisitStats(o.d, o.uid)).status).toBe("locked");
    await seedDb(async (db) => { await setDoc(doc(db, "admin_settings", "public"), { premiumDevMode: true, environment: "development" }); });
    expect((await loadVisitStats(o.d, o.uid)).status).toBe("ok");
  });

  it("başka kullanıcı ve ziyaretçinin kendisi kayıtları okuyamaz (Premium olsa bile yalnızca sahibi)", async () => {
    const a = await owner(); const b = await owner(); await grantPremium(a.uid); await grantPremium(b.uid);
    const { v } = await visit(a.uid, a.username);
    const res = await getDocs(collection(b.d.db, "visits")).catch((e) => e);
    expect(res.code).toBe("permission-denied");
    expect(await loadVisitStats(b.d, a.uid)).toEqual({ status: "locked" });
    expect((await getDocs(collection(v.db, "visits")).catch((e) => e)).code).toBe("permission-denied");
  });

  it("sahibi kayıtlarını silebilir (veri minimizasyonu)", async () => {
    const o = await owner(); await visit(o.uid, o.username); await visit(o.uid, o.username); await grantPremium(o.uid);
    expect(await clearVisits(o.d, o.uid)).toBe(2);
    expect(await allVisits()).toHaveLength(0);
  });
});

describe("aggregateVisits (saf)", () => {
  const now = new Date("2026-03-15T10:00:00Z");
  const row = (dayKey: number, extra: Partial<VisitDoc> = {}): VisitDoc => ({ profileUid: "p", visitorSession: "s" + dayKey, dayKey, count: 1, deviceCat: "mobile", osCat: "ios", browserCat: "safari", screenCat: "small", source: "direct", trust: "client_reported", ...extra });
  it("bugün/7/30 gün pencereleri, sayaç ağırlığı ve dağılımlar", () => {
    const s = aggregateVisits([row(20260315, { count: 3 }), row(20260310), row(20260220), row(20260101, { deviceCat: "desktop", source: "other" })], now);
    expect(s).toMatchObject({ total: 6, today: 3, last7: 4, last30: 5, uniqueSessions: 4 });
    expect(s.device).toEqual([{ key: "mobile", n: 5 }, { key: "desktop", n: 1 }]);
    expect(s.daily).toHaveLength(14); expect(s.daily.at(-1)).toEqual({ dayKey: 20260315, n: 3 });
  });
  it("boş liste sıfır döndürür", () => { expect(aggregateVisits([], now)).toMatchObject({ total: 0, today: 0, last7: 0, last30: 0, device: [] }); });
});
