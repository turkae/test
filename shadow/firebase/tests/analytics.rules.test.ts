import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, Timestamp, updateDoc, where } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { admin, anon, auditedBatch, basePrivacy, closeEnv, getEnv, registered, seed, seedWorld, serverTimestamp, todayKey, ts, ttl, unauth } from "./helpers";

let e: RulesTestEnvironment;
beforeAll(async () => { e = await getEnv(); });
afterAll(closeEnv);
beforeEach(async () => { await e.clearFirestore(); await seedWorld(e); });

const V = "visitor1";
const day = () => todayKey();
const vid = (session = V, profile = "u1") => `${session}_${profile}_${day()}`;
const visit = (o: Record<string, unknown> = {}) => ({
  profileUid: "u1", visitorSession: V, dayKey: day(), firstAt: serverTimestamp(), lastAt: serverTimestamp(), count: 1,
  deviceCat: "mobile", osCat: "android", browserCat: "chrome", screenCat: "small", source: "instagram", trust: "client_reported", expireAt: ttl(180), ...o,
});

describe("visits — oluşturma", () => {
  it("anonim ziyaretçi kategorik ziyaret kaydı oluşturur", async () => { await assertSucceeds(setDoc(doc(anon(e, V), "visits", vid()), visit())); });
  it("kayıtlı kullanıcı da (kimliksiz) ziyaret kaydı oluşturur", async () => { await assertSucceeds(setDoc(doc(registered(e, "u2"), "visits", vid("u2")), visit({ visitorSession: "u2" }))); });
  it("girişsiz ziyaret yazamaz", async () => { await assertFails(setDoc(doc(unauth(e), "visits", vid()), visit())); });
  it("IP, konum, parmak izi, user-agent, kimlik alanları reddedilir", async () => {
    let i = 0;
    for (const f of [{ ip: "1.2.3.4" }, { lat: 1, lng: 2 }, { fingerprint: "abc" }, { userAgent: "Mozilla" }, { city: "Ankara" }, { email: "a@b.c" }]) {
      const s = "vx" + i++; await assertFails(setDoc(doc(anon(e, s), "visits", vid(s)), visit({ visitorSession: s, ...f })));
    }
  });
  it("kategori dışı değerler ve trust yükseltmesi reddedilir", async () => {
    await assertFails(setDoc(doc(anon(e, V), "visits", vid()), visit({ osCat: "Windows 11 22H2" })));
    await assertFails(setDoc(doc(anon(e, V), "visits", vid()), visit({ source: "https://evil.com" })));
    await assertFails(setDoc(doc(anon(e, V), "visits", vid()), visit({ trust: "server_verified" })));
  });
  it("kimlik uydurma: başka oturum adına, yanlış id, yanlış gün reddedilir", async () => {
    await assertFails(setDoc(doc(anon(e, V), "visits", vid()), visit({ visitorSession: "baskasi" })));
    await assertFails(setDoc(doc(anon(e, V), "visits", "rastgele_id"), visit()));
    await assertFails(setDoc(doc(anon(e, V), "visits", `${V}_u1_20200101`), visit({ dayKey: 20200101 })));
  });
  it("sayaç şişirilemez: count>1 ve sahte zaman reddedilir", async () => {
    await assertFails(setDoc(doc(anon(e, V), "visits", vid()), visit({ count: 500 })));
    await assertFails(setDoc(doc(anon(e, V), "visits", vid()), visit({ firstAt: Timestamp.fromMillis(1000) })));
  });
  it("kendi profilini ziyaret kaydı oluşturamaz", async () => { await assertFails(setDoc(doc(registered(e, "u1"), "visits", vid("u1")), visit({ visitorSession: "u1" }))); });
  it("aktif olmayan hesabın profili için ziyaret yazılamaz", async () => {
    for (const p of ["u3", "u4", "u5"]) await assertFails(setDoc(doc(anon(e, V), "visits", vid(V, p)), visit({ profileUid: p })));
  });
  it("profil sahibi ziyaret kaydını kapattıysa (trackVisits=false) yazılamaz — veri minimizasyonu", async () => {
    await seed(e, (db) => updateDoc(doc(db, "profiles", "u1"), { privacy: { ...basePrivacy, trackVisits: false } }));
    await assertFails(setDoc(doc(anon(e, V), "visits", vid()), visit()));
  });
  it("aynı ziyaretçi/profil/gün için ikinci create reddedilir (yalnızca update yolu)", async () => {
    await assertSucceeds(setDoc(doc(anon(e, V), "visits", vid()), visit()));
    await assertFails(setDoc(doc(anon(e, V), "visits", vid()), visit()));
  });
});

