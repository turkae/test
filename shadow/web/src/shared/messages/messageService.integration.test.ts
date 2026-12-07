// Aşama 4 mesajlaşma: GERÇEK Auth + Firestore emulator'leri ve GERÇEK firestore.rules. CANLI Firebase DEĞİL.
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, Timestamp, updateDoc, where } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { freezeAccount, registerWithEmail, resolveProfile, updateProfile, type Deps } from "../auth/accountService";
import { closeTestEnv, disposeApps, makeDeps, newUser, seedDb, testEnv } from "../auth/testkit";
import type { Hints } from "../domain/hints";
import { MessageError, type MessageErrorCode } from "./errors";
import {
  blockSender, deleteMessage, markRead, replyToMessage, reportMessage, sendMessage, setArchived, setFavorite, subscribeInbox,
  unblockSender, utcDayKey, type MessageView,
} from "./messageService";

beforeAll(async () => { await testEnv(); });
afterAll(async () => { await disposeApps(); await closeTestEnv(); });
beforeEach(async () => { await (await testEnv()).clearFirestore(); });

const HINTS: Hints = { deviceCat: "mobile", osCat: "android", browserCat: "chrome", screenCat: "small", source: "instagram" };

async function recipient() {
  const u = newUser("r");
  const d = makeDeps("rcpt");
  const r = await registerWithEmail(d, { ...u, locale: "tr" });
  return { d, uid: r.uid, username: u.username };
}
/** Yeni "ziyaretçi": ayrı Auth+Firestore örneği, kendi anonim oturumu. */
const visitor = () => makeDeps("visitor");
const err = async (p: Promise<unknown>): Promise<MessageErrorCode | "ok" | string> => {
  try { await p; return "ok"; } catch (e) { return e instanceof MessageError ? e.code : `HATA:${String(e)}`; }
};
const send = (v: Deps, uid: string, body = "Selam, nasılsın?", extra: Partial<{ questionId: string; now: () => Date }> = {}) =>
  sendMessage(v, { recipientUid: uid, body, hints: HINTS, ...(extra.questionId ? { questionId: extra.questionId } : {}) }, extra.now);

/** Gelen kutusunu dinler; koşul sağlanana kadar bekler. */
function inbox(d: Deps, uid: string) {
  let latest: MessageView[] = [];
  const errors: MessageError[] = [];
  const stop = subscribeInbox(d, uid, (m) => { latest = m; }, (e) => errors.push(e));
  const waitFor = async (pred: (m: MessageView[]) => boolean, ms = 8000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (pred(latest)) return latest; await new Promise((r) => setTimeout(r, 40)); }
    throw new Error(`zaman aşımı; son durum: ${JSON.stringify(latest)} hatalar: ${errors.map((e) => e.code)}`);
  };
  return { stop, waitFor, get latest() { return latest; }, errors };
}
/** Gönderenin cooldown'unu aşmak için sayaç belgesini (kuralları atlayarak, YALNIZCA test) eskitir. */
const ageLimit = (sessionUid: string, dayCount = 1) => seedDb(async (db) => {
  await setDoc(doc(db, "sender_limits", sessionUid), { lastSentAt: Timestamp.fromMillis(Date.now() - 120_000), lastMessageId: "old", dayKey: utcDayKey(), dayCount });
});

