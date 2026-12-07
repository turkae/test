import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, Timestamp, updateDoc, where } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import {
  admin, anon, auditedBatch, basePrivacy, closeEnv, getEnv, registered, seed, sendBatch, seedWorld, serverTimestamp, todayKey, ts, unauth, writeBatch,
} from "./helpers";

let e: RulesTestEnvironment;
beforeAll(async () => { e = await getEnv(); });
afterAll(closeEnv);
beforeEach(async () => { await e.clearFirestore(); await seedWorld(e); });

const S = "anonS1";  // anonim gönderen oturumu
const seedMsg = (id = "m1", o: Record<string, unknown> = {}) =>
  seed(e, async (db) => {
    await setDoc(doc(db, "messages", id), { recipientUid: "u1", senderSession: S, body: "selam", createdAt: ts(60000), favorite: false, archived: false, modStatus: "ok", ...o });
    await setDoc(doc(db, "message_hints", id), { recipientUid: "u1", senderSession: S, deviceCat: "mobile", osCat: "ios", browserCat: "safari", screenCat: "small", source: "snapchat", sentAt: ts(60000), trust: "client_reported" });
  });

describe("mesaj GÖNDERME", () => {
  it("anonim oturum aktif alıcıya mesaj gönderebilir", async () => { await assertSucceeds(sendBatch(anon(e, S), { msgId: "m1", sender: S, recipient: "u1" })); });
  it("kayıtlı hesap mesaj GÖNDEREMEZ (gerçek kimlik senderSession olamaz)", async () => {
    await assertFails(sendBatch(registered(e, "u2"), { msgId: "m1", sender: "u2", recipient: "u1" }));
  });
  it("girişsiz mesaj gönderemez", async () => { await assertFails(sendBatch(unauth(e) as never, { msgId: "m1", sender: S, recipient: "u1" })); });
  it("senderSession başka bir UID olamaz (taklit)", async () => {
    await assertFails(sendBatch(anon(e, S), { msgId: "m1", sender: S, recipient: "u1", msg: { senderSession: "baskasi" } }));
  });
  it("hız sınırı belgesi olmadan gönderilemez", async () => { await assertFails(sendBatch(anon(e, S), { msgId: "m1", sender: S, recipient: "u1", limit: null })); });
  it("hız sınırı belgesi başka mesaja işaret ederse reddedilir", async () => {
    await assertFails(sendBatch(anon(e, S), { msgId: "m1", sender: S, recipient: "u1", limit: { lastMessageId: "baska" } }));
  });
  it("ipucu (message_hints) olmadan gönderilemez", async () => { await assertFails(sendBatch(anon(e, S), { msgId: "m1", sender: S, recipient: "u1", hint: null })); });
  it("tek hız artışıyla iki mesaj gönderilemez", async () => {
    const db = anon(e, S); const b = writeBatch(db);
    for (const id of ["m1", "m2"]) {
      b.set(doc(db, "messages", id), { recipientUid: "u1", senderSession: S, body: "x" + id, createdAt: serverTimestamp(), favorite: false, archived: false, modStatus: "ok" });
      b.set(doc(db, "message_hints", id), { recipientUid: "u1", senderSession: S, deviceCat: "mobile", osCat: "ios", browserCat: "safari", screenCat: "small", source: "direct", sentAt: serverTimestamp(), trust: "client_reported" });
    }
    b.set(doc(db, "sender_limits", S), { lastSentAt: serverTimestamp(), lastMessageId: "m1", dayKey: todayKey(), dayCount: 1 });
    await assertFails(b.commit());
  });
  it("gövde: boş, yalnızca boşluk, 501 karakter reddedilir; 500 karakter kabul", async () => {
    await assertFails(sendBatch(anon(e, S), { msgId: "m1", sender: S, recipient: "u1", body: "" }));
    await assertFails(sendBatch(anon(e, S), { msgId: "m2", sender: S, recipient: "u1", body: "    " }));
    await assertFails(sendBatch(anon(e, S), { msgId: "m3", sender: S, recipient: "u1", body: "x".repeat(501) }));
    await assertSucceeds(sendBatch(anon(e, S), { msgId: "m4", sender: S, recipient: "u1", body: "x".repeat(500) }));
  });
  it("sahte alanlar reddedilir: gerçek kimlik, IP, favorite=true, reply, readAt, modStatus", async () => {
    const cases: Record<string, unknown>[] = [{ senderUid: "gercek" }, { ip: "1.2.3.4" }, { favorite: true }, { reply: { text: "x", at: serverTimestamp() } }, { readAt: serverTimestamp() }, { modStatus: "removed" }, { archived: true }];
    let i = 0;
    for (const msg of cases) await assertFails(sendBatch(anon(e, "s" + i), { msgId: "mx" + i++, sender: "s" + (i - 1), recipient: "u1", msg }));
  });
  it("createdAt sahte olamaz", async () => {
    await assertFails(sendBatch(anon(e, S), { msgId: "m1", sender: S, recipient: "u1", msg: { createdAt: Timestamp.fromMillis(1) } }));
  });
  it("alıcı aktif değilse (askıda/donmuş/yasaklı/yok) gönderilemez", async () => {
    for (const [i, r] of ["u3", "u4", "u5", "yokboyle"].entries()) await assertFails(sendBatch(anon(e, "s" + i), { msgId: "m" + i, sender: "s" + i, recipient: r }));
  });
  it("mesaj kabulünü kapatan alıcıya gönderilemez", async () => {
    await seed(e, (db) => updateDoc(doc(db, "profiles", "u2"), { privacy: { ...basePrivacy, acceptingMessages: false } }));
    await assertFails(sendBatch(anon(e, S), { msgId: "m1", sender: S, recipient: "u2" }));
  });
  it("alıcı tarafından engellenen oturum gönderemez", async () => {
    await seed(e, (db) => setDoc(doc(db, "blocked_users", "u1_" + S), { ownerUid: "u1", blockedSession: S, messageId: "x", createdAt: ts() }));
    await assertFails(sendBatch(anon(e, S), { msgId: "m1", sender: S, recipient: "u1" }));
    await assertSucceeds(sendBatch(anon(e, "baskaOturum"), { msgId: "m2", sender: "baskaOturum", recipient: "u1" }));  // yalnızca o oturum engelli
  });
  it("admin'in yasakladığı oturum gönderemez (active=true); kaldırılınca gönderebilir", async () => {
    await seed(e, (db) => setDoc(doc(db, "sender_bans", S), { active: true, reason: "spam", updatedAt: ts(), auditId: "seed" }));
    await assertFails(sendBatch(anon(e, S), { msgId: "m1", sender: S, recipient: "u1" }));
    await seed(e, (db) => setDoc(doc(db, "sender_bans", S), { active: false, reason: "affedildi", updatedAt: ts(), auditId: "seed" }));
    await assertSucceeds(sendBatch(anon(e, S), { msgId: "m2", sender: S, recipient: "u1" }));
  });
  it("hazır soru kimliği (questionId) kabul edilir, uzunu reddedilir", async () => {
    await assertSucceeds(sendBatch(anon(e, S), { msgId: "m1", sender: S, recipient: "u1", msg: { questionId: "q_ilk_izlenim" } }));
    await assertFails(sendBatch(anon(e, "s2"), { msgId: "m2", sender: "s2", recipient: "u1", msg: { questionId: "q".repeat(41) } }));
  });
  it("bakım modu ve hız sınırı dışında kendine mesaj: anonim oturumun profili yoktur (alıcı olamaz)", async () => {
    await assertFails(sendBatch(anon(e, "u2x"), { msgId: "m1", sender: "u2x", recipient: "u2x" }));
  });
});