describe("saklama süresi (KVKK / TTL)", () => {
  it("ziyaret kaydı expireAt olmadan, çok uzun veya geçmiş süreyle yazılamaz", async () => {
    const { expireAt: _x, ...noTtl } = visit(); void _x;
    await assertFails(setDoc(doc(anon(e, V), "visits", vid()), noTtl));
    await assertFails(setDoc(doc(anon(e, V), "visits", vid()), visit({ expireAt: ttl(3650) })));
    await assertFails(setDoc(doc(anon(e, V), "visits", vid()), visit({ expireAt: ttl(-1) })));
    await assertSucceeds(setDoc(doc(anon(e, V), "visits", vid()), visit({ expireAt: ttl(180) })));
  });
  it("aktivite (365 gün) ve güvenlik olayı (180 gün) için süre zorunlu ve sınırlıdır", async () => {
    const act = { uid: "u2", type: "login", result: "success", ts: serverTimestamp(), trust: "client_reported" };
    await assertFails(setDoc(doc(registered(e, "u2"), "user_activity", "t1"), act));
    await assertFails(setDoc(doc(registered(e, "u2"), "user_activity", "t2"), { ...act, expireAt: ttl(2000) }));
    await assertSucceeds(setDoc(doc(registered(e, "u2"), "user_activity", "t3"), { ...act, expireAt: ttl(365) }));
    const sec = { type: "rate_limit_hit", severity: "low", actorUid: "u2", result: "blocked", ts: serverTimestamp(), reviewed: false, trust: "client_reported" };
    await assertFails(setDoc(doc(registered(e, "u2"), "security_events", "t4"), sec));
    await assertFails(setDoc(doc(registered(e, "u2"), "security_events", "t5"), { ...sec, expireAt: ttl(9999) }));
    await assertSucceeds(setDoc(doc(registered(e, "u2"), "security_events", "t6"), { ...sec, expireAt: ttl(180) }));
  });
});

describe("visits — 'Kim baktı?' kimliği yalnızca açık izinle", () => {
  it("anonim ziyaretçi visitorUid yazamaz", async () => { await assertFails(setDoc(doc(anon(e, V), "visits", vid()), visit({ visitorUid: V }))); });
  it("izni açmamış kayıtlı kullanıcı visitorUid yazamaz", async () => {
    await assertFails(setDoc(doc(registered(e, "u2"), "visits", vid("u2")), visit({ visitorSession: "u2", visitorUid: "u2" })));
  });
  it("showAsVisitor=true olan kayıtlı kullanıcı kendi kimliğini yazabilir", async () => {
    await assertSucceeds(setDoc(doc(registered(e, "u6"), "visits", vid("u6")), visit({ visitorSession: "u6", visitorUid: "u6" })));
  });
  it("başka birinin kimliği visitorUid olarak yazılamaz", async () => {
    await assertFails(setDoc(doc(registered(e, "u6"), "visits", vid("u6")), visit({ visitorSession: "u6", visitorUid: "u2" })));
  });
});

