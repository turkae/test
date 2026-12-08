// Aşama 8 Super Admin: GERÇEK Auth + Firestore emulator'leri ve GERÇEK firestore.rules. CANLI Firebase DEĞİL.
import { createUserWithEmailAndPassword } from "firebase/auth";
import { collection, doc, getDoc, getDocs, query, setDoc, Timestamp, updateDoc, where } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { loadAccount, registerWithEmail, type Deps } from "../shared/auth/accountService";
import { closeTestEnv, disposeApps, makeDeps, newUser, seedDb, testEnv, uniq } from "../shared/auth/testkit";
import type { Hints } from "../shared/domain/hints";
import { reportMessage, sendMessage, subscribeInbox, type MessageView } from "../shared/messages/messageService";
import { loadPackQuestions } from "../shared/games/gameService";
import * as A from "./adminService";
import { ipKeyOf, isIpBanned, logEvent, messageTelemetryDoc, touchSession, _resetNetCacheForTests, _resetSessionsForTests } from "../shared/telemetry/telemetryService";

beforeAll(async () => { await testEnv(); });
afterAll(async () => { await disposeApps(); await closeTestEnv(); });
beforeEach(async () => {
  await (await testEnv()).clearFirestore();
  await seedDb(async (db) => { await setDoc(doc(db, "admin_settings", "public"), { environment: "development", premiumDevMode: false, maintenance: false, updatedAt: Timestamp.now(), auditId: "seed" }); });
});

const HINTS: Hints = { deviceCat: "mobile", osCat: "android", browserCat: "chrome", screenCat: "small", source: "instagram" };
const PASS = "Sifre12345";

async function makeAdmin() {
  const d = makeDeps("adm"); const email = `adm${uniq()}@test.dev`;
  const uid = (await createUserWithEmailAndPassword(d.auth, email, PASS)).user.uid;
  await seedDb(async (db) => { await setDoc(doc(db, "admin_allowlist", uid), { addedAt: Timestamp.now() }); });
  await d.auth.signOut();
  await A.adminLogin(d, email, PASS);
  return { d, uid, email };
}
async function member() {
  const u = newUser("m"); const d = makeDeps("usr");
  const r = await registerWithEmail(d, { ...u, locale: "tr" });
  return { d, uid: r.uid, username: u.username, email: u.email };
}
const visitor = () => makeDeps("vis");
const send = async (v: Deps, uid: string, body = "Selam, nasılsın?") => (await sendMessage(v, { recipientUid: uid, body, hints: HINTS })).id;
const code = async (p: Promise<unknown>) => { try { await p; return "ok"; } catch (e) { return e instanceof A.AdminError ? e.code : `HATA:${String(e)}`; } };
function inbox(d: Deps, uid: string) {
  let latest: MessageView[] = [];
  const stop = subscribeInbox(d, uid, (m) => { latest = m; }, () => undefined);
  const waitFor = async (pred: (m: MessageView[]) => boolean, ms = 8000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < ms) { if (pred(latest)) return latest; await new Promise((r) => setTimeout(r, 40)); }
    throw new Error("zaman aşımı " + JSON.stringify(latest));
  };
  return { stop, waitFor };
}
const audits = async (adm: Deps, action?: string) => (await A.listAudit(adm)).filter((a) => !action || a.action === action);