describe("HIZ SINIRI (sender_limits)", () => {
  const lim = (o: Record<string, unknown> = {}) => ({ lastSentAt: ts(25000), lastMessageId: "eski", dayKey: todayKey(), dayCount: 3, ...o });
  it("bekleme süresi (20 sn) dolmadan ikinci mesaj reddedilir", async () => {
    await assertSucceeds(sendBatch(anon(e, S), { msgId: "m1", sender: S, recipient: "u1" }));
    await assertFails(sendBatch(anon(e, S), { msgId: "m2", sender: S, recipient: "u1", dayCount: 2 }));
  });
  it("bekleme süresi dolduktan sonra sayaç +1 ile gönderilir", async () => {
    await seed(e, (db) => setDoc(doc(db, "sender_limits", S), lim()));
    await assertSucceeds(sendBatch(anon(e, S), { msgId: "m2", sender: S, recipient: "u1", dayCount: 4 }));
  });
  it("sayaç +1'den fazla veya aynı kalarak yazılamaz (sıfırlama dahil)", async () => {
    await seed(e, (db) => setDoc(doc(db, "sender_limits", S), lim()));
    await assertFails(sendBatch(anon(e, S), { msgId: "m2", sender: S, recipient: "u1", dayCount: 3 }));
    await assertFails(sendBatch(anon(e, S), { msgId: "m3", sender: S, recipient: "u1", dayCount: 9 }));
    await assertFails(sendBatch(anon(e, S), { msgId: "m4", sender: S, recipient: "u1", dayCount: 1 }));
  });
  it("günlük 30 mesaj sınırı aşılamaz", async () => {
    await seed(e, (db) => setDoc(doc(db, "sender_limits", S), lim({ dayCount: 30 })));
    await assertFails(sendBatch(anon(e, S), { msgId: "m2", sender: S, recipient: "u1", dayCount: 31 }));
  });
  it("yeni günde sayaç 1'e döner", async () => {
    await seed(e, (db) => setDoc(doc(db, "sender_limits", S), lim({ dayKey: 20200101, dayCount: 30 })));
    await assertSucceeds(sendBatch(anon(e, S), { msgId: "m2", sender: S, recipient: "u1", dayCount: 1 }));
  });
  it("sayaç belgesi silinerek sıfırlanamaz; başkasının sayacı yazılamaz/okunamaz", async () => {
    await seed(e, (db) => setDoc(doc(db, "sender_limits", S), lim()));
    await assertFails(deleteDoc(doc(anon(e, S), "sender_limits", S)));
    await assertFails(setDoc(doc(anon(e, "bsk"), "sender_limits", S), lim()));
    await assertFails(getDoc(doc(anon(e, "bsk"), "sender_limits", S)));
    await assertSucceeds(getDoc(doc(anon(e, S), "sender_limits", S)));
  });
  it("kayıtlı hesap sayaç belgesi yazamaz", async () => {
    await assertFails(setDoc(doc(registered(e, "u2"), "sender_limits", "u2"), { lastSentAt: serverTimestamp(), lastMessageId: "m", dayKey: todayKey(), dayCount: 1 }));
  });
});