describe("visits — güncelleme / silme / okuma", () => {
  beforeEach(async () => { await seed(e, (db) => setDoc(doc(db, "visits", vid()), visit({ firstAt: ts(120000), lastAt: ts(120000) }))); });
  it("ziyaretçi tekrar ziyaret sayacını +1 artırır (30 sn sonra)", async () => {
    await assertSucceeds(updateDoc(doc(anon(e, V), "visits", vid()), { count: 2, lastAt: serverTimestamp() }));
  });
  it("sayaç +1'den fazla artırılamaz; 30 sn dolmadan tekrar artırılamaz", async () => {
    await assertFails(updateDoc(doc(anon(e, V), "visits", vid()), { count: 10, lastAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(anon(e, V), "visits", vid()), { count: 2, lastAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(anon(e, V), "visits", vid()), { count: 3, lastAt: serverTimestamp() }));
  });
  it("oturum süresi bir kez artarak yazılır; azaltılamaz; aralık dışı reddedilir", async () => {
    await assertSucceeds(updateDoc(doc(anon(e, V), "visits", vid()), { durationSec: 40 }));
    await assertFails(updateDoc(doc(anon(e, V), "visits", vid()), { durationSec: 10 }));
    await assertFails(updateDoc(doc(anon(e, V), "visits", vid()), { durationSec: 99999 }));
  });
  it("başka ziyaretçi ve profil sahibi ziyaret kaydını güncelleyemez", async () => {
    await assertFails(updateDoc(doc(anon(e, "yabanci"), "visits", vid()), { durationSec: 5 }));
    await assertFails(updateDoc(doc(registered(e, "u1"), "visits", vid()), { count: 9 }));
  });
  it("profil sahibi kendi profilinin ziyaret kayıtlarını siler; başkası silemez", async () => {
    await assertFails(deleteDoc(doc(registered(e, "u2"), "visits", vid())));
    await assertFails(deleteDoc(doc(anon(e, V), "visits", vid())));
    await assertSucceeds(deleteDoc(doc(registered(e, "u1"), "visits", vid())));
  });
  it("admin okuyabilir ama fiziksel silemez/değiştiremez", async () => {
    await assertSucceeds(getDocs(collection(admin(e), "visits")));
    await assertFails(deleteDoc(doc(admin(e), "visits", vid())));
    await assertFails(updateDoc(doc(admin(e), "visits", vid()), { count: 1 }));
  });
});

describe("analytics_daily", () => {
  const dk = 20260105;
  const agg = (scope: string, uid: string, o: Record<string, unknown> = {}) => ({ scope, dayKey: dk, visits: 10, uniqueVisitors: 4, computedAt: serverTimestamp(), computedBy: uid, trust: "client_derived", ...o });
  it("admin global toplulaştırmayı yazar ve okur", async () => {
    await assertSucceeds(setDoc(doc(admin(e), "analytics_daily", `global_${dk}`), agg("global", "admin1", { messages: 5, registrations: 2 })));
    await assertSucceeds(getDoc(doc(admin(e), "analytics_daily", `global_${dk}`)));
  });
  it("normal kullanıcı global kapsamı yazamaz/okuyamaz", async () => {
    await assertFails(setDoc(doc(registered(e, "u1"), "analytics_daily", `global_${dk}`), agg("global", "u1")));
    await seed(e, (db) => setDoc(doc(db, "analytics_daily", `global_${dk}`), agg("global", "admin1", { computedAt: ts() })));
    await assertFails(getDoc(doc(registered(e, "u1"), "analytics_daily", `global_${dk}`)));
  });
  it("Premium sahip kendi kapsamını yazar/okur; Premium olmayan yazamaz; başkasının kapsamı yazılamaz", async () => {
    await assertSucceeds(setDoc(doc(registered(e, "u1"), "analytics_daily", `u1_${dk}`), agg("u1", "u1")));
    await assertSucceeds(getDoc(doc(registered(e, "u1"), "analytics_daily", `u1_${dk}`)));
    await assertFails(setDoc(doc(registered(e, "u2"), "analytics_daily", `u2_${dk}`), agg("u2", "u2")));
    await assertFails(setDoc(doc(registered(e, "u1"), "analytics_daily", `u2_${dk}`), agg("u2", "u1")));
    await assertFails(getDoc(doc(registered(e, "u2"), "analytics_daily", `u1_${dk}`)));
  });
  it("negatif/aşırı sayılar, yanlış trust, uyumsuz id, sahte computedBy reddedilir", async () => {
    const a = admin(e);
    await assertFails(setDoc(doc(a, "analytics_daily", `global_${dk}`), agg("global", "admin1", { visits: -1 })));
    await assertFails(setDoc(doc(a, "analytics_daily", `global_${dk}`), agg("global", "admin1", { visits: 999999999999 })));
    await assertFails(setDoc(doc(a, "analytics_daily", `global_${dk}`), agg("global", "admin1", { trust: "server_verified" })));
    await assertFails(setDoc(doc(a, "analytics_daily", "global_1"), agg("global", "admin1")));
    await assertFails(setDoc(doc(a, "analytics_daily", `global_${dk}`), agg("global", "baskasi")));
  });
  it("silinemez; girişsiz/anonim erişemez", async () => {
    await seed(e, (db) => setDoc(doc(db, "analytics_daily", `global_${dk}`), agg("global", "admin1", { computedAt: ts() })));
    await assertFails(deleteDoc(doc(admin(e), "analytics_daily", `global_${dk}`)));
    await assertFails(getDoc(doc(unauth(e), "analytics_daily", `global_${dk}`)));
    await assertFails(getDoc(doc(anon(e, "a"), "analytics_daily", `global_${dk}`)));
  });
});

describe("user_activity", () => {
  const act = (uid: string, o: Record<string, unknown> = {}) => ({ uid, type: "login", result: "success", ts: serverTimestamp(), trust: "client_reported", expireAt: ttl(365), ...o });
  it("kullanıcı kendi olayını yazar, kendi olaylarını okur/siler", async () => {
    await assertSucceeds(setDoc(doc(registered(e, "u2"), "user_activity", "ev1"), act("u2")));
    await assertSucceeds(getDoc(doc(registered(e, "u2"), "user_activity", "ev1")));
    await assertSucceeds(getDocs(query(collection(registered(e, "u2"), "user_activity"), where("uid", "==", "u2"))));
    await assertSucceeds(deleteDoc(doc(registered(e, "u2"), "user_activity", "ev1")));
  });
  it("anonim oturum anonim mesaj olayını kendi UID'siyle yazar", async () => {
    await assertSucceeds(setDoc(doc(anon(e, V), "user_activity", "ev2"), act(V, { type: "message_sent" })));
  });
  it("başkası adına olay yazılamaz; bilinmeyen tür ve ek alan reddedilir", async () => {
    await assertFails(setDoc(doc(registered(e, "u2"), "user_activity", "ev1"), act("u1")));
    await assertFails(setDoc(doc(registered(e, "u2"), "user_activity", "ev1"), act("u2", { type: "keylogger" })));
    await assertFails(setDoc(doc(registered(e, "u2"), "user_activity", "ev1"), act("u2", { ip: "1.1.1.1" })));
    await assertFails(setDoc(doc(registered(e, "u2"), "user_activity", "ev1"), act("u2", { ts: Timestamp.fromMillis(1) })));
  });
  it("olaylar değiştirilemez; başkası okuyamaz/silemez; girişsiz yazamaz; admin okur", async () => {
    await seed(e, (db) => setDoc(doc(db, "user_activity", "ev9"), act("u1", { ts: ts() })));
    await assertFails(updateDoc(doc(registered(e, "u1"), "user_activity", "ev9"), { result: "failure" }));
    await assertFails(getDoc(doc(registered(e, "u2"), "user_activity", "ev9")));
    await assertFails(deleteDoc(doc(registered(e, "u2"), "user_activity", "ev9")));
    await assertFails(setDoc(doc(unauth(e), "user_activity", "ev1"), act("u1")));
    await assertSucceeds(getDoc(doc(admin(e), "user_activity", "ev9")));
    await assertFails(deleteDoc(doc(admin(e), "user_activity", "ev9")));
  });
});

describe("security_events", () => {
  const sec = (uid: string, o: Record<string, unknown> = {}) => ({ type: "rate_limit_hit", severity: "low", actorUid: uid, result: "blocked", ts: serverTimestamp(), reviewed: false, trust: "client_reported", expireAt: ttl(180), ...o });
  it("istemci kendi güvenlik olayını bildirir (anonim dahil)", async () => {
    await assertSucceeds(setDoc(doc(registered(e, "u2"), "security_events", "s1"), sec("u2")));
    await assertSucceeds(setDoc(doc(anon(e, V), "security_events", "s2"), sec(V, { type: "spam_suspected" })));
  });
  it("başkası adına, önceden 'reviewed', sahte trust veya ek alanla bildirilemez", async () => {
    await assertFails(setDoc(doc(registered(e, "u2"), "security_events", "s1"), sec("u1")));
    await assertFails(setDoc(doc(registered(e, "u2"), "security_events", "s1"), sec("u2", { reviewed: true })));
    await assertFails(setDoc(doc(registered(e, "u2"), "security_events", "s1"), sec("u2", { trust: "server_verified" })));
    await assertFails(setDoc(doc(registered(e, "u2"), "security_events", "s1"), sec("u2", { ip: "1.1.1.1" })));
    await assertFails(setDoc(doc(registered(e, "u2"), "security_events", "s1"), sec("u2", { type: "admin_breach" })));
  });
  it("olayları yalnızca admin okur; kullanıcı kendi bildirdiğini bile okuyamaz", async () => {
    await seed(e, (db) => setDoc(doc(db, "security_events", "s9"), sec("u2", { ts: ts() })));
    await assertFails(getDoc(doc(registered(e, "u2"), "security_events", "s9")));
    await assertFails(getDocs(collection(registered(e, "u2"), "security_events")));
    await assertSucceeds(getDocs(collection(admin(e), "security_events")));
  });
  it("kullanıcı olayı değiştiremez/silemez (kanıt silme/inceleme işaretleme)", async () => {
    await seed(e, (db) => setDoc(doc(db, "security_events", "s9"), sec("u2", { ts: ts() })));
    await assertFails(updateDoc(doc(registered(e, "u2"), "security_events", "s9"), { reviewed: true }));
    await assertFails(deleteDoc(doc(registered(e, "u2"), "security_events", "s9")));
  });
  it("admin incelemeyi yalnızca audit'li işaretler; fiziksel silemez", async () => {
    await seed(e, (db) => setDoc(doc(db, "security_events", "s9"), sec("u2", { ts: ts() })));
    const a = admin(e);
    await assertSucceeds(auditedBatch(a, { target: "security_events/s9", action: "security_event_review", writes: (b, id) => b.update(doc(a, "security_events", "s9"), { reviewed: true, reviewNote: "temiz", auditId: id }) }));
    await assertFails(updateDoc(doc(a, "security_events", "s9"), { reviewed: false, auditId: "yok" }));
    await assertFails(deleteDoc(doc(a, "security_events", "s9")));
  });
});