describe("erişim ve oturum", () => {
  it("allowlist dışındaki hesap panelde oturum tutamaz ve hiçbir yönetim verisini okuyamaz", async () => {
    const m = await member(); await m.d.auth.signOut();
    expect(await code(A.adminLogin(m.d, m.email, PASS))).toBe("not-admin");
    expect(m.d.auth.currentUser).toBeNull();
  });
  it("normal kullanıcı yönetim işlemlerini (okuma ve yazma) yapamaz", async () => {
    const m = await member(); const x = await member();
    expect(await code(A.searchUsers(m.d, "usr"))).toBe("denied");
    expect(await code(A.listAudit(m.d))).toBe("denied");
    expect(await code(A.listMessages(m.d))).toBe("denied");
    expect(await code(A.listReports(m.d))).toBe("denied");
    expect(await code(A.setUserStatus(m.d, x.uid, "banned", "x"))).toBe("denied");
    expect(await code(A.grantPremium(m.d, m.uid, null))).toBe("denied");
    expect(await code(A.updatePublicSettings(m.d, { premiumDevMode: true, maintenance: false, announcement: "" }))).toBe("denied");
    expect(await code(A.saveGame(m.d, { slug: "kendi_paket", kind: "pack", titleTr: "a", titleEn: "b", descTr: "", descEn: "", tier: "free", enabled: true, order: 1, questions: [] }))).toBe("denied");
    expect(await code(A.moderateMessage(m.d, "yok", "removed"))).toBe("denied");
  });
  it("giriş audit kaydı bırakır; yeniden kimlik doğrulama: yanlış şifre reddedilir, doğru şifre taze oturum verir", async () => {
    const a = await makeAdmin();
    expect((await audits(a.d, "admin_login")).length).toBe(1);
    expect(await A.isFresh(a.d)).toBe(true);
    expect(await A.isFresh(a.d, Date.now() + 10 * 60_000)).toBe(false);
    expect(await code(A.reauthenticate(a.d, "yanlis123456"))).toBe("invalid-credentials");
    await A.reauthenticate(a.d, PASS);
    expect(await A.isFresh(a.d)).toBe(true);
  });
});

describe("kullanıcı yönetimi + Premium", () => {
  it("ad önekiyle ve UID ile aranır", async () => {
    const a = await makeAdmin(); const m = await member();
    expect((await A.searchUsers(a.d, m.username.slice(0, 6))).map((u) => u.uid)).toContain(m.uid);
    expect((await A.searchUsers(a.d, m.uid))[0]?.username).toBe(m.username);
    expect(await A.searchUsers(a.d, "")).toEqual([]);
  });
  it("askıya alma → kullanıcı mesaj alamaz; askıyı kaldırma → alır; her ikisi audit'lenir; kendi hesabına uygulanamaz", async () => {
    const a = await makeAdmin(); const m = await member();
    await A.setUserStatus(a.d, m.uid, "suspended", "spam şikâyeti");
    expect((await A.getUserDetail(a.d, m.uid)).user.status).toBe("suspended");
    expect((await A.getUserDetail(a.d, m.uid)).user.statusReason).toBe("spam şikâyeti");
    await expect(send(visitor(), m.uid)).rejects.toBeTruthy();
    await A.setUserStatus(a.d, m.uid, "active", "");
    await expect(send(visitor(), m.uid)).resolves.toBeTruthy();
    const rows = await audits(a.d, "user_status_change");
    expect(rows.length).toBe(2); expect(rows.every((r) => r.targetPath === `users/${m.uid}` && r.adminUid === a.uid)).toBe(true);
    expect(await code(A.setUserStatus(a.d, a.uid, "banned", "x"))).toBe("self");
    expect(await code(A.setUserStatus(a.d, m.uid, "active", ""))).toBe("invalid");     // zaten aktif
    expect(await code(A.setUserStatus(a.d, "olmayan_uid", "banned", ""))).toBe("not-found");
  });
  it("Premium verme/kaldırma: hesap durumu ve audit tutarlıdır; süreli/süresiz", async () => {
    const a = await makeAdmin(); const m = await member();
    expect((await loadAccount(m.d, m.uid))?.premium).toBe(false);
    await A.grantPremium(a.d, m.uid, 30);
    expect((await loadAccount(m.d, m.uid))?.premium).toBe(true);
    const ent = (await A.listEntitlements(a.d)).find((e) => e.uid === m.uid);
    expect(ent?.username).toBe(m.username); expect(ent?.expiresAt).not.toBeNull();
    await A.revokePremium(a.d, m.uid);
    expect((await loadAccount(m.d, m.uid))?.premium).toBe(false);
    await A.grantPremium(a.d, m.uid, null);                    // yeniden verme (var olan belge güncellenir)
    expect((await loadAccount(m.d, m.uid))?.premium).toBe(true);
    expect((await audits(a.d, "premium_grant")).length).toBe(2); expect((await audits(a.d, "premium_revoke")).length).toBe(1);
    expect(await code(A.grantPremium(a.d, m.uid, 0))).toBe("invalid");
    expect(await code(A.grantPremium(a.d, "olmayan_uid", 5))).toBe("not-found");
    expect(await code(A.revokePremium(a.d, "olmayan_uid"))).toBe("not-found");
  });
});