describe("mesaj OKUMA (gizlilik)", () => {
  beforeEach(async () => { await seedMsg(); });
  it("alıcı kendi mesajını okur ve listeler", async () => {
    await assertSucceeds(getDoc(doc(registered(e, "u1"), "messages", "m1")));
    await assertSucceeds(getDocs(query(collection(registered(e, "u1"), "messages"), where("recipientUid", "==", "u1"))));
  });
  it("başka kullanıcı mesajı okuyamaz / sorgulayamaz", async () => {
    await assertFails(getDoc(doc(registered(e, "u2"), "messages", "m1")));
    await assertFails(getDocs(query(collection(registered(e, "u2"), "messages"), where("recipientUid", "==", "u1"))));
    await assertFails(getDocs(collection(registered(e, "u2"), "messages")));
  });
  it("gönderen (kendi gönderdiğini bile) okuyamaz", async () => {
    await assertFails(getDoc(doc(anon(e, S), "messages", "m1")));
    await assertFails(getDocs(query(collection(anon(e, S), "messages"), where("senderSession", "==", S))));
  });
  it("girişsiz ve başka anonim oturum okuyamaz", async () => {
    await assertFails(getDoc(doc(unauth(e), "messages", "m1")));
    await assertFails(getDoc(doc(anon(e, "x"), "messages", "m1")));
  });
  it("askıdaki alıcı kendi mesajlarını okuyabilir (erişim hakkı)", async () => {
    await seed(e, (db) => setDoc(doc(db, "messages", "m3"), { recipientUid: "u3", senderSession: S, body: "x", createdAt: ts(), favorite: false, archived: false, modStatus: "ok" }));
    await assertSucceeds(getDoc(doc(registered(e, "u3"), "messages", "m3")));
  });
  it("admin okuyabilir", async () => { await assertSucceeds(getDoc(doc(admin(e), "messages", "m1"))); await assertSucceeds(getDocs(collection(admin(e), "messages"))); });
});