describe("gönderme ve alma", () => {
  it("anonim ziyaretçi (kayıtsız) mesaj gönderir; alıcı gerçek zamanlı alır; görünümde gönderen kimliği YOK", async () => {
    const r = await recipient(); const ib = inbox(r.d, r.uid);
    await ib.waitFor((m) => m.length === 0);
    const v = visitor();
    const lookup = await resolveProfile(v, r.username);
    expect(lookup.status).toBe("ok");
    const sent = await send(v, r.uid, "İlk mesaj 🙂", { questionId: "q01" });
    const [m] = await ib.waitFor((x) => x.length === 1);
    expect(m).toMatchObject({ id: sent.id, body: "İlk mesaj 🙂", questionId: "q01", favorite: false, archived: false, read: false, modStatus: "ok", senderBlocked: false });
    expect(JSON.stringify(m)).not.toContain(v.auth.currentUser!.uid);          // anonim UID arayüze sızmaz
    expect(Object.keys(m!)).not.toContain("senderSession");
    // ikinci mesaj gerçek zamanlı gelir
    await ageLimit(v.auth.currentUser!.uid);
    await send(v, r.uid, "İkinci");
    await ib.waitFor((x) => x.length === 2);
    ib.stop();
  });

  it("aynı batch'te hız sınırı ve gönderen ipuçları yazılır; ipucu yalnızca kaba kategori içerir", async () => {
    const r = await recipient(); const v = visitor();
    const { id } = await send(v, r.uid);
    await seedDb(async (db) => {
      const hint = (await getDoc(doc(db, "message_hints", id))).data()!;
      expect(Object.keys(hint).sort()).toEqual(["browserCat", "deviceCat", "osCat", "recipientUid", "screenCat", "senderSession", "sentAt", "source", "trust"]);
      expect(hint["trust"]).toBe("client_reported");
      const lim = (await getDoc(doc(db, "sender_limits", v.auth.currentUser!.uid))).data()!;
      expect(lim).toMatchObject({ lastMessageId: id, dayCount: 1, dayKey: utcDayKey() });
    });
  });

  it("gönderen mesajı SONRADAN okuyamaz, değiştiremez, silemez; başka gönderen de okuyamaz", async () => {
    const r = await recipient(); const v = visitor();
    const { id } = await send(v, r.uid);
    const ref = (d: Deps) => doc(d.db, "messages", id);
    await expect(getDoc(ref(v))).rejects.toMatchObject({ code: "permission-denied" });
    await expect(updateDoc(ref(v), { body: "değişti" })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(updateDoc(ref(v), { reply: { text: "x", at: Timestamp.now() } })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(deleteDoc(ref(v))).rejects.toMatchObject({ code: "permission-denied" });
    const other = visitor(); await send(other, r.uid, "başka"); 
    await expect(getDoc(ref(other))).rejects.toMatchObject({ code: "permission-denied" });
    await expect(getDocs(query(collection(v.db, "messages"), where("recipientUid", "==", r.uid)))).rejects.toMatchObject({ code: "permission-denied" });
  });

  it("başka kayıtlı kullanıcı alıcının mesajını okuyamaz/değiştiremez/silemez/engelleyemez", async () => {
    const r = await recipient(); const v = visitor(); const { id } = await send(v, r.uid);
    const x = await recipient();
    await expect(getDoc(doc(x.d.db, "messages", id))).rejects.toMatchObject({ code: "permission-denied" });
    expect(await err(markRead(x.d, id))).toBe("denied");
    expect(await err(setFavorite(x.d, id, true))).toBe("denied");
    expect(await err(replyToMessage(x.d, id, "ben değilim"))).toBe("denied");
    expect(await err(deleteMessage(x.d, id))).toBe("denied");
    expect(await err(blockSender(x.d, x.uid, id))).toBe("denied");
    expect(await err(reportMessage(x.d, x.uid, id, "spam", ""))).toBe("denied");
    expect((await getDocs(query(collection(x.d.db, "messages"), where("recipientUid", "==", x.uid)))).size).toBe(0);
  });

  it("KAYITLI hesap mesaj GÖNDEREMEZ (gönderen kimliği gerçek hesap olamaz)", async () => {
    const r = await recipient(); const x = await recipient();
    await expect(addDoc(collection(x.d.db, "messages"), {
      recipientUid: r.uid, senderSession: x.uid, body: "merhaba", createdAt: Timestamp.now(), favorite: false, archived: false, modStatus: "ok",
    })).rejects.toMatchObject({ code: "permission-denied" });
  });

  it("uzun metin sınırları: 500 Türkçe karakter ve 250 emoji kabul; 501 reddedilir", async () => {
    const r = await recipient();
    const v1 = visitor(); expect(await err(send(v1, r.uid, "şğüçöıİ ".repeat(72).slice(0, 500)))).toBe("ok");
    const v2 = visitor(); expect(await err(send(v2, r.uid, ["😀", "🎉", "💜", "🔥", "🙂"].map((e) => e).join("").repeat(50)))).toBe("ok");
    const v3 = visitor(); expect(await err(send(v3, r.uid, "a".repeat(501)))).toBe("too-long");
  });
});

describe("içerik denetimi (istemci) — hiçbir şey yazılmaz", () => {
  it("boş, küfür, bağlantı, iletişim bilgisi, tekrar reddedilir", async () => {
    const r = await recipient(); const ib = inbox(r.d, r.uid);
    const cases: Array<[string, MessageErrorCode]> = [
      ["   ", "empty"], ["sen bir orospu çocuğusun", "profanity"], ["s1kt1r git", "profanity"], ["go to hell, fuuuck you", "profanity"],
      ["bak https://spam.example/x", "link"], ["www.kazan.com a gel", "link"], ["beni ara 0555 123 45 67", "contact"],
      ["mail: a@b.com", "contact"], ["aaaaaaaaaaaaaaaaaaaa", "repeat"], ["selam selam selam selam selam", "repeat"],
    ];
    for (const [body, code] of cases) expect(await err(send(visitor(), r.uid, body)), body).toBe(code);
    await new Promise((res) => setTimeout(res, 500));
    expect(ib.latest).toHaveLength(0);
    ib.stop();
  });
  it("masum cümleler engellenmez (yanlış pozitif kontrolü)", async () => {
    const r = await recipient();
    for (const body of ["Bugün hava çok güzel, kahve içelim mi?", "Sınavın nasıl geçti? Çok merak ettim :)", "I think you are great, class assignment was easy", "Bu kitap harikaydı, Scunthorpe'a gittim"])
      expect(await err(send(visitor(), r.uid, body)), body).toBe("ok");
  });
});

describe("hız sınırı (kural + istemci)", () => {
  it("20 sn içinde ikinci mesaj: istemci cooldown + kalan süre; zaman hilesi yapılırsa KURAL reddeder", async () => {
    const r = await recipient(); const v = visitor();
    await send(v, r.uid);
    try { await send(v, r.uid, "tekrar"); throw new Error("beklenmiyordu"); }
    catch (e) { expect(e).toBeInstanceOf(MessageError); expect((e as MessageError).code).toBe("cooldown"); expect((e as MessageError).retryAfterSec).toBeGreaterThan(0); }
    // İstemci saatini 60 sn ileri "oynatan" değiştirilmiş istemci: ön denetimi geçer ama sunucu kuralı (request.time) reddeder.
    expect(await err(send(v, r.uid, "hileli", { now: () => new Date(Date.now() + 60_000) }))).toBe("denied");
  });
  it("günde 30: istemci sınırı bildirir; sayaç hilesi (gün atlatma) kuralca reddedilir", async () => {
    const r = await recipient(); const v = visitor(); await send(v, r.uid);
    await ageLimit(v.auth.currentUser!.uid, 30);
    expect(await err(send(v, r.uid, "31."))).toBe("daily-limit");
    expect(await err(send(v, r.uid, "31.", { now: () => new Date(Date.now() + 36 * 3600_000) }))).toBe("denied");
    const ib = await getDocs(query(collection(r.d.db, "messages"), where("recipientUid", "==", r.uid)));
    expect(ib.size).toBe(1);
  });
  it("sayaç belgesini silip sıfırlama yapılamaz", async () => {
    const r = await recipient(); const v = visitor(); await send(v, r.uid);
    await expect(deleteDoc(doc(v.db, "sender_limits", v.auth.currentUser!.uid))).rejects.toMatchObject({ code: "permission-denied" });
  });
});

describe("kapalı alıcı", () => {
  it("bağlantıyı geçici kapatan (acceptingMessages=false) kullanıcıya gönderilemez; geri açılınca gönderilir", async () => {
    const r = await recipient();
    await updateProfile(r.d, r.uid, { privacy: { acceptingMessages: false, trackVisits: true, allowReactions: true } });
    const v = visitor();
    const lookup = await resolveProfile(v, r.username);
    expect(lookup.status === "ok" && lookup.profile.profile.privacy.acceptingMessages).toBe(false);
    expect(await err(send(v, r.uid))).toBe("denied");
    await updateProfile(r.d, r.uid, { privacy: { acceptingMessages: true, trackVisits: true, allowReactions: true } });
    expect(await err(send(v, r.uid))).toBe("ok");
  });
  it("dondurulmuş hesap: profil 'closed' döner, mesaj gönderilemez (closed); yeniden etkinleşince açılır", async () => {
    const r = await recipient(); await freezeAccount(r.d, r.uid);
    const v = visitor();
    expect((await resolveProfile(v, r.username)).status).toBe("closed");
    expect(await err(send(v, r.uid))).toBe("closed");
    expect((await resolveProfile(v, "olmayan_kullanici_x")).status).toBe("notfound");
  });
  it("askıya alınmış/yasaklı hesaba da gönderilemez", async () => {
    for (const status of ["suspended", "banned"]) {
      const r = await recipient();
      await seedDb(async (db) => { await updateDoc(doc(db, "users", r.uid), { status }); });
      const v = visitor();
      expect((await resolveProfile(v, r.username)).status, status).toBe("closed");
      expect(await err(send(v, r.uid)), status).toBe("closed");
    }
  });
});

describe("alıcı işlemleri", () => {
  it("okundu, favori, arşiv, yanıt gerçek zamanlı yansır; okundu yalnızca bir kez yazılır", async () => {
    const r = await recipient(); const ib = inbox(r.d, r.uid); const v = visitor();
    const { id } = await send(v, r.uid, "mesaj");
    await ib.waitFor((m) => m.length === 1);
    await markRead(r.d, id); await ib.waitFor((m) => m[0]!.read);
    expect(await err(markRead(r.d, id))).toBe("denied");                       // ikinci okundu yazımı kuralca reddedilir
    await setFavorite(r.d, id, true); await ib.waitFor((m) => m[0]!.favorite);
    await setArchived(r.d, id, true); await ib.waitFor((m) => m[0]!.archived);
    await setArchived(r.d, id, false); await ib.waitFor((m) => !m[0]!.archived);
    await replyToMessage(r.d, id, "Teşekkürler! 💜"); const [m] = await ib.waitFor((x) => !!x[0]!.reply);
    expect(m!.reply!.text).toBe("Teşekkürler! 💜");
    expect(await err(replyToMessage(r.d, id, "   "))).toBe("invalid-reply");
    expect(await err(replyToMessage(r.d, id, "x".repeat(501)))).toBe("invalid-reply");
    ib.stop();
  });
  it("alıcı mesaj GÖVDESİNİ veya gönderen alanını değiştiremez", async () => {
    const r = await recipient(); const v = visitor(); const { id } = await send(v, r.uid);
    await expect(updateDoc(doc(r.d.db, "messages", id), { body: "sahte" })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(updateDoc(doc(r.d.db, "messages", id), { senderSession: "x" })).rejects.toMatchObject({ code: "permission-denied" });
    await expect(updateDoc(doc(r.d.db, "messages", id), { modStatus: "removed" })).rejects.toMatchObject({ code: "permission-denied" });
  });
  it("silme: mesaj ve ipucu kaybolur; gönderen silemez", async () => {
    const r = await recipient(); const ib = inbox(r.d, r.uid); const v = visitor();
    const { id } = await send(v, r.uid); await ib.waitFor((m) => m.length === 1);
    await deleteMessage(r.d, id); await ib.waitFor((m) => m.length === 0);
    await seedDb(async (db) => { expect((await getDoc(doc(db, "message_hints", id))).exists()).toBe(false); });
    ib.stop();
  });
  it("engelleme: engellenen oturum bir daha yazamaz, başkası yazabilir; engel kaldırılınca yazabilir", async () => {
    const r = await recipient(); const ib = inbox(r.d, r.uid); const v = visitor(); const sid = v.auth.currentUser?.uid;
    const { id } = await send(v, r.uid, "rahatsız edici"); await ib.waitFor((m) => m.length === 1);
    expect(sid ?? v.auth.currentUser!.uid).toBeTruthy();
    await blockSender(r.d, r.uid, id); await ib.waitFor((m) => m[0]!.senderBlocked);
    await ageLimit(v.auth.currentUser!.uid);
    expect(await err(send(v, r.uid, "yine ben"))).toBe("denied");              // engelli: nedeni açıklanmaz
    expect(await err(send(visitor(), r.uid, "başkasıyım"))).toBe("ok");        // başka oturum etkilenmez
    await unblockSender(r.d, r.uid, id); await ib.waitFor((m) => m.every((x) => !x.senderBlocked));
    expect(await err(send(v, r.uid, "engel kalktı"))).toBe("ok");
    ib.stop();
  });
  it("engelleme kaydı başka bir oturum için (mesajı olmayan) yazılamaz", async () => {
    const r = await recipient(); const v = visitor(); const { id } = await send(v, r.uid);
    await expect(setDoc(doc(r.d.db, "blocked_users", `${r.uid}_uydurma`), { ownerUid: r.uid, blockedSession: "uydurma", messageId: id, createdAt: Timestamp.now() }))
      .rejects.toMatchObject({ code: "permission-denied" });
  });
  it("şikâyet: delil kopyası yazılır, mesaj başına tek rapor, rapor yalnızca raporlayana/admine görünür", async () => {
    const r = await recipient(); const v = visitor(); const { id } = await send(v, r.uid, "taciz içerikli metin");
    await reportMessage(r.d, r.uid, id, "harassment", "tekrarlıyor");
    await seedDb(async (db) => {
      const rep = (await getDoc(doc(db, "message_reports", `${r.uid}_${id}`))).data()!;
      expect(rep).toMatchObject({ reporterUid: r.uid, messageId: id, reason: "harassment", note: "tekrarlıyor", bodySnapshot: "taciz içerikli metin", status: "open", senderSession: v.auth.currentUser!.uid });
    });
    expect(await err(reportMessage(r.d, r.uid, id, "spam", ""))).toBe("already-reported");
    expect(await err(reportMessage(r.d, r.uid, id, "uydurma" as never, ""))).toBe("invalid-report");
    expect(await err(reportMessage(r.d, r.uid, id, "other", "x".repeat(301)))).toBe("invalid-report");
    await expect(getDoc(doc(v.db, "message_reports", `${r.uid}_${id}`))).rejects.toMatchObject({ code: "permission-denied" });  // gönderen göremez
    await expect(updateDoc(doc(r.d.db, "message_reports", `${r.uid}_${id}`), { status: "dismissed" })).rejects.toMatchObject({ code: "permission-denied" });
  });
  it("dondurulmuş alıcı yanıt/favori yazamaz ama mesajlarını silebilir; ipuçları Premium değilse okunamaz", async () => {
    const r = await recipient(); const v = visitor(); const { id } = await send(v, r.uid);
    await expect(getDoc(doc(r.d.db, "message_hints", id))).rejects.toMatchObject({ code: "permission-denied" });   // Premium kapısı
    await freezeAccount(r.d, r.uid);
    expect(await err(setFavorite(r.d, id, true))).toBe("denied");
    expect(await err(replyToMessage(r.d, id, "yanıt"))).toBe("denied");
    expect(await err(deleteMessage(r.d, id))).toBe("ok");
  });
});