describe("uygulama içi bildirim", () => {
  it("admin bildirim gönderir (audit'li); yalnızca alıcı okur, okundu işaretler ve siler; başkası okuyamaz", async () => {
    const a = await makeAdmin(); const m = await member(); const other = await member();
    const id = await A.sendNotification(a.d, m.uid, "premium", "Merhaba", "Premium hesabın etkin.");
    const mine = await getDocs(query(collection(m.d.db, "notifications"), where("uid", "==", m.uid)));
    expect(mine.docs.map((d) => d.id)).toEqual([id]); expect(mine.docs[0]!.data().read).toBe(false);
    await updateDoc(doc(m.d.db, "notifications", id), { read: true });
    await expect(updateDoc(doc(m.d.db, "notifications", id), { title: "değiştir" })).rejects.toBeTruthy();
    await expect(getDocs(query(collection(other.d.db, "notifications"), where("uid", "==", m.uid)))).rejects.toBeTruthy();
    const { deleteDoc } = await import("firebase/firestore"); await deleteDoc(doc(m.d.db, "notifications", id));
    expect((await audits(a.d, "notification_send"))[0]?.targetPath).toBe(`notifications/${id}`);
  });
  it("normal kullanıcı bildirim gönderemez; geçersiz/olmayan hedef reddedilir", async () => {
    const a = await makeAdmin(); const m = await member(); const x = await member();
    expect(await code(A.sendNotification(m.d, x.uid, "system", "a", "b"))).toBe("denied");
    expect(await code(A.sendNotification(a.d, x.uid, "system", "", "b"))).toBe("invalid");
    expect(await code(A.sendNotification(a.d, x.uid, "system", "a", "x".repeat(301)))).toBe("invalid");
    expect(await code(A.sendNotification(a.d, "olmayan_uid", "system", "a", "b"))).toBe("not-found");
  });
});

describe("mesaj görüntüleme ve moderasyon", () => {
  it("liste, durum filtresi ve arama; ayrıntıda alıcı adı + istemci beyanı ipuçları + denetim izi", async () => {
    const a = await makeAdmin(); const m = await member();
    const id1 = await send(visitor(), m.uid, "gizemli kelime elma"); await send(visitor(), m.uid, "başka bir mesaj");
    const all = await A.listMessages(a.d);
    expect(all.length).toBe(2);
    expect(A.filterMessages(all, "ELMA").map((r) => r.id)).toEqual([id1]);
    expect(A.filterMessages(all, m.uid).length).toBe(2);
    expect(A.filterMessages(all, "yok-boyle-bir-sey")).toEqual([]);
    const det = await A.getMessageDetail(a.d, id1);
    expect(det.recipientName).toBe(m.username); expect(det.hint?.source).toBe("instagram"); expect(det.hint?.deviceCat).toBe("mobile");
    expect(det.message.senderSession.length).toBeGreaterThan(10); expect(det.banned).toBe(false);
    await new Promise((r) => setTimeout(r, 500));
    expect((await audits(a.d, "message_view")).some((r) => r.targetPath === `messages/${id1}`)).toBe(true);
    await A.moderateMessage(a.d, id1, "flagged");
    expect((await A.listMessages(a.d, "flagged")).map((r) => r.id)).toEqual([id1]);
    expect((await A.dashboardCounts(a.d)).flagged).toBe(1);
  });
  it("kaldırma geri alınamaz içerik ezme yapar; alıcı '[removed]' görür; audit var", async () => {
    const a = await makeAdmin(); const m = await member(); const inb = inbox(m.d, m.uid);
    const id = await send(visitor(), m.uid, "kaldırılacak içerik");
    await A.moderateMessage(a.d, id, "removed", "kural ihlali");
    const got = await inb.waitFor((l) => l.some((x) => x.id === id && x.modStatus === "removed")); inb.stop();
    expect(got.find((x) => x.id === id)?.body).toBe("[removed]");
    expect((await A.getMessageDetail(a.d, id)).message.body).toBe("[removed]");
    expect((await audits(a.d, "message_moderate")).some((r) => r.targetPath === `messages/${id}` && r.summary.includes("removed"))).toBe(true);
  });
  it("gönderen oturumu engeli: yeni mesaj reddedilir; engel kaldırılınca gönderebilir", async () => {
    const a = await makeAdmin(); const m = await member(); const v = visitor();
    const id = await send(v, m.uid); const session = (await A.getMessageDetail(a.d, id)).message.senderSession;
    await A.setSenderBan(a.d, session, true, "taciz");
    expect((await A.getMessageDetail(a.d, id)).banned).toBe(true);
    await expect(send(v, m.uid)).rejects.toBeTruthy();
    await A.setSenderBan(a.d, session, false, "yanlışlık");
    expect(await audits(a.d, "sender_ban")).toHaveLength(1); expect(await audits(a.d, "sender_unban")).toHaveLength(1);
  });
});