describe("mesaj DEĞİŞTİRME / SİLME", () => {
  beforeEach(async () => { await seedMsg(); });
  const rc = () => registered(e, "u1");
  it("alıcı favori, arşiv, okundu ve cevap işlemlerini yapar", async () => {
    await assertSucceeds(updateDoc(doc(rc(), "messages", "m1"), { favorite: true }));
    await assertSucceeds(updateDoc(doc(rc(), "messages", "m1"), { archived: true }));
    await assertSucceeds(updateDoc(doc(rc(), "messages", "m1"), { readAt: serverTimestamp() }));
    await assertSucceeds(updateDoc(doc(rc(), "messages", "m1"), { reply: { text: "Teşekkürler!", at: serverTimestamp() } }));
  });
  it("alıcı gövdeyi, göndereni, alıcıyı, zamanı ve moderasyon durumunu DEĞİŞTİREMEZ", async () => {
    for (const f of [{ body: "değişti" }, { senderSession: "x" }, { recipientUid: "u2" }, { createdAt: serverTimestamp() }, { modStatus: "removed" }, { modStatus: "flagged" }, { auditId: "x" }])
      await assertFails(updateDoc(doc(rc(), "messages", "m1"), f));
  });
  it("okundu damgası sahte veya tekrar yazılamaz; cevap biçimi/uzunluğu doğrulanır", async () => {
    await assertFails(updateDoc(doc(rc(), "messages", "m1"), { readAt: Timestamp.fromMillis(5) }));
    await assertSucceeds(updateDoc(doc(rc(), "messages", "m1"), { readAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(rc(), "messages", "m1"), { readAt: serverTimestamp() }));
    await assertFails(updateDoc(doc(rc(), "messages", "m1"), { reply: { text: "x".repeat(501), at: serverTimestamp() } }));
    await assertFails(updateDoc(doc(rc(), "messages", "m1"), { reply: { text: "  ", at: serverTimestamp() } }));
    await assertFails(updateDoc(doc(rc(), "messages", "m1"), { reply: { text: "ok", at: serverTimestamp(), by: "u1" } }));
    await assertFails(updateDoc(doc(rc(), "messages", "m1"), { favorite: "evet" }));
  });
  it("gönderen mesajı değiştiremez/silemez", async () => {
    await assertFails(updateDoc(doc(anon(e, S), "messages", "m1"), { body: "yeni" }));
    await assertFails(deleteDoc(doc(anon(e, S), "messages", "m1")));
  });
  it("başka kullanıcı güncelleyemez/silemez", async () => {
    await assertFails(updateDoc(doc(registered(e, "u2"), "messages", "m1"), { favorite: true }));
    await assertFails(deleteDoc(doc(registered(e, "u2"), "messages", "m1")));
  });
  it("alıcı kendi mesajını siler", async () => { await assertSucceeds(deleteDoc(doc(rc(), "messages", "m1"))); });
  it("askıdaki alıcı güncelleyemez ve silemez; donmuş alıcı silebilir", async () => {
    await seed(e, async (db) => {
      for (const u of ["u3", "u4"]) await setDoc(doc(db, "messages", "m" + u), { recipientUid: u, senderSession: S, body: "x", createdAt: ts(), favorite: false, archived: false, modStatus: "ok" });
    });
    await assertFails(updateDoc(doc(registered(e, "u3"), "messages", "mu3"), { favorite: true }));
    await assertFails(deleteDoc(doc(registered(e, "u3"), "messages", "mu3")));
    await assertSucceeds(deleteDoc(doc(registered(e, "u4"), "messages", "mu4")));
  });
  it("admin moderasyonu yalnızca audit'li: 'removed' + gövde '[removed]'", async () => {
    const a = admin(e);
    await assertSucceeds(auditedBatch(a, { target: "messages/m1", action: "message_moderate", writes: (b, id) => b.update(doc(a, "messages", "m1"), { modStatus: "removed", body: "[removed]", auditId: id }) }));
    await assertFails(updateDoc(doc(a, "messages", "m1"), { modStatus: "ok", auditId: "yok" }));
  });
  it("admin gövdeyi serbest metinle değiştiremez; mesajı fiziksel silemez", async () => {
    const a = admin(e);
    await assertFails(auditedBatch(a, { target: "messages/m1", action: "message_moderate", writes: (b, id) => b.update(doc(a, "messages", "m1"), { modStatus: "removed", body: "uydurma metin", auditId: id }) }));
    await assertFails(deleteDoc(doc(a, "messages", "m1")));
  });
});

describe("GÖNDEREN İPUÇLARI (message_hints) — Premium kapısı + gizlilik", () => {
  const hint = (extra: Record<string, unknown> = {}) => ({ deviceCat: "mobile", osCat: "android", browserCat: "chrome", screenCat: "small", source: "direct", ...extra });
  it("gönderim sırasında yazılan ipucu yalnızca izin verilen kategorileri içerir", async () => {
    await assertSucceeds(sendBatch(anon(e, S), { msgId: "m1", sender: S, recipient: "u1", hint: hint() }));
  });
  it("IP, kesin konum, parmak izi, kullanıcı adı alanları YAZILAMAZ", async () => {
    let i = 0;
    for (const f of [{ ip: "1.1.1.1" }, { lat: 41, lng: 29 }, { fingerprint: "abc" }, { userAgent: "Mozilla/5.0 ..." }, { realName: "x" }, { city: "İstanbul" }])
      await assertFails(sendBatch(anon(e, "h" + i), { msgId: "h" + i++, sender: "h" + (i - 1), recipient: "u1", hint: hint(f) }));
  });
  it("kategori dışı değerler reddedilir", async () => {
    await assertFails(sendBatch(anon(e, S), { msgId: "m1", sender: S, recipient: "u1", hint: hint({ osCat: "Windows 11 Build 22631" }) }));
  });
  it("trust alanı 'verified' gibi yükseltilemez", async () => {
    await assertFails(sendBatch(anon(e, S), { msgId: "m1", sender: S, recipient: "u1", hint: hint({ trust: "server_verified" }) }));
  });
  it("bölge ipucu yalnızca açık izinle ve yalnızca dil + saat dilimi (kesin konum değil)", async () => {
    await assertSucceeds(sendBatch(anon(e, "r1"), { msgId: "r1", sender: "r1", recipient: "u1", hint: hint({ regionConsent: true, lang: "tr-TR", tzOffsetMin: 180 }) }));
    await assertFails(sendBatch(anon(e, "r2"), { msgId: "r2", sender: "r2", recipient: "u1", hint: hint({ lang: "tr", tzOffsetMin: 180 }) }));              // izin yok
    await assertFails(sendBatch(anon(e, "r3"), { msgId: "r3", sender: "r3", recipient: "u1", hint: hint({ regionConsent: false, lang: "tr", tzOffsetMin: 180 }) }));
    await assertFails(sendBatch(anon(e, "r4"), { msgId: "r4", sender: "r4", recipient: "u1", hint: hint({ regionConsent: true, lang: "tr", tzOffsetMin: 99999 }) }));
  });
  it("Premium alıcı ipuçlarını okur", async () => {
    await seedMsg();
    await assertSucceeds(getDoc(doc(registered(e, "u1"), "message_hints", "m1")));
    await assertSucceeds(getDocs(query(collection(registered(e, "u1"), "message_hints"), where("recipientUid", "==", "u1"))));
  });
  it("Premium OLMAYAN alıcı ipuçlarını okuyamaz (kural düzeyinde kapı)", async () => {
    await seed(e, async (db) => setDoc(doc(db, "message_hints", "m9"), { recipientUid: "u2", senderSession: S, deviceCat: "mobile", osCat: "ios", browserCat: "safari", screenCat: "small", source: "direct", sentAt: ts(), trust: "client_reported" }));
    await assertFails(getDoc(doc(registered(e, "u2"), "message_hints", "m9")));
    await assertFails(getDocs(query(collection(registered(e, "u2"), "message_hints"), where("recipientUid", "==", "u2"))));
  });
  it("gönderen, başka kullanıcı ve girişsiz ipucu okuyamaz; admin okur", async () => {
    await seedMsg();
    await assertFails(getDoc(doc(anon(e, S), "message_hints", "m1")));
    await assertFails(getDoc(doc(registered(e, "u2"), "message_hints", "m1")));
    await assertFails(getDoc(doc(unauth(e), "message_hints", "m1")));
    await assertSucceeds(getDoc(doc(admin(e), "message_hints", "m1")));
  });
  it("ipucu sonradan değiştirilemez; gönderen silemez; alıcı silebilir", async () => {
    await seedMsg();
    await assertFails(updateDoc(doc(anon(e, S), "message_hints", "m1"), { osCat: "linux" }));
    await assertFails(updateDoc(doc(registered(e, "u1"), "message_hints", "m1"), { osCat: "linux" }));
    await assertFails(deleteDoc(doc(anon(e, S), "message_hints", "m1")));
    await assertSucceeds(deleteDoc(doc(registered(e, "u1"), "message_hints", "m1")));
  });
  it("mesajsız (yetim) ipucu oluşturulamaz", async () => {
    await assertFails(setDoc(doc(anon(e, S), "message_hints", "yetim"), { recipientUid: "u1", senderSession: S, ...hint(), sentAt: serverTimestamp(), trust: "client_reported" }));
  });
});

describe("mesaj RAPORLAMA", () => {
  beforeEach(async () => { await seedMsg(); });
  const rep = (o: Record<string, unknown> = {}) => ({ reporterUid: "u1", messageId: "m1", reason: "harassment", note: "rahatsız edici", bodySnapshot: "selam", senderSession: S, status: "open", createdAt: serverTimestamp(), ...o });
  it("alıcı kendi mesajını raporlar (delil kopyası doğrulanır)", async () => { await assertSucceeds(setDoc(doc(registered(e, "u1"), "message_reports", "u1_m1"), rep())); });
  it("başkasının mesajını raporlayamaz", async () => { await assertFails(setDoc(doc(registered(e, "u2"), "message_reports", "u2_m1"), rep({ reporterUid: "u2" }))); });
  it("sahte delil (bodySnapshot/senderSession) reddedilir", async () => {
    await assertFails(setDoc(doc(registered(e, "u1"), "message_reports", "u1_m1"), rep({ bodySnapshot: "uydurma" })));
    await assertFails(setDoc(doc(registered(e, "u1"), "message_reports", "u1_m1"), rep({ senderSession: "masum" })));
  });
  it("doküman kimliği uyumsuzsa, status 'actioned' ise, geçersiz sebep ise reddedilir", async () => {
    await assertFails(setDoc(doc(registered(e, "u1"), "message_reports", "rastgele"), rep()));
    await assertFails(setDoc(doc(registered(e, "u1"), "message_reports", "u1_m1"), rep({ status: "actioned" })));
    await assertFails(setDoc(doc(registered(e, "u1"), "message_reports", "u1_m1"), rep({ reason: "bende_yok" })));
  });
  it("aynı mesaj ikinci kez raporlanıp ezilemez; raporlayan sonradan düzenleyemez/silemez", async () => {
    await assertSucceeds(setDoc(doc(registered(e, "u1"), "message_reports", "u1_m1"), rep()));
    await assertFails(setDoc(doc(registered(e, "u1"), "message_reports", "u1_m1"), rep({ note: "değişti" })));
    await assertFails(updateDoc(doc(registered(e, "u1"), "message_reports", "u1_m1"), { status: "dismissed" }));
    await assertFails(deleteDoc(doc(registered(e, "u1"), "message_reports", "u1_m1")));
  });
  it("anonim ve askıdaki kullanıcı rapor oluşturamaz", async () => {
    await assertFails(setDoc(doc(anon(e, S), "message_reports", S + "_m1"), rep({ reporterUid: S })));
    await seed(e, (db) => setDoc(doc(db, "messages", "m3"), { recipientUid: "u3", senderSession: S, body: "x", createdAt: ts(), favorite: false, archived: false, modStatus: "ok" }));
    await assertFails(setDoc(doc(registered(e, "u3"), "message_reports", "u3_m3"), rep({ reporterUid: "u3", messageId: "m3", bodySnapshot: "x" })));
  });
  it("raporu yalnızca raporlayan ve admin okur", async () => {
    await seed(e, (db) => setDoc(doc(db, "message_reports", "u1_m1"), rep({ createdAt: ts() })));
    await assertSucceeds(getDoc(doc(registered(e, "u1"), "message_reports", "u1_m1")));
    await assertSucceeds(getDoc(doc(admin(e), "message_reports", "u1_m1")));
    await assertFails(getDoc(doc(registered(e, "u2"), "message_reports", "u1_m1")));
    await assertFails(getDoc(doc(anon(e, S), "message_reports", "u1_m1")));
    await assertFails(getDocs(collection(registered(e, "u2"), "message_reports")));
  });
  it("admin raporu audit'li günceller; audit'siz veya serbest alanla güncelleyemez", async () => {
    await seed(e, (db) => setDoc(doc(db, "message_reports", "u1_m1"), rep({ createdAt: ts() })));
    const a = admin(e);
    await assertSucceeds(auditedBatch(a, { target: "message_reports/u1_m1", action: "report_update", writes: (b, id) => b.update(doc(a, "message_reports", "u1_m1"), { status: "actioned", resolution: "uyarıldı", auditId: id }) }));
    await assertFails(updateDoc(doc(a, "message_reports", "u1_m1"), { status: "dismissed", auditId: "yok" }));
    await assertFails(auditedBatch(a, { target: "message_reports/u1_m1", action: "report_update", writes: (b, id) => b.update(doc(a, "message_reports", "u1_m1"), { status: "dismissed", bodySnapshot: "silindi", auditId: id }) }));
  });
});

describe("TEPKİLER (message_reactions)", () => {
  const rx = (o: Record<string, unknown> = {}) => ({ messageId: "m1", reactorUid: "u1", recipientUid: "u1", emojiId: "heart", createdAt: serverTimestamp(), ...o });
  beforeEach(async () => { await seedMsg(); });
  it("alıcı kendi mesajına tepki verir", async () => { await assertSucceeds(setDoc(doc(registered(e, "u1"), "message_reactions", "m1_u1"), rx())); });
  it("başka kullanıcı tepki veremez", async () => { await assertFails(setDoc(doc(registered(e, "u2"), "message_reactions", "m1_u2"), rx({ reactorUid: "u2" }))); });
  it("gönderen yalnızca CEVAPLANMIŞ mesaja tepki verebilir", async () => {
    await assertFails(setDoc(doc(anon(e, S), "message_reactions", "m1_" + S), rx({ reactorUid: S })));
    await seed(e, (db) => updateDoc(doc(db, "messages", "m1"), { reply: { text: "teşekkürler", at: ts() } }));
    await assertSucceeds(setDoc(doc(anon(e, S), "message_reactions", "m1_" + S), rx({ reactorUid: S })));
  });
  it("alıcı tepkileri kapattıysa gönderen tepki veremez", async () => {
    await seed(e, async (db) => { await updateDoc(doc(db, "messages", "m1"), { reply: { text: "x", at: ts() } }); await updateDoc(doc(db, "profiles", "u1"), { privacy: { ...basePrivacy, allowReactions: false } }); });
    await assertFails(setDoc(doc(anon(e, S), "message_reactions", "m1_" + S), rx({ reactorUid: S })));
  });
  it("başka anonim oturum cevaplanmış mesaja bile tepki veremez", async () => {
    await seed(e, (db) => updateDoc(doc(db, "messages", "m1"), { reply: { text: "x", at: ts() } }));
    await assertFails(setDoc(doc(anon(e, "yabanci"), "message_reactions", "m1_yabanci"), rx({ reactorUid: "yabanci" })));
  });
  it("kimlik/emoji/alıcı sahteciliği reddedilir", async () => {
    await assertFails(setDoc(doc(registered(e, "u1"), "message_reactions", "yanlisid"), rx()));
    await assertFails(setDoc(doc(registered(e, "u1"), "message_reactions", "m1_u1"), rx({ emojiId: "💣" })));
    await assertFails(setDoc(doc(registered(e, "u1"), "message_reactions", "m1_u1"), rx({ recipientUid: "u2" })));
  });
  it("tepki sahibi emojiyi değiştirir/siler; diğerleri okuyamaz/değiştiremez", async () => {
    await seed(e, (db) => setDoc(doc(db, "message_reactions", "m1_u1"), rx({ createdAt: ts() })));
    await assertSucceeds(updateDoc(doc(registered(e, "u1"), "message_reactions", "m1_u1"), { emojiId: "fire" }));
    await assertFails(updateDoc(doc(registered(e, "u2"), "message_reactions", "m1_u1"), { emojiId: "sad" }));
    await assertFails(getDoc(doc(registered(e, "u2"), "message_reactions", "m1_u1")));
    await assertFails(deleteDoc(doc(registered(e, "u2"), "message_reactions", "m1_u1")));
    await assertSucceeds(deleteDoc(doc(registered(e, "u1"), "message_reactions", "m1_u1")));
  });
});

describe("ENGELLEME (blocked_users)", () => {
  const blk = (o: Record<string, unknown> = {}) => ({ ownerUid: "u1", blockedSession: S, messageId: "m1", createdAt: serverTimestamp(), ...o });
  beforeEach(async () => { await seedMsg(); });
  it("alıcı, mesajı gönderen oturumu engeller; sonra o oturum mesaj gönderemez", async () => {
    await assertSucceeds(setDoc(doc(registered(e, "u1"), "blocked_users", "u1_" + S), blk()));
    await assertFails(sendBatch(anon(e, S), { msgId: "yeni", sender: S, recipient: "u1" }));
  });
  it("mesajı göndermeyen bir oturum 'engellenmiş' olarak kaydedilemez", async () => {
    await assertFails(setDoc(doc(registered(e, "u1"), "blocked_users", "u1_masum"), blk({ blockedSession: "masum" })));
  });
  it("başkasının mesajı üzerinden engel kaydı oluşturulamaz", async () => {
    await assertFails(setDoc(doc(registered(e, "u2"), "blocked_users", "u2_" + S), blk({ ownerUid: "u2" })));
  });
  it("kimlik uyumsuzluğu reddedilir; engel kaydı güncellenemez", async () => {
    await assertFails(setDoc(doc(registered(e, "u1"), "blocked_users", "rastgele"), blk()));
    await seed(e, (db) => setDoc(doc(db, "blocked_users", "u1_" + S), blk({ createdAt: ts() })));
    await assertFails(updateDoc(doc(registered(e, "u1"), "blocked_users", "u1_" + S), { messageId: "m2" }));
  });
  it("engel kaydını yalnızca sahibi okur/siler; kaldırınca gönderebilir", async () => {
    await seed(e, (db) => setDoc(doc(db, "blocked_users", "u1_" + S), blk({ createdAt: ts() })));
    await assertSucceeds(getDoc(doc(registered(e, "u1"), "blocked_users", "u1_" + S)));
    await assertFails(getDoc(doc(registered(e, "u2"), "blocked_users", "u1_" + S)));
    await assertFails(getDoc(doc(anon(e, S), "blocked_users", "u1_" + S)));
    await assertFails(deleteDoc(doc(registered(e, "u2"), "blocked_users", "u1_" + S)));
    await assertSucceeds(deleteDoc(doc(registered(e, "u1"), "blocked_users", "u1_" + S)));
    await assertSucceeds(sendBatch(anon(e, S), { msgId: "yeni", sender: S, recipient: "u1" }));
  });
});

describe("sender_bans (admin)", () => {
  it("admin oturumu audit + yeniden doğrulama ile yasaklar; kullanıcı/anonim yasaklayamaz", async () => {
    const a = admin(e);
    await assertSucceeds(auditedBatch(a, { target: "sender_bans/" + S, action: "sender_ban", writes: (b, id) => b.set(doc(a, "sender_bans", S), { active: true, reason: "spam", updatedAt: serverTimestamp(), auditId: id }) }));
    await assertFails(setDoc(doc(registered(e, "u2"), "sender_bans", "x"), { active: true, reason: "r", updatedAt: serverTimestamp(), auditId: "z" }));
    await assertFails(getDoc(doc(registered(e, "u2"), "sender_bans", S)));
    await assertFails(setDoc(doc(a, "sender_bans", "y"), { active: true, reason: "r", updatedAt: serverTimestamp(), auditId: "yok" }));
  });
});