describe("şikâyet akışı", () => {
  async function reported() {
    const m = await member(); const v = visitor(); const id = await send(v, m.uid, "uygunsuz içerik");
    await reportMessage(m.d, m.uid, id, "harassment", "rahatsız edici");
    return { m, v, id };
  }
  it("açık raporlar listelenir (delil gövde kopyası dahil); inceleniyor → reddet", async () => {
    const a = await makeAdmin(); const { id } = await reported();
    const open = await A.listReports(a.d, "open");
    expect(open).toHaveLength(1); expect(open[0]!.bodySnapshot).toBe("uygunsuz içerik"); expect(open[0]!.messageId).toBe(id);
    await A.resolveReport(a.d, open[0]!, "reviewing", "bakılıyor");
    expect((await A.listReports(a.d, "reviewing"))).toHaveLength(1);
    await A.resolveReport(a.d, (await A.listReports(a.d, "reviewing"))[0]!, "dismiss", "gerekçesiz");
    expect(await A.listReports(a.d, "open")).toHaveLength(0);
    const all = await A.listReports(a.d, "all"); expect(all[0]!.status).toBe("dismissed"); expect(all[0]!.resolution).toBe("gerekçesiz");
    expect((await A.getMessageDetail(a.d, id)).message.modStatus).toBe("ok");
  });
  it("içeriği kaldır + gönderen oturumunu engelle: TEK atomik işlem; üç ayrı audit kaydı", async () => {
    const a = await makeAdmin(); const { m, v, id } = await reported();
    const rep = (await A.listReports(a.d, "open"))[0]!;
    await A.resolveReport(a.d, rep, "remove_and_ban", "ihlal");
    const det = await A.getMessageDetail(a.d, id);
    expect(det.message.modStatus).toBe("removed"); expect(det.message.body).toBe("[removed]"); expect(det.banned).toBe(true);
    expect((await A.listReports(a.d, "actioned"))).toHaveLength(1);
    await expect(send(v, m.uid)).rejects.toBeTruthy();
    expect((await audits(a.d, "report_update")).length).toBe(1);
    expect((await audits(a.d, "sender_ban")).length).toBe(1);
    expect((await audits(a.d, "message_moderate")).length).toBe(1);
  });
  it("alıcı mesajı silmişse rapor yine kapatılabilir (kaldırma adımı atlanır)", async () => {
    const a = await makeAdmin(); const { m, id } = await reported();
    const { deleteMessage } = await import("../shared/messages/messageService");
    await deleteMessage(m.d, id);
    await A.resolveReport(a.d, (await A.listReports(a.d, "open"))[0]!, "remove", "silinmişti");
    expect((await A.listReports(a.d, "actioned"))).toHaveLength(1);
  });
});

describe("oyun kataloğu / Premium paketler", () => {
  const seed = JSON.stringify({
    games: { vip_x: { slug: "vip_x", kind: "pack", titleTr: "VIP X", titleEn: "VIP X", tier: "premium", enabled: true, order: 12, questions: ["Soru bir ‖ Question one"] } },
    game_catalog: { vip_x: { slug: "vip_x", kind: "pack", titleTr: "VIP X", titleEn: "VIP X", descTr: "Tanıtım", descEn: "Teaser", tier: "premium", enabled: true, order: 12 } },
  });
  it("tohum dosyası içe aktarılır; Premium kullanıcı içeriği okur, ücretsiz kullanıcı okuyamaz; kapatınca erişim kalkar", async () => {
    const a = await makeAdmin(); const prem = await member(); const free = await member();
    await A.grantPremium(a.d, prem.uid, null);
    expect(await A.importGames(a.d, A.parseSeed(seed))).toBe(1);
    expect((await loadPackQuestions(prem.d, "vip_x", "tr"))[0]).toBe("Soru bir");
    await expect(loadPackQuestions(free.d, "vip_x", "tr")).rejects.toMatchObject({ code: "locked" });
    const row = (await A.listGames(a.d)).find((g) => g.slug === "vip_x")!;
    expect(row.hasContent && row.hasShowcase && row.enabled).toBe(true);
    await A.setGameEnabled(a.d, row, false);
    await expect(loadPackQuestions(prem.d, "vip_x", "tr")).rejects.toBeTruthy();
    expect((await A.listGames(a.d)).find((g) => g.slug === "vip_x")!.enabled).toBe(false);
    expect((await audits(a.d, "game_upsert")).length).toBeGreaterThanOrEqual(4);
  });
  it("yerleşik modlar yönetilemez; geçersiz giriş/JSON reddedilir; gerçek repo tohum dosyası içe aktarılabilir", async () => {
    const a = await makeAdmin();
    const base = { kind: "pack" as const, titleTr: "a", titleEn: "b", descTr: "", descEn: "", tier: "free" as const, enabled: true, order: 1, questions: [] };
    expect(await code(A.saveGame(a.d, { ...base, slug: "flags" }))).toBe("invalid");
    expect(await code(A.saveGame(a.d, { ...base, slug: "Ab" }))).toBe("invalid");
    expect(await code(A.saveGame(a.d, { ...base, slug: "ok_slug", questions: Array(51).fill("x") }))).toBe("invalid");
    expect(() => A.parseSeed("{bozuk")).toThrow(); expect(() => A.parseSeed("{}")).toThrow();
    const { readFileSync } = await import("node:fs"); const { resolve } = await import("node:path");
    const real = readFileSync(resolve(process.cwd(), "../firebase/seed/games.premium.json"), "utf8");
    expect(await A.importGames(a.d, A.parseSeed(real))).toBe(2);
  });
});

describe("sistem ayarları + güvenlik olayları + istatistik", () => {
  it("geliştirme modu: development'ta açılır ve Premium verir, audit 'premium_dev_mode'; production'da istemci engeller", async () => {
    const a = await makeAdmin(); const m = await member();
    await A.updatePublicSettings(a.d, { premiumDevMode: true, maintenance: false, announcement: "Bakım yakında" });
    expect((await A.getPublicSettings(a.d))?.announcement).toBe("Bakım yakında");
    expect((await loadAccount(m.d, m.uid))?.premium).toBe(true);
    expect((await audits(a.d, "premium_dev_mode")).length).toBe(1);
    await A.updatePublicSettings(a.d, { premiumDevMode: false, maintenance: true, announcement: "" });
    const s = await A.getPublicSettings(a.d); expect(s?.announcement).toBe(""); expect(s?.maintenance).toBe(true); expect(s?.environment).toBe("development");
    expect((await loadAccount(m.d, m.uid))?.premium).toBe(false);
    await seedDb(async (db) => { await updateDoc(doc(db, "admin_settings", "public"), { environment: "production" }); });
    expect(await code(A.updatePublicSettings(a.d, { premiumDevMode: true, maintenance: false, announcement: "" }))).toBe("invalid");
    expect((await A.getPublicSettings(a.d))?.premiumDevMode).toBe(false);
  });
  it("güvenlik olayı incelenir (audit'li); istemci beyanı olaylar listelenir", async () => {
    const a = await makeAdmin();
    await seedDb(async (db) => { await setDoc(doc(db, "security_events", "e1"), { type: "rate_limit_hit", severity: "low", actorUid: "x", result: "blocked", ts: Timestamp.now(), reviewed: false, trust: "client_reported" }); });
    expect((await A.dashboardCounts(a.d)).unreviewedEvents).toBe(1);
    await A.reviewSecurityEvent(a.d, "e1", true, "sorun yok");
    const ev = (await A.listSecurityEvents(a.d))[0]!; expect(ev.reviewed).toBe(true); expect(ev.reviewNote).toBe("sorun yok");
    expect((await audits(a.d, "security_event_review")).length).toBe(1);
  });
  it("panel toplulaştırmaları çalışır; audit kaydı değiştirilemez/silinemez", async () => {
    const a = await makeAdmin(); const m = await member();
    await send(visitor(), m.uid);
    const st = await A.messageStats(a.d); expect(st.sample).toBe(1); expect(st.hintDevice[0]).toEqual({ key: "mobile", n: 1 });
    expect((await A.dashboardCounts(a.d)).users).toBeGreaterThanOrEqual(1);
    expect((await A.visitSample(a.d)).total).toBe(0);
    expect((await A.activitySample(a.d)).rows).toBeInstanceOf(Array);
    const log = (await A.listAudit(a.d))[0]!;
    await expect(updateDoc(doc(a.d.db, "admin_audit_logs", log.id), { summary: "değişti" })).rejects.toBeTruthy();
    expect((await getDoc(doc(a.d.db, "admin_audit_logs", log.id))).data()?.summary ?? "").not.toBe("değişti");
  });
  it("tally/filterMessages saf fonksiyonları", () => {
    expect(A.tally(["a", "b", "a"], (x) => x)).toEqual([{ key: "a", n: 2 }, { key: "b", n: 1 }]);
    expect(A.dayOf(null)).toBe("—");
  });
});

describe("Aşama 11: telemetri, IP engeli, kayıt kapatma, log temizleme", () => {
  const TEL = { ip: "203.0.113.50", country: "Türkiye", city: "İstanbul", isp: "TestNet", deviceType: "android", os: "Android 14", browser: "Chrome 126", screen: "412x915" };
  const withTelemetry = async (v: Deps, uid: string, ip = TEL.ip) => {
    const me = v.auth.currentUser?.uid ?? ""; // ensureAnonymousSession sendMessage içinde; önce oturum aç
    void me;
    const tel = { ipKey: await ipKeyOf(ip), ...TEL, ip, trust: "client_reported" };
    return (await sendMessage(v, { recipientUid: uid, body: "Telemetrili mesaj", hints: HINTS, telemetry: tel })).id;
  };
  it("mesajla birlikte gönderen telemetrisi yazılır: admin detayda görür, alıcı OKUYAMAZ", async () => {
    const adm = await makeAdmin(); const r = await member(); const v = visitor();
    const id = await withTelemetry(v, r.uid);
    const d = await A.getMessageDetail(adm.d, id);
    expect(d.telemetry).toMatchObject({ ip: TEL.ip, city: "İstanbul", deviceType: "android", browser: "Chrome 126" });
    await expect(getDoc(doc(r.d.db, "message_telemetry", id))).rejects.toMatchObject({ code: "permission-denied" });
    const rows = await A.listSenderTelemetry(adm.d); expect(rows.map((x) => x.messageId)).toContain(id);
  });
  it("IP engeli (audit'li, kritik): engelli IP istemcide algılanır (isIpBanned) ve telemetrisi kurallarca reddedilir; engel kalkınca yazılır; ip_bans listesi yalnızca admin", async () => {
    const adm = await makeAdmin(); const r = await member(); const v = visitor();
    await A.banIp(adm.d, TEL.ip, "spam");
    expect((await audits(adm.d, "ip_ban")).length).toBe(1);
    const { ensureAnonymousSession } = await import("../shared/auth/accountService");
    await ensureAnonymousSession(v.auth);
    expect(await isIpBanned(v, TEL.ip)).toBe(true);
    await withTelemetry(v, r.uid);   // mesaj telemetri hatasından etkilenmez (en iyi çabayla yazılır)...
    expect((await A.listSenderTelemetry(adm.d)).length).toBe(0);   // ...ama engelli IP'nin telemetrisi kurallarca reddedilir
    const bans = await A.listIpBans(adm.d); expect(bans.map((b) => b.ip)).toEqual([TEL.ip]);
    await expect(getDocs(collection(r.d.db, "ip_bans"))).rejects.toMatchObject({ code: "permission-denied" });
    await A.unbanIp(adm.d, bans[0]!.key, TEL.ip);
    const v2 = visitor(); await ensureAnonymousSession(v2.auth);
    expect(await isIpBanned(v2, TEL.ip)).toBe(false);
    await withTelemetry(v2, r.uid);
    expect((await A.listSenderTelemetry(adm.d)).length).toBe(1);
    expect(await code(A.banIp(adm.d, "bilinmiyor", "x"))).toBe("invalid");
  });
  it("oturum + olay kaydı yazılır; admin IP özeti/hareket geçmişi görür; kullanıcı kendi kaydını okuyamaz", async () => {
    const adm = await makeAdmin(); const v = visitor();
    _resetSessionsForTests(); _resetNetCacheForTests();
    const { ensureAnonymousSession } = await import("../shared/auth/accountService");
    await ensureAnonymousSession(v.auth);
    const sid = await touchSession(v, "visitor", "/u/:profil");
    expect(sid).toBeTruthy();
    await logEvent(v, "visitor", "page_view", "/");
    const ss = await A.listSessions(adm.d); expect(ss.length).toBe(1); expect(ss[0]).toMatchObject({ role: "visitor", uid: v.auth.currentUser!.uid });
    const ev = await A.listSessionEvents(adm.d, sid!); expect(ev.length).toBeGreaterThan(0);
    await expect(getDocs(collection(v.db, "client_sessions"))).rejects.toMatchObject({ code: "permission-denied" });
    const sum = A.summarizeIps(ss, [], []); expect(sum.length).toBe(1); expect(sum[0]!.sessions).toBe(1);
  });
  it("kayıtlar kapatılınca yeni hesap açılamaz; yönetici ayarla yeniden açar", async () => {
    const adm = await makeAdmin();
    await A.updatePublicSettings(adm.d, { premiumDevMode: false, maintenance: false, announcement: "", registrationsOpen: false });
    expect((await A.getPublicSettings(adm.d))?.registrationsOpen).toBe(false);
    const u = newUser("kapali"); const d = makeDeps("kapali");
    await expect(registerWithEmail(d, { ...u, locale: "tr" })).rejects.toMatchObject({ code: "registrations-closed" });
    await A.updatePublicSettings(adm.d, { premiumDevMode: false, maintenance: false, announcement: "", registrationsOpen: true });
    const u2 = newUser("acik"); await expect(registerWithEmail(makeDeps("acik"), { ...u2, locale: "tr" })).resolves.toBeTruthy();
  });
  it("log temizleme: eski kayıtlar silinir (audit'li); kullanıcı silemez", async () => {
    const adm = await makeAdmin(); const v = visitor();
    _resetSessionsForTests(); _resetNetCacheForTests();
    const { ensureAnonymousSession } = await import("../shared/auth/accountService");
    await ensureAnonymousSession(v.auth); await touchSession(v, "visitor", "/");
    const res = await A.clearOldLogs(adm.d, 0);
    expect(res.sessions).toBe(1);
    expect((await A.listSessions(adm.d)).length).toBe(0);
    expect((await audits(adm.d, "logs_clear")).length).toBe(1);
    expect(await code(A.clearOldLogs(adm.d, 999))).toBe("invalid");
    void messageTelemetryDoc;
  });
});
