import {
  EmailAuthProvider, reauthenticateWithCredential, signInWithEmailAndPassword, signOut, type Auth,
} from "firebase/auth";
import {
  collection, deleteDoc, deleteField, doc, getCountFromServer, getDoc, getDocs, limit as qLimit, onSnapshot, orderBy, query, serverTimestamp, Timestamp,
  where, writeBatch, type Firestore, type Query, type QueryConstraint, type WriteBatch,
} from "firebase/firestore";

/**
 * Super Admin servis katmanı. YETKİ BURADA DEĞİL, `firestore.rules`'tadır: bu kod yalnızca (1) arayüzün doğru akışı seçmesine
 * yardım eder, (2) her kritik yazmayı aynı batch'te `admin_audit_logs` kaydıyla birlikte yapar (kurallar bunu zorunlu kılar).
 * Sunucu yok (Spark): hiçbir şey istemci kodunun "dürüstlüğüne" dayanmaz; admin_allowlist dışında kimse bir şey yazamaz/okuyamaz.
 */
export interface AdminDeps { auth: Auth; db: Firestore }

export type AdminErrorCode =
  | "not-signed-in" | "not-admin" | "invalid-credentials" | "denied" | "need-reauth" | "network" | "invalid" | "not-found" | "self" | "unknown";
export class AdminError extends Error {
  constructor(public code: AdminErrorCode, message?: string) { super(message ?? code); this.name = "AdminError"; }
}
export function mapAdminError(e: unknown): AdminError {
  if (e instanceof AdminError) return e;
  const code = (e as { code?: string })?.code ?? "";
  if (code === "permission-denied") return new AdminError("denied");
  if (code === "unavailable" || code === "auth/network-request-failed") return new AdminError("network");
  if (["auth/invalid-credential", "auth/wrong-password", "auth/user-not-found", "auth/invalid-email"].includes(code)) return new AdminError("invalid-credentials");
  if (code === "auth/too-many-requests") return new AdminError("denied");
  return new AdminError("unknown", (e as Error)?.message);
}

// ---------------------------------------------------------------------------------------------
// Oturum / yetki
// ---------------------------------------------------------------------------------------------
/** admin_allowlist/{uid}: kurallar kişinin YALNIZCA kendi kaydını okumasına izin verir. Belge yoksa admin değildir. */
export async function isAdminUid(deps: AdminDeps, uid: string): Promise<boolean> {
  try { return (await getDoc(doc(deps.db, "admin_allowlist", uid))).exists(); } catch { return false; }
}

export async function adminLogin(deps: AdminDeps, email: string, password: string): Promise<string> {
  let uid: string;
  try { uid = (await signInWithEmailAndPassword(deps.auth, email.trim(), password)).user.uid; } catch (e) { throw mapAdminError(e); }
  if (!(await isAdminUid(deps, uid))) {
    await signOut(deps.auth);          // yetkisiz hesap panelde oturum tutamaz
    throw new AdminError("not-admin");
  }
  await writeAudit(deps, { action: "admin_login", targetPath: "session", summary: "Panel girişi" });
  return uid;
}
export async function adminLogout(deps: AdminDeps): Promise<void> {
  try { await writeAudit(deps, { action: "admin_logout", targetPath: "session" }); } catch { /* çıkış yine yapılır */ }
  await signOut(deps.auth);
}

const FRESH_MS = 4 * 60 * 1000;       // kurallar 5 dk; 1 dk pay
/** Son 4 dakikada kimlik doğrulandı mı? (kritik işlemler için kurallar ayrıca zorlar) */
export async function isFresh(deps: AdminDeps, now = Date.now()): Promise<boolean> {
  const u = deps.auth.currentUser;
  if (!u) return false;
  const r = await u.getIdTokenResult();
  const authTime = Date.parse(r.authTime);
  return Number.isFinite(authTime) && now - authTime < FRESH_MS;
}
export async function reauthenticate(deps: AdminDeps, password: string): Promise<void> {
  const u = deps.auth.currentUser;
  if (!u?.email) throw new AdminError("not-signed-in");
  try {
    await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, password));
    await u.getIdToken(true);
  } catch (e) { throw mapAdminError(e); }
}
async function requireFresh(deps: AdminDeps) { if (!(await isFresh(deps))) throw new AdminError("need-reauth"); }

// ---------------------------------------------------------------------------------------------
// Audit
// ---------------------------------------------------------------------------------------------
export type AuditAction =
  | "admin_login" | "admin_logout" | "user_status_change" | "premium_grant" | "premium_revoke" | "premium_dev_mode" | "message_moderate"
  | "report_update" | "game_upsert" | "settings_update" | "security_event_review" | "sender_ban" | "sender_unban" | "message_view" | "user_view" | "notification_send" | "ip_ban" | "ip_unban" | "logs_clear";
export interface AuditSpec { action: AuditAction; targetPath: string; summary?: string; details?: Record<string, string | number | boolean | null> }

function auditPayload(deps: AdminDeps, a: AuditSpec) {
  const uid = deps.auth.currentUser?.uid;
  if (!uid) throw new AdminError("not-signed-in");
  return {
    adminUid: uid, action: a.action, targetPath: a.targetPath, result: "success", at: serverTimestamp(),
    ...(a.summary ? { summary: a.summary.slice(0, 300) } : {}), ...(a.details ? { details: a.details } : {}),
  };
}
async function writeAudit(deps: AdminDeps, a: AuditSpec) {
  const ref = doc(collection(deps.db, "admin_audit_logs"));
  const b = writeBatch(deps.db); b.set(ref, auditPayload(deps, a)); await b.commit();
}
/** Okuma kaydı: kurallar bir OKUMANIN kayıt bırakmasını zorlayamaz → en iyi çaba (SECURITY.md). Hata arayüzü engellemez. */
async function bestEffortAudit(deps: AdminDeps, a: AuditSpec) { try { await writeAudit(deps, a); } catch { /* yoksay */ } }

interface Step { audit: AuditSpec; write: (b: WriteBatch, auditId: string) => void }
/** Her adım: ayrı audit belgesi + hedef yazma; hepsi TEK atomik batch. Kurallar audit eşleşmesini zorlar. */
async function commit(deps: AdminDeps, steps: Step[]) {
  const b = writeBatch(deps.db);
  for (const s of steps) {
    const ref = doc(collection(deps.db, "admin_audit_logs"));
    b.set(ref, auditPayload(deps, s.audit));
    s.write(b, ref.id);
  }
  try { await b.commit(); } catch (e) { throw mapAdminError(e); }
}

export interface AuditRow { id: string; adminUid: string; action: string; targetPath: string; summary: string; result: string; at: Date | null }
export async function listAudit(deps: AdminDeps, max = 200): Promise<AuditRow[]> {
  try {
    const s = await getDocs(query(collection(deps.db, "admin_audit_logs"), orderBy("at", "desc"), qLimit(max)));
    return s.docs.map((d) => { const x = d.data(); return { id: d.id, adminUid: x.adminUid, action: x.action, targetPath: x.targetPath, summary: x.summary ?? "", result: x.result, at: toDate(x.at) }; });
  } catch (e) { throw mapAdminError(e); }
}

const toDate = (t: unknown): Date | null => (t instanceof Timestamp ? t.toDate() : null);

// ---------------------------------------------------------------------------------------------
// Kullanıcılar + Premium
// ---------------------------------------------------------------------------------------------
export type AccountStatus = "active" | "frozen" | "suspended" | "banned" | "deleted";
export interface UserRow { uid: string; username: string; status: AccountStatus; statusReason: string; createdAt: Date | null; lastActiveAt: Date | null; locale: string }
const userRow = (id: string, x: Record<string, unknown>): UserRow => ({
  uid: id, username: String(x.username ?? ""), status: (x.status as AccountStatus) ?? "active", statusReason: String(x.statusReason ?? ""),
  createdAt: toDate(x.createdAt), lastActiveAt: toDate(x.lastActiveAt), locale: String(x.locale ?? ""),
});

/** Kullanıcı adı öneki VEYA tam UID ile arar (ad taraması yalnızca admin için: kurallar `users` listesini yalnızca admine açar). */
export async function searchUsers(deps: AdminDeps, term: string): Promise<UserRow[]> {
  const t = term.trim();
  if (!t) return [];
  try {
    const out = new Map<string, UserRow>();
    const lower = t.toLowerCase();
    const s = await getDocs(query(collection(deps.db, "users"), orderBy("usernameLower"), where("usernameLower", ">=", lower), where("usernameLower", "<=", lower + ""), qLimit(20)));
    s.docs.forEach((d) => out.set(d.id, userRow(d.id, d.data())));
    if (t.length >= 20 && /^[A-Za-z0-9]+$/.test(t)) {
      const d = await getDoc(doc(deps.db, "users", t));
      if (d.exists()) out.set(d.id, userRow(d.id, d.data()));
    }
    return [...out.values()];
  } catch (e) { throw mapAdminError(e); }
}

export interface EntitlementRow { uid: string; active: boolean; source: string; expiresAt: Date | null; grantedAt: Date | null; username?: string }
export interface UserDetail { user: UserRow; displayName: string; bio: string; themeId: string; entitlement: EntitlementRow | null }
export async function getUserDetail(deps: AdminDeps, uid: string): Promise<UserDetail> {
  try {
    const [u, p, e] = await Promise.all([getDoc(doc(deps.db, "users", uid)), getDoc(doc(deps.db, "profiles", uid)), getDoc(doc(deps.db, "premium_entitlements", uid))]);
    if (!u.exists()) throw new AdminError("not-found");
    void bestEffortAudit(deps, { action: "user_view", targetPath: `users/${uid}`, summary: "Hesap incelendi" });
    const pd = p.data() ?? {};
    return { user: userRow(uid, u.data()), displayName: String(pd.displayName ?? ""), bio: String(pd.bio ?? ""), themeId: String(pd.themeId ?? ""), entitlement: e.exists() ? entRow(uid, e.data()) : null };
  } catch (e) { throw mapAdminError(e); }
}
const entRow = (uid: string, x: Record<string, unknown>): EntitlementRow => ({ uid, active: x.active === true, source: String(x.source ?? ""), expiresAt: toDate(x.expiresAt), grantedAt: toDate(x.grantedAt) });

export async function setUserStatus(deps: AdminDeps, uid: string, status: "active" | "suspended" | "banned", reason: string): Promise<void> {
  if (uid === deps.auth.currentUser?.uid) throw new AdminError("self");
  if (reason.trim().length > 300) throw new AdminError("invalid");
  await requireFresh(deps);
  const cur = await getDoc(doc(deps.db, "users", uid)).catch((e) => { throw mapAdminError(e); });
  if (!cur.exists()) throw new AdminError("not-found");
  if (cur.data().status === status) throw new AdminError("invalid");
  await commit(deps, [{
    audit: { action: "user_status_change", targetPath: `users/${uid}`, summary: `Durum: ${cur.data().status} → ${status}`, details: { from: String(cur.data().status), to: status, reason: reason.trim().slice(0, 200) } },
    write: (b, auditId) => b.update(doc(deps.db, "users", uid), { status, statusReason: status === "active" ? "" : reason.trim(), auditId }),
  }]);
}

export async function grantPremium(deps: AdminDeps, uid: string, days: number | null): Promise<void> {
  if (days !== null && (!Number.isInteger(days) || days < 1 || days > 3650)) throw new AdminError("invalid");
  await requireFresh(deps);
  const ref = doc(deps.db, "premium_entitlements", uid);
  if (!(await getDoc(doc(deps.db, "users", uid)).catch((e) => { throw mapAdminError(e); })).exists()) throw new AdminError("not-found");
  const cur = await getDoc(ref).catch((e) => { throw mapAdminError(e); });
  const expiresAt = days === null ? null : Timestamp.fromMillis(Date.now() + days * 86400000);
  await commit(deps, [{
    audit: { action: "premium_grant", targetPath: `premium_entitlements/${uid}`, summary: days === null ? "Premium verildi (süresiz)" : `Premium verildi (${days} gün)`, details: { days } },
    write: (b, auditId) => cur.exists()
      ? b.update(ref, { active: true, source: "admin", expiresAt, updatedAt: serverTimestamp(), auditId })
      : b.set(ref, { active: true, source: "admin", plan: "premium", grantedAt: serverTimestamp(), expiresAt, updatedAt: serverTimestamp(), auditId }),
  }]);
}
export async function revokePremium(deps: AdminDeps, uid: string): Promise<void> {
  await requireFresh(deps);
  const ref = doc(deps.db, "premium_entitlements", uid);
  const cur = await getDoc(ref).catch((e) => { throw mapAdminError(e); });
  if (!cur.exists()) throw new AdminError("not-found");
  await commit(deps, [{
    audit: { action: "premium_revoke", targetPath: `premium_entitlements/${uid}`, summary: "Premium kaldırıldı" },
    write: (b, auditId) => b.update(ref, { active: false, updatedAt: serverTimestamp(), auditId }),
  }]);
}
export type NoteType = "system" | "moderation" | "premium";
/** Uygulama içi bildirim (Android "Bildirimler" ekranı okur). Yalnızca audit'li admin yazar; anlık/arka plan bildirimi (FCM) YOKTUR. */
export async function sendNotification(deps: AdminDeps, uid: string, type: NoteType, title: string, body: string): Promise<string> {
  const t = title.trim(); const b = body.trim();
  if (!t || t.length > 80 || !b || b.length > 300 || !["system", "moderation", "premium"].includes(type)) throw new AdminError("invalid");
  if (!(await getDoc(doc(deps.db, "users", uid)).catch((e) => { throw mapAdminError(e); })).exists()) throw new AdminError("not-found");
  const ref = doc(collection(deps.db, "notifications"));
  await commit(deps, [{
    audit: { action: "notification_send", targetPath: `notifications/${ref.id}`, summary: `Bildirim: ${type}`, details: { to: uid, type } },
    write: (batch, auditId) => batch.set(ref, { uid, type, title: t, body: b, read: false, createdAt: serverTimestamp(), auditId }),
  }]);
  return ref.id;
}

/** "SHADOW YÖNETİM" toplu duyurusu: tek belge (Spark planında kullanıcı başına yazmadan tüm kayıtlı kullanıcılara görünür). */
export interface BroadcastRow { id: string; title: string; body: string; createdAt: Date | null }
export async function sendBroadcast(deps: AdminDeps, title: string, body: string): Promise<string> {
  const t = title.trim(); const b = body.trim();
  if (!t || t.length > 80 || !b || b.length > 300) throw new AdminError("invalid");
  const ref = doc(collection(deps.db, "broadcasts"));
  await commit(deps, [{
    audit: { action: "notification_send", targetPath: `broadcasts/${ref.id}`, summary: "Toplu duyuru (SHADOW YÖNETİM)", details: { to: "all" } },
    write: (batch, auditId) => batch.set(ref, { title: t, body: b, createdAt: serverTimestamp(), auditId }),
  }]);
  return ref.id;
}
export async function listBroadcasts(deps: AdminDeps, max = 30): Promise<BroadcastRow[]> {
  try {
    const s = await getDocs(query(collection(deps.db, "broadcasts"), orderBy("createdAt", "desc"), qLimit(max)));
    return s.docs.map((d) => { const x = d.data(); return { id: d.id, title: String(x["title"] ?? ""), body: String(x["body"] ?? ""), createdAt: (x["createdAt"] as { toDate?: () => Date } | undefined)?.toDate?.() ?? null }; });
  } catch (e) { throw mapAdminError(e); }
}
export async function deleteBroadcast(deps: AdminDeps, id: string): Promise<void> {
  try { await deleteDoc(doc(deps.db, "broadcasts", id)); } catch (e) { throw mapAdminError(e); }
}

export async function listEntitlements(deps: AdminDeps, max = 100): Promise<EntitlementRow[]> {
  try {
    const s = await getDocs(query(collection(deps.db, "premium_entitlements"), qLimit(max)));
    const rows = s.docs.map((d) => entRow(d.id, d.data()));
    await Promise.all(rows.map(async (r) => { const u = await getDoc(doc(deps.db, "users", r.uid)).catch(() => null); r.username = u?.exists() ? String(u.data()?.username ?? "") : undefined; }));
    return rows;
  } catch (e) { throw mapAdminError(e); }
}

// ---------------------------------------------------------------------------------------------
// Mesajlar + raporlar
// ---------------------------------------------------------------------------------------------
export type ModStatus = "ok" | "flagged" | "removed";
export interface MessageRow { id: string; recipientUid: string; senderSession: string; body: string; createdAt: Date | null; modStatus: ModStatus; replied: boolean; questionId: string }
const msgRow = (id: string, x: Record<string, unknown>): MessageRow => ({
  id, recipientUid: String(x.recipientUid ?? ""), senderSession: String(x.senderSession ?? ""), body: String(x.body ?? ""), createdAt: toDate(x.createdAt),
  modStatus: (x.modStatus as ModStatus) ?? "ok", replied: !!x.reply, questionId: String(x.questionId ?? ""),
});

export async function listMessages(deps: AdminDeps, status: ModStatus | "all" = "all", max = 200): Promise<MessageRow[]> {
  const c: QueryConstraint[] = status === "all" ? [orderBy("createdAt", "desc")] : [where("modStatus", "==", status), orderBy("createdAt", "desc")];
  try { return (await getDocs(query(collection(deps.db, "messages"), ...c, qLimit(max)))).docs.map((d) => msgRow(d.id, d.data())); } catch (e) { throw mapAdminError(e); }
}
/** Saf, test edilebilir arama: gövde, mesaj/alıcı/oturum kimliği, tarih (yyyy-aa-gg) ve soru kimliği. */
export function filterMessages(rows: MessageRow[], term: string): MessageRow[] {
  const t = term.trim().toLowerCase();
  if (!t) return rows;
  return rows.filter((m) => [m.body, m.id, m.recipientUid, m.senderSession, m.questionId, m.createdAt ? m.createdAt.toISOString().slice(0, 10) : ""].some((v) => v.toLowerCase().includes(t)));
}

export interface HintView { deviceCat: string; osCat: string; browserCat: string; screenCat: string; source: string; lang?: string; tzOffsetMin?: number; sentAt: Date | null }
export interface MessageDetail { message: MessageRow; recipientName: string; hint: HintView | null; banned: boolean; reportIds: string[]; telemetry: SenderTelemetry | null; senderUid: string; senderName: string; referrer: string }
export async function getMessageDetail(deps: AdminDeps, id: string): Promise<MessageDetail> {
  try {
    const m = await getDoc(doc(deps.db, "messages", id));
    if (!m.exists()) throw new AdminError("not-found");
    const message = msgRow(id, m.data());
    const [h, r, u, ban, tel] = await Promise.all([
      getDoc(doc(deps.db, "message_hints", id)),
      getDocs(query(collection(deps.db, "message_reports"), where("messageId", "==", id), qLimit(20))),
      getDoc(doc(deps.db, "users", message.recipientUid)),
      getDoc(doc(deps.db, "sender_bans", message.senderSession)),
      getDoc(doc(deps.db, "message_telemetry", id)),
    ]);
    void bestEffortAudit(deps, { action: "message_view", targetPath: `messages/${id}`, summary: "Mesaj incelendi" });
    const hd = h.data();
    return {
      message, recipientName: u.exists() ? String(u.data()?.username ?? "") : "",
      hint: hd ? { deviceCat: hd.deviceCat, osCat: hd.osCat, browserCat: hd.browserCat, screenCat: hd.screenCat, source: hd.source, lang: hd.lang, tzOffsetMin: hd.tzOffsetMin, sentAt: toDate(hd.sentAt) } : null,
      banned: ban.exists() && ban.data()?.active === true, reportIds: r.docs.map((d) => d.id),
      telemetry: tel.exists() ? telemetryRow(tel.data()) : null,
      senderUid: tel.exists() ? String(tel.data()?.senderUid ?? "") : "", senderName: tel.exists() ? String(tel.data()?.senderName ?? "") : "", referrer: tel.exists() ? String(tel.data()?.referrer ?? "") : "",
    };
  } catch (e) { throw mapAdminError(e); }
}

function moderationStep(deps: AdminDeps, id: string, status: ModStatus, why: string): Step {
  return {
    audit: { action: "message_moderate", targetPath: `messages/${id}`, summary: `Moderasyon: ${status}`, details: { status, why: why.slice(0, 200) } },
    write: (b, auditId) => b.update(doc(deps.db, "messages", id), status === "removed" ? { modStatus: status, body: "[removed]", auditId } : { modStatus: status, auditId }),
  };
}
/** removed GERİ ALINAMAZ: gövde '[removed]' ile ezilir (kurallar yalnızca bu değere izin verir). */
export async function moderateMessage(deps: AdminDeps, id: string, status: ModStatus, why = ""): Promise<void> {
  await commit(deps, [moderationStep(deps, id, status, why)]);
}

function banStep(deps: AdminDeps, session: string, active: boolean, reason: string): Step {
  return {
    audit: { action: active ? "sender_ban" : "sender_unban", targetPath: `sender_bans/${session}`, summary: active ? "Gönderen oturumu engellendi" : "Engel kaldırıldı", details: { reason: reason.slice(0, 200) } },
    write: (b, auditId) => b.set(doc(deps.db, "sender_bans", session), { active, reason: reason.trim().slice(0, 200), updatedAt: serverTimestamp(), auditId }),
  };
}
export async function setSenderBan(deps: AdminDeps, session: string, active: boolean, reason: string): Promise<void> {
  if (!session) throw new AdminError("invalid");
  await requireFresh(deps);
  await commit(deps, [banStep(deps, session, active, reason)]);
}

export type ReportStatus = "open" | "reviewing" | "dismissed" | "actioned";
export interface ReportRow { id: string; reporterUid: string; messageId: string; reason: string; note: string; bodySnapshot: string; senderSession: string; status: ReportStatus; resolution: string; createdAt: Date | null }
const repRow = (id: string, x: Record<string, unknown>): ReportRow => ({
  id, reporterUid: String(x.reporterUid ?? ""), messageId: String(x.messageId ?? ""), reason: String(x.reason ?? ""), note: String(x.note ?? ""),
  bodySnapshot: String(x.bodySnapshot ?? ""), senderSession: String(x.senderSession ?? ""), status: x.status as ReportStatus, resolution: String(x.resolution ?? ""), createdAt: toDate(x.createdAt),
});
export async function listReports(deps: AdminDeps, status: ReportStatus | "all" = "open", max = 200): Promise<ReportRow[]> {
  try {
    const c: QueryConstraint[] = status === "all" ? [] : [where("status", "==", status)];
    const rows = (await getDocs(query(collection(deps.db, "message_reports"), ...c, qLimit(max)))).docs.map((d) => repRow(d.id, d.data()));
    return rows.sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0));
  } catch (e) { throw mapAdminError(e); }
}

export type ReportAction = "reviewing" | "dismiss" | "remove" | "remove_and_ban";
/**
 * Rapor akışı: tek atomik batch. `remove*`: mesaj kaldırılır (silinmişse atlanır) + rapor `actioned`; `remove_and_ban`: ayrıca gönderen
 * OTURUMU engellenir (hesap değil: gönderen anonimdir; kalıcı kimliği yoktur). Engel yeniden kimlik doğrulama ister.
 */
export async function resolveReport(deps: AdminDeps, r: ReportRow, action: ReportAction, note: string): Promise<void> {
  if (note.length > 300) throw new AdminError("invalid");
  const steps: Step[] = [];
  const status: ReportStatus = action === "reviewing" ? "reviewing" : action === "dismiss" ? "dismissed" : "actioned";
  if (action === "remove" || action === "remove_and_ban") {
    const m = await getDoc(doc(deps.db, "messages", r.messageId)).catch((e) => { throw mapAdminError(e); });
    if (m.exists() && m.data().modStatus !== "removed") steps.push(moderationStep(deps, r.messageId, "removed", `rapor ${r.id}`));
  }
  if (action === "remove_and_ban") { await requireFresh(deps); steps.push(banStep(deps, r.senderSession, true, `rapor ${r.id}: ${r.reason}`)); }
  steps.push({
    audit: { action: "report_update", targetPath: `message_reports/${r.id}`, summary: `Rapor: ${status}`, details: { status, action } },
    write: (b, auditId) => b.update(doc(deps.db, "message_reports", r.id), { status, resolution: note.trim(), auditId }),
  });
  await commit(deps, steps);
}

// ---------------------------------------------------------------------------------------------
// Oyunlar
// ---------------------------------------------------------------------------------------------
export interface GameRow { slug: string; kind: "game" | "pack"; titleTr: string; titleEn: string; descTr: string; descEn: string; tier: "free" | "premium"; enabled: boolean; order: number; questions: string[]; hasContent: boolean; hasShowcase: boolean }
export async function listGames(deps: AdminDeps): Promise<GameRow[]> {
  try {
    const [g, c] = await Promise.all([getDocs(collection(deps.db, "games")), getDocs(collection(deps.db, "game_catalog"))]);
    const map = new Map<string, GameRow>();
    const base = (slug: string): GameRow => map.get(slug) ?? { slug, kind: "pack", titleTr: "", titleEn: "", descTr: "", descEn: "", tier: "premium", enabled: false, order: 99, questions: [], hasContent: false, hasShowcase: false };
    g.docs.forEach((d) => { const x = d.data(); map.set(d.id, { ...base(d.id), kind: x.kind, titleTr: x.titleTr, titleEn: x.titleEn, tier: x.tier, enabled: x.enabled === true, order: x.order, questions: x.questions ?? [], hasContent: true }); });
    c.docs.forEach((d) => { const x = d.data(); const b = base(d.id); map.set(d.id, { ...b, kind: x.kind, titleTr: x.titleTr, titleEn: x.titleEn, descTr: x.descTr, descEn: x.descEn, tier: x.tier, order: x.order, enabled: b.hasContent ? b.enabled && x.enabled === true : x.enabled === true, hasShowcase: true }); });
    return [...map.values()].sort((a, b) => a.order - b.order || a.slug.localeCompare(b.slug));
  } catch (e) { throw mapAdminError(e); }
}

export interface GameInput { slug: string; kind: "game" | "pack"; titleTr: string; titleEn: string; descTr: string; descEn: string; tier: "free" | "premium"; enabled: boolean; order: number; questions: string[] }
const BUILTIN = ["truth_or_dare", "know_me", "confessions", "flags", "first_impression"];
export function validateGameInput(g: GameInput): string | null {
  if (!/^[a-z0-9_]{3,40}$/.test(g.slug)) return "slug";
  if (BUILTIN.includes(g.slug)) return "builtin";
  if (!g.titleTr.trim() || g.titleTr.length > 80 || !g.titleEn.trim() || g.titleEn.length > 80) return "title";
  if (g.descTr.length > 200 || g.descEn.length > 200) return "desc";
  if (!Number.isInteger(g.order)) return "order";
  if (g.questions.length > 50 || g.questions.some((q) => !q.trim() || q.length > 300)) return "questions";
  return null;
}
function gameSteps(deps: AdminDeps, g: GameInput): Step[] {
  const when = serverTimestamp();
  return [
    {
      audit: { action: "game_upsert", targetPath: `games/${g.slug}`, summary: `İçerik kaydedildi (${g.questions.length} soru)`, details: { enabled: g.enabled, tier: g.tier } },
      write: (b, auditId) => b.set(doc(deps.db, "games", g.slug), { slug: g.slug, kind: g.kind, titleTr: g.titleTr, titleEn: g.titleEn, tier: g.tier, enabled: g.enabled, order: g.order, questions: g.questions, updatedAt: when, auditId }),
    },
    {
      audit: { action: "game_upsert", targetPath: `game_catalog/${g.slug}`, summary: "Vitrin kaydedildi", details: { enabled: g.enabled, tier: g.tier } },
      write: (b, auditId) => b.set(doc(deps.db, "game_catalog", g.slug), { slug: g.slug, kind: g.kind, titleTr: g.titleTr, titleEn: g.titleEn, descTr: g.descTr, descEn: g.descEn, tier: g.tier, enabled: g.enabled, order: g.order, updatedAt: when, auditId }),
    },
  ];
}
export async function saveGame(deps: AdminDeps, g: GameInput): Promise<void> {
  const err = validateGameInput(g);
  if (err) throw new AdminError("invalid", err);
  await commit(deps, gameSteps(deps, g));
}
export async function setGameEnabled(deps: AdminDeps, row: GameRow, enabled: boolean): Promise<void> {
  if (BUILTIN.includes(row.slug)) throw new AdminError("invalid", "builtin");
  const steps: Step[] = [];
  const when = serverTimestamp();
  for (const col of [row.hasContent && "games", row.hasShowcase && "game_catalog"] as const) {
    if (!col) continue;
    steps.push({
      audit: { action: "game_upsert", targetPath: `${col}/${row.slug}`, summary: enabled ? "Etkinleştirildi" : "Devre dışı bırakıldı", details: { enabled } },
      write: (b, auditId) => b.update(doc(deps.db, col, row.slug), { enabled, updatedAt: when, auditId }),
    });
  }
  if (!steps.length) throw new AdminError("not-found");
  await commit(deps, steps);
}

export interface SeedFile { games: Record<string, GameInput>; game_catalog: Record<string, GameInput> }
/** `firebase/seed/games.premium.json` biçimi: `games` (içerik) + `game_catalog` (vitrin). Yalnızca geçerli kayıtlar içe aktarılır. */
export function parseSeed(text: string): GameInput[] {
  let raw: { games?: Record<string, Partial<GameInput>>; game_catalog?: Record<string, Partial<GameInput>> };
  try { raw = JSON.parse(text); } catch { throw new AdminError("invalid", "json"); }
  const slugs = new Set([...Object.keys(raw.games ?? {}), ...Object.keys(raw.game_catalog ?? {})]);
  if (!slugs.size) throw new AdminError("invalid", "empty");
  const out: GameInput[] = [];
  for (const slug of slugs) {
    const g = raw.games?.[slug] ?? {}; const c = raw.game_catalog?.[slug] ?? {};
    const v: GameInput = {
      slug, kind: (c.kind ?? g.kind ?? "pack") as GameInput["kind"], titleTr: String(c.titleTr ?? g.titleTr ?? ""), titleEn: String(c.titleEn ?? g.titleEn ?? ""),
      descTr: String(c.descTr ?? ""), descEn: String(c.descEn ?? ""), tier: (c.tier ?? g.tier ?? "premium") as GameInput["tier"],
      enabled: (c.enabled ?? g.enabled) === true, order: Number(c.order ?? g.order ?? 99), questions: Array.isArray(g.questions) ? g.questions.map(String) : [],
    };
    const err = validateGameInput(v);
    if (err) throw new AdminError("invalid", `${slug}:${err}`);
    out.push(v);
  }
  return out;
}
export async function importGames(deps: AdminDeps, games: GameInput[]): Promise<number> {
  for (const g of games) await saveGame(deps, g);     // her paket kendi atomik batch'inde (batch 500 işlem sınırı)
  return games.length;
}

// ---------------------------------------------------------------------------------------------
// Sistem ayarları
// ---------------------------------------------------------------------------------------------
export interface PublicSettings { environment: string; premiumDevMode: boolean; maintenance: boolean; announcement: string; registrationsOpen: boolean; updatedAt: Date | null }
export async function getPublicSettings(deps: AdminDeps): Promise<PublicSettings | null> {
  try {
    const d = await getDoc(doc(deps.db, "admin_settings", "public"));
    if (!d.exists()) return null;
    const x = d.data();
    return { environment: String(x.environment ?? ""), premiumDevMode: x.premiumDevMode === true, maintenance: x.maintenance === true, announcement: String(x.announcement ?? ""), registrationsOpen: x.registrationsOpen !== false, updatedAt: toDate(x.updatedAt) };
  } catch (e) { throw mapAdminError(e); }
}
/** Ayar belgesi yoksa (yeni kurulum) güvenli varsayılanlarla oluşturur: ortam YALNIZCA production, dev modu kapalı (kurallar da zorlar). */
export async function createPublicSettings(deps: AdminDeps): Promise<void> {
  if (await getPublicSettings(deps)) return;
  await requireFresh(deps);
  await commit(deps, [{
    audit: { action: "settings_update", targetPath: "admin_settings/public", summary: "Ayar belgesi oluşturuldu (production)", details: { environment: "production" } },
    write: (b, auditId) => b.set(doc(deps.db, "admin_settings", "public"), { environment: "production", premiumDevMode: false, maintenance: false, registrationsOpen: true, updatedAt: serverTimestamp(), auditId }),
  }]);
}
export async function updatePublicSettings(deps: AdminDeps, next: { premiumDevMode: boolean; maintenance: boolean; announcement: string; registrationsOpen?: boolean }): Promise<void> {
  const cur = await getPublicSettings(deps);
  if (!cur) throw new AdminError("not-found");
  if (next.premiumDevMode && cur.environment !== "development") throw new AdminError("invalid", "dev-mode-production");
  if (next.announcement.length > 200) throw new AdminError("invalid");
  await requireFresh(deps);
  const devChanged = next.premiumDevMode !== cur.premiumDevMode;
  await commit(deps, [{
    audit: {
      action: devChanged ? "premium_dev_mode" : "settings_update", targetPath: "admin_settings/public",
      summary: `Ayarlar: devMode=${next.premiumDevMode}, bakım=${next.maintenance}, kayıt=${next.registrationsOpen ?? cur.registrationsOpen}`, details: { premiumDevMode: next.premiumDevMode, maintenance: next.maintenance, registrationsOpen: next.registrationsOpen ?? cur.registrationsOpen, environment: cur.environment },
    },
    write: (b, auditId) => b.update(doc(deps.db, "admin_settings", "public"), {
      premiumDevMode: next.premiumDevMode, maintenance: next.maintenance, registrationsOpen: next.registrationsOpen ?? cur.registrationsOpen, announcement: next.announcement.trim() ? next.announcement.trim() : deleteField(), updatedAt: serverTimestamp(), auditId,
    }),
  }]);
}

// ---------------------------------------------------------------------------------------------
// Güvenlik olayları (İSTEMCİ BEYANI)
// ---------------------------------------------------------------------------------------------
export interface SecurityRow { id: string; type: string; severity: string; actorUid: string; result: string; ts: Date | null; reviewed: boolean; reviewNote: string }
export async function listSecurityEvents(deps: AdminDeps, max = 200): Promise<SecurityRow[]> {
  try {
    return (await getDocs(query(collection(deps.db, "security_events"), orderBy("ts", "desc"), qLimit(max)))).docs.map((d) => {
      const x = d.data(); return { id: d.id, type: x.type, severity: x.severity, actorUid: x.actorUid, result: x.result, ts: toDate(x.ts), reviewed: x.reviewed === true, reviewNote: String(x.reviewNote ?? "") };
    });
  } catch (e) { throw mapAdminError(e); }
}
export async function reviewSecurityEvent(deps: AdminDeps, id: string, reviewed: boolean, note: string): Promise<void> {
  if (note.length > 300) throw new AdminError("invalid");
  await commit(deps, [{
    audit: { action: "security_event_review", targetPath: `security_events/${id}`, summary: reviewed ? "Olay incelendi" : "İnceleme geri alındı" },
    write: (b, auditId) => b.update(doc(deps.db, "security_events", id), { reviewed, reviewNote: note.trim(), auditId }),
  }]);
}

// ---------------------------------------------------------------------------------------------
// Genel bakış + toplulaştırmalar
// ---------------------------------------------------------------------------------------------
export interface Counts { users: number | null; messages: number | null; flagged: number | null; openReports: number | null; unreviewedEvents: number | null; premiumActive: number | null; messagesToday?: number | null; activeSessions?: number | null; bannedIps?: number | null }
async function count(deps: AdminDeps, col: string, ...c: QueryConstraint[]): Promise<number | null> {
  try { return (await getCountFromServer(query(collection(deps.db, col), ...c))).data().count; } catch { return null; }
}
export async function dashboardCounts(deps: AdminDeps): Promise<Counts> {
  const dayStart = new Date(); dayStart.setHours(0, 0, 0, 0);
  const [users, messages, flagged, openReports, unreviewedEvents, premiumActive, messagesToday, activeSessions, bannedIps] = await Promise.all([
    count(deps, "users"), count(deps, "messages"), count(deps, "messages", where("modStatus", "==", "flagged")),
    count(deps, "message_reports", where("status", "==", "open")), count(deps, "security_events", where("reviewed", "==", false)),
    count(deps, "premium_entitlements", where("active", "==", true)),
    count(deps, "messages", where("createdAt", ">=", Timestamp.fromDate(dayStart))),
    count(deps, "client_sessions", where("lastSeen", ">=", Timestamp.fromMillis(Date.now() - 5 * 60_000))),
    count(deps, "ip_bans"),
  ]);
  return { users, messages, flagged, openReports, unreviewedEvents, premiumActive, messagesToday, activeSessions, bannedIps };
}

export interface Bucket { key: string; n: number }
export function tally<T>(rows: T[], pick: (r: T) => string): Bucket[] {
  const m = new Map<string, number>();
  rows.forEach((r) => { const k = pick(r); m.set(k, (m.get(k) ?? 0) + 1); });
  return [...m].map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n || a.key.localeCompare(b.key));
}
export const dayOf = (d: Date | null) => (d ? d.toISOString().slice(0, 10) : "—");

export interface VisitSample { total: number; byDevice: Bucket[]; bySource: Bucket[]; byDay: Bucket[]; truncated: boolean }
export async function visitSample(deps: AdminDeps, max = 500): Promise<VisitSample> {
  try {
    const s = await getDocs(query(collection(deps.db, "visits"), orderBy("lastAt", "desc"), qLimit(max)));
    const rows = s.docs.map((d) => d.data());
    return {
      total: rows.reduce((a, r) => a + (Number(r.count) || 1), 0), byDevice: tally(rows, (r) => String(r.deviceCat)), bySource: tally(rows, (r) => String(r.source)),
      byDay: tally(rows, (r) => dayOf(toDate(r.lastAt))).sort((a, b) => b.key.localeCompare(a.key)).slice(0, 14), truncated: s.size >= max,
    };
  } catch (e) { throw mapAdminError(e); }
}
export interface ActivityRow { id: string; uid: string; type: string; result: string; ts: Date | null }
export async function activitySample(deps: AdminDeps, max = 300): Promise<{ rows: ActivityRow[]; byType: Bucket[] }> {
  try {
    const s = await getDocs(query(collection(deps.db, "user_activity"), orderBy("ts", "desc"), qLimit(max)));
    const rows = s.docs.map((d) => { const x = d.data(); return { id: d.id, uid: x.uid, type: x.type, result: x.result, ts: toDate(x.ts) }; });
    return { rows, byType: tally(rows, (r) => r.type) };
  } catch (e) { throw mapAdminError(e); }
}
export interface MessageStats { sample: number; byDay: Bucket[]; byMod: Bucket[]; repliedPct: number; hintDevice: Bucket[]; hintSource: Bucket[] }
export async function messageStats(deps: AdminDeps, max = 500): Promise<MessageStats> {
  try {
    const [m, h] = await Promise.all([
      getDocs(query(collection(deps.db, "messages"), orderBy("createdAt", "desc"), qLimit(max))),
      getDocs(query(collection(deps.db, "message_hints"), orderBy("sentAt", "desc"), qLimit(max))),
    ]);
    const rows = m.docs.map((d) => msgRow(d.id, d.data())); const hints = h.docs.map((d) => d.data());
    return {
      sample: rows.length, byDay: tally(rows, (r) => dayOf(r.createdAt)).sort((a, b) => b.key.localeCompare(a.key)).slice(0, 14), byMod: tally(rows, (r) => r.modStatus),
      repliedPct: rows.length ? Math.round((rows.filter((r) => r.replied).length / rows.length) * 100) : 0,
      hintDevice: tally(hints, (r) => String(r.deviceCat)), hintSource: tally(hints, (r) => String(r.source)),
    };
  } catch (e) { throw mapAdminError(e); }
}


// ---------------------------------------------------------------------------------------------
// Aşama 11 — Telemetri (İSTEMCİ BEYANI): oturumlar, olaylar, gönderen telemetrisi, IP engelleri, log temizleme
// IP/ülke/şehir/ISP bilgisi ziyaretçinin tarayıcısı tarafından bildirilir; doğrulanamaz, VPN/özel istemciyle sahtelenebilir.
// ---------------------------------------------------------------------------------------------
export interface SenderTelemetry { ip: string; country: string; city: string; isp: string; deviceType: string; os: string; browser: string; screen: string; at: Date | null }
function telemetryRow(x: Record<string, unknown>): SenderTelemetry {
  return { ip: String(x.ip ?? ""), country: String(x.country ?? ""), city: String(x.city ?? ""), isp: String(x.isp ?? ""), deviceType: String(x.deviceType ?? ""), os: String(x.os ?? ""), browser: String(x.browser ?? ""), screen: String(x.screen ?? ""), at: toDate(x.sentAt ?? x.lastSeen) };
}
export interface SessionRow extends SenderTelemetry { id: string; uid: string; role: string; path: string; actions: number; firstSeen: Date | null; lastSeen: Date | null; referrer: string; username: string }
/** Çevrimiçi eşiği: son görülme 5 dk içinde (istemci ≥2 dk'da bir kalp atışı yazar). */
export const ONLINE_MS = 5 * 60_000;
export const isOnline = (lastSeen: Date | null, now = Date.now()) => !!lastSeen && now - lastSeen.getTime() < ONLINE_MS;
const sessionRow = (id: string, x: Record<string, unknown>): SessionRow => ({ ...telemetryRow(x), id, uid: String(x.uid ?? ""), role: String(x.role ?? ""), path: String(x.path ?? ""), actions: Number(x.actions ?? 0), firstSeen: toDate(x.firstSeen), lastSeen: toDate(x.lastSeen), referrer: String(x.referrer ?? ""), username: String(x.username ?? "") });
export async function listSessions(deps: AdminDeps, max = 300): Promise<SessionRow[]> {
  try {
    return (await getDocs(query(collection(deps.db, "client_sessions"), orderBy("lastSeen", "desc"), qLimit(max)))).docs.map((d) => sessionRow(d.id, d.data()));
  } catch (e) { throw mapAdminError(e); }
}
/** Canlı radar: en son oturumlar (siteye girenler) gerçek zamanlı. Dönen fonksiyon dinlemeyi bırakır. */
export function subscribeSessions(deps: AdminDeps, onData: (rows: SessionRow[]) => void, onError: (e: AdminError) => void, max = 40): () => void {
  return onSnapshot(query(collection(deps.db, "client_sessions"), orderBy("lastSeen", "desc"), qLimit(max)), (s) => onData(s.docs.map((d) => sessionRow(d.id, d.data()))), (e) => onError(mapAdminError(e)));
}
export interface EventRow { id: string; sessionId: string; uid: string; type: string; path: string; target: string; ts: Date | null }
const eventRow = (id: string, x: Record<string, unknown>): EventRow => ({ id, sessionId: String(x.sessionId ?? ""), uid: String(x.uid ?? ""), type: String(x.type ?? ""), path: String(x.path ?? ""), target: String(x.target ?? ""), ts: toDate(x.ts) });
export async function listSessionEvents(deps: AdminDeps, sessionId: string, max = 100): Promise<EventRow[]> {
  try {
    return (await getDocs(query(collection(deps.db, "client_events"), where("sessionId", "==", sessionId), orderBy("ts", "desc"), qLimit(max)))).docs
      .map((d) => eventRow(d.id, d.data()));
  } catch (e) { throw mapAdminError(e); }
}
export interface SenderRow extends SenderTelemetry { messageId: string; senderSession: string; senderUid: string; senderName: string; referrer: string }
const senderRow = (id: string, x: Record<string, unknown>): SenderRow => ({ ...telemetryRow(x), messageId: id, senderSession: String(x.senderSession ?? ""), senderUid: String(x.senderUid ?? ""), senderName: String(x.senderName ?? ""), referrer: String(x.referrer ?? "") });
export async function listSenderTelemetry(deps: AdminDeps, max = 300): Promise<SenderRow[]> {
  try {
    return (await getDocs(query(collection(deps.db, "message_telemetry"), orderBy("sentAt", "desc"), qLimit(max)))).docs
      .map((d) => senderRow(d.id, d.data()));
  } catch (e) { throw mapAdminError(e); }
}
export interface IpBanRow { key: string; ip: string; reason: string; bannedAt: Date | null }
export async function listIpBans(deps: AdminDeps, max = 500): Promise<IpBanRow[]> {
  try {
    return (await getDocs(query(collection(deps.db, "ip_bans"), qLimit(max)))).docs.map((d) => ({ key: d.id, ip: String(d.data().ip ?? ""), reason: String(d.data().reason ?? ""), bannedAt: toDate(d.data().bannedAt) }));
  } catch (e) { throw mapAdminError(e); }
}
export async function ipKey(ip: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip.trim().toLowerCase()));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const validIp = (ip: string) => ip.length >= 3 && ip.length <= 45 && ip !== "bilinmiyor" && /^[0-9a-fA-F:.]+$/.test(ip);
/** KRİTİK: yeni kimlik doğrulama + audit. İstemci beyanlı IP'ye dayanır; kararlı saldırgan atlayabilir (SECURITY M). */
export async function banIp(deps: AdminDeps, ip: string, reason: string): Promise<void> {
  if (!validIp(ip.trim()) || reason.length > 200) throw new AdminError("invalid");
  await requireFresh(deps);
  const key = await ipKey(ip); const uid = deps.auth.currentUser?.uid ?? "";
  await commit(deps, [{
    audit: { action: "ip_ban", targetPath: `ip_bans/${key}`, summary: `IP engellendi: ${ip.trim()}`, details: { reason: reason.slice(0, 200) } },
    write: (b, auditId) => b.set(doc(deps.db, "ip_bans", key), { ip: ip.trim(), reason: reason.trim(), bannedAt: serverTimestamp(), adminUid: uid, auditId }),
  }]);
}
export async function unbanIp(deps: AdminDeps, key: string, ip: string): Promise<void> {
  await requireFresh(deps);
  await commit(deps, [{
    audit: { action: "ip_unban", targetPath: `ip_bans/${key}`, summary: `IP engeli kaldırıldı: ${ip}` },
    write: (b) => b.delete(doc(deps.db, "ip_bans", key)),
  }]);
}

export interface IpSummary { ip: string; country: string; city: string; isp: string; sessions: number; actions: number; messages: number; lastSeen: Date | null; devices: string[]; banned: boolean; banKey?: string }
/** Oturum + gönderen telemetrisi örneğinden tekil IP özeti (örnek sınırlıdır; tam sayım değildir). */
export function summarizeIps(sessions: SessionRow[], senders: SenderRow[], bans: IpBanRow[]): IpSummary[] {
  const m = new Map<string, IpSummary>();
  const get = (t: SenderTelemetry): IpSummary => {
    let r = m.get(t.ip);
    if (!r) { r = { ip: t.ip, country: t.country, city: t.city, isp: t.isp, sessions: 0, actions: 0, messages: 0, lastSeen: null, devices: [], banned: false }; m.set(t.ip, r); }
    return r;
  };
  const dev = (r: IpSummary, t: SenderTelemetry) => { const d = `${t.deviceType}/${t.browser}`; if (!r.devices.includes(d) && r.devices.length < 4) r.devices.push(d); };
  for (const s of sessions) { const r = get(s); r.sessions += 1; r.actions += s.actions; dev(r, s); if (s.lastSeen && (!r.lastSeen || s.lastSeen > r.lastSeen)) r.lastSeen = s.lastSeen; }
  for (const s of senders) { const r = get(s); r.messages += 1; dev(r, s); if (s.at && (!r.lastSeen || s.at > r.lastSeen)) r.lastSeen = s.at; }
  const banned = new Map(bans.map((b) => [b.ip, b.key]));
  for (const r of m.values()) { r.banned = banned.has(r.ip); r.banKey = banned.get(r.ip); }
  return [...m.values()].sort((a, b) => (b.lastSeen?.getTime() ?? 0) - (a.lastSeen?.getTime() ?? 0));
}

/** Bir IP'nin tüm hareketleri: oturumlar + o oturumların olayları + o IP'den gönderilen mesajlar. */
export async function ipActivity(deps: AdminDeps, ip: string): Promise<{ sessions: SessionRow[]; events: EventRow[]; messages: SenderRow[] }> {
  try {
    const [ss, ms] = await Promise.all([
      getDocs(query(collection(deps.db, "client_sessions"), where("ip", "==", ip), qLimit(50))),
      getDocs(query(collection(deps.db, "message_telemetry"), where("ip", "==", ip), qLimit(50))),
    ]);
    const sessions = ss.docs.map((d) => sessionRow(d.id, d.data()))
      .sort((a, b) => (b.lastSeen?.getTime() ?? 0) - (a.lastSeen?.getTime() ?? 0));
    const events = (await Promise.all(sessions.slice(0, 5).map((s) => listSessionEvents(deps, s.id, 50)))).flat().sort((a, b) => (b.ts?.getTime() ?? 0) - (a.ts?.getTime() ?? 0));
    const messages = ms.docs.map((d) => senderRow(d.id, d.data()));
    return { sessions, events, messages };
  } catch (e) { throw mapAdminError(e); }
}

/** Eski telemetri kayıtlarını siler (oturum, olay, gönderen telemetrisi). Tek batch'te en çok ~450 silme; kalan varsa tekrar çalıştırılır. */
export async function clearOldLogs(deps: AdminDeps, olderThanDays: number): Promise<{ sessions: number; events: number; senders: number }> {
  if (!(olderThanDays >= 0 && olderThanDays <= 365)) throw new AdminError("invalid");
  await requireFresh(deps);
  const cutoff = Timestamp.fromMillis(Date.now() - olderThanDays * 86_400_000);
  try {
    const [s, e, m] = await Promise.all([
      getDocs(query(collection(deps.db, "client_sessions"), where("lastSeen", "<", cutoff), qLimit(150))),
      getDocs(query(collection(deps.db, "client_events"), where("ts", "<", cutoff), qLimit(150))),
      getDocs(query(collection(deps.db, "message_telemetry"), where("sentAt", "<", cutoff), qLimit(150))),
    ]);
    const n = s.size + e.size + m.size;
    if (n === 0) return { sessions: 0, events: 0, senders: 0 };
    await commit(deps, [{
      audit: { action: "logs_clear", targetPath: "client_sessions", summary: `Telemetri temizlendi (>${olderThanDays} gün)`, details: { sessions: s.size, events: e.size, senders: m.size, days: olderThanDays } },
      write: (b) => { for (const d of [...s.docs, ...e.docs, ...m.docs]) b.delete(d.ref); },
    }]);
    return { sessions: s.size, events: e.size, senders: m.size };
  } catch (err) { throw mapAdminError(err); }
}

/** Bir üyenin son oturumları (IP/cihaz; istemci beyanı). */
export async function userSessions(deps: AdminDeps, uid: string, max = 20): Promise<SessionRow[]> {
  try {
    return (await getDocs(query(collection(deps.db, "client_sessions"), where("uid", "==", uid), qLimit(max)))).docs.map((d) => sessionRow(d.id, d.data())).sort((a, b) => (b.lastSeen?.getTime() ?? 0) - (a.lastSeen?.getTime() ?? 0));
  } catch (e) { throw mapAdminError(e); }
}

// ---------------------------------------------------------------------------------------------
// Aşama 12 — Global mesaj akışı (Global Inbox), kayıtlı kullanıcı listesi + içgörü, toplu log temizliği
// ---------------------------------------------------------------------------------------------
export interface FeedRow {
  id: string; recipientUid: string; recipientName: string; body: string; createdAt: Date | null; modStatus: ModStatus; replied: boolean; senderSession: string;
  /** Gönderenin İDDİA ettiği kayıtlı hesap (aynı tarayıcıda giriş açıksa; doğrulanamaz). */
  senderName: string; senderUid: string;
  tel: SenderTelemetry | null; referrer: string; questionId: string;
}

/**
 * Sisteme düşen HER anonim mesajın canlı akışı. `messages` ve `message_telemetry` iki ayrı gerçek zamanlı dinleme olarak birleştirilir
 * (mesaj kimliği = telemetri kimliği). Alıcı adları önbellekli `users` okumasıyla çözülür. Dönen fonksiyon dinlemeyi bırakır.
 * Spark kotası: yalnızca son `max` kayıt dinlenir; yeni mesajda yalnızca değişen belge okunur.
 */
export function subscribeLiveFeed(deps: AdminDeps, onData: (rows: FeedRow[]) => void, onError: (e: AdminError) => void, max = 100, onStatus?: (s: { messages: number; telemetry: number; at: Date }) => void): () => void {
  let msgs: Array<{ id: string; x: Record<string, unknown> }> | null = null;
  const tels = new Map<string, SenderRow>();
  const names = new Map<string, string>();
  const pending = new Set<string>();
  let alive = true;
  const emit = () => {
    if (!alive || !msgs) return;
    onStatus?.({ messages: msgs.length, telemetry: tels.size, at: new Date() });
    onData(msgs.map(({ id, x }) => {
      const m = msgRow(id, x); const t = tels.get(id);
      return {
        id, recipientUid: m.recipientUid, recipientName: names.get(m.recipientUid) ?? "", body: m.body, createdAt: m.createdAt, modStatus: m.modStatus, replied: m.replied,
        senderSession: m.senderSession, senderName: t?.senderName ?? "", senderUid: t?.senderUid ?? "", tel: t ?? null, referrer: t?.referrer ?? "", questionId: m.questionId,
      };
    }));
  };
  const resolveNames = () => {
    for (const { x } of msgs ?? []) {
      const uid = String(x.recipientUid ?? "");
      if (!uid || names.has(uid) || pending.has(uid)) continue;
      pending.add(uid);
      getDoc(doc(deps.db, "users", uid)).then((u) => { names.set(uid, u.exists() ? String(u.data()?.username ?? "") : "(silinmiş)"); }).catch(() => { names.set(uid, "?"); }).finally(() => { pending.delete(uid); emit(); });
    }
  };
  const fail = (e: unknown) => { if (alive) onError(mapAdminError(e)); };
  const u1 = onSnapshot(query(collection(deps.db, "messages"), orderBy("createdAt", "desc"), qLimit(max)), (s) => { msgs = s.docs.map((d) => ({ id: d.id, x: d.data() })); emit(); resolveNames(); }, fail);
  const u2 = onSnapshot(query(collection(deps.db, "message_telemetry"), orderBy("sentAt", "desc"), qLimit(max)), (s) => { tels.clear(); s.docs.forEach((d) => tels.set(d.id, senderRow(d.id, d.data()))); emit(); }, fail);
  return () => { alive = false; u1(); u2(); };
}

/** Mesajın atıldığı bağlantının yolu: ngl/soru-zarı → /u/<kullanıcı>, kart → /u/<kullanıcı>?c=<kart>. */
export function feedLinkPath(r: Pick<FeedRow, "recipientName" | "questionId">): string {
  const u = r.recipientName ? `/u/${r.recipientName}` : "/u/?";
  const m = /^c:([a-z0-9]+)$/.exec(r.questionId);
  return m && m[1] !== "ngl" ? `${u}?c=${m[1]}` : u;
}

/** Filtre: gövde, alıcı, IP, ülke/şehir, cihaz, tarayıcı, gönderen hesap adı. Saf ve test edilebilir. */
export function filterFeed(rows: FeedRow[], term: string): FeedRow[] {
  const t = term.trim().toLowerCase();
  if (!t) return rows;
  return rows.filter((r) => [r.body, r.recipientName, r.senderName, r.id, r.tel?.ip ?? "", r.tel?.country ?? "", r.tel?.city ?? "", r.tel?.deviceType ?? "", r.tel?.os ?? "", r.tel?.browser ?? "", r.tel?.isp ?? "", r.senderSession, feedLinkPath(r)].some((v) => v.toLowerCase().includes(t)));
}

/** Kayıtlı kullanıcılar (en yeni önce). Kurallar: `users` listesi yalnızca admin. */
export async function listRecentUsers(deps: AdminDeps, max = 100): Promise<UserRow[]> {
  try { return (await getDocs(query(collection(deps.db, "users"), orderBy("createdAt", "desc"), qLimit(max)))).docs.map((d) => userRow(d.id, d.data())); } catch (e) { throw mapAdminError(e); }
}

export interface UserInsight {
  received: number | null; sent: number | null; lastSession: SessionRow | null; sessions: SessionRow[];
  /** Kullanıcının (iddia edilen hesapla) gönderdiği mesajlar: gövde + alıcı + zaman. */
  sentMessages: Array<{ id: string; body: string; recipientName: string; at: Date | null; ip: string }>;
  timeline: EventRow[];
}
/** Üye içgörüsü: alınan/gönderilen sayısı, son IP/cihaz, attığı mesajlar ve tüm adımlarının zaman çizelgesi. */
export async function userInsight(deps: AdminDeps, uid: string): Promise<UserInsight> {
  try {
    const [received, sent, sessions, tel, ev] = await Promise.all([
      count(deps, "messages", where("recipientUid", "==", uid)),
      count(deps, "message_telemetry", where("senderUid", "==", uid)),
      userSessions(deps, uid, 20),
      getDocs(query(collection(deps.db, "message_telemetry"), where("senderUid", "==", uid), orderBy("sentAt", "desc"), qLimit(30))).catch(() => null),
      getDocs(query(collection(deps.db, "client_events"), where("uid", "==", uid), orderBy("ts", "desc"), qLimit(100))).catch(() => null),
    ]);
    const rows = tel?.docs ?? [];
    const sentMessages = await Promise.all(rows.map(async (d) => {
      const m = await getDoc(doc(deps.db, "messages", d.id)).catch(() => null);
      const rid = m?.exists() ? String(m.data()?.recipientUid ?? "") : "";
      const u = rid ? await getDoc(doc(deps.db, "users", rid)).catch(() => null) : null;
      return { id: d.id, body: m?.exists() ? String(m.data()?.body ?? "") : "(silinmiş)", recipientName: u?.exists() ? String(u.data()?.username ?? "") : "", at: toDate(d.data().sentAt), ip: String(d.data().ip ?? "") };
    }));
    return { received, sent, lastSession: sessions[0] ?? null, sessions, sentMessages, timeline: (ev?.docs ?? []).map((d) => eventRow(d.id, d.data())) };
  } catch (e) { throw mapAdminError(e); }
}

/** Tek bir oturumun tüm adımları (kronolojik, eskiden yeniye). */
export async function sessionTimeline(deps: AdminDeps, sessionId: string): Promise<EventRow[]> {
  return (await listSessionEvents(deps, sessionId, 200)).slice().reverse();
}

/** TÜM telemetriyi siler: her turda ≤~450 kayıt; boşalana (en çok 40 tur) kadar tekrarlar. Audit her turda yazılır. */
export async function clearAllLogs(deps: AdminDeps, onProgress?: (deleted: number) => void): Promise<{ sessions: number; events: number; senders: number }> {
  const total = { sessions: 0, events: 0, senders: 0 };
  for (let i = 0; i < 40; i++) {
    const r = await clearOldLogs(deps, 0);
    total.sessions += r.sessions; total.events += r.events; total.senders += r.senders;
    onProgress?.(total.sessions + total.events + total.senders);
    if (r.sessions + r.events + r.senders === 0) break;
  }
  return total;
}

// --- Gerçek zamanlı dinleyiciler (panel sayfaları ANINDA güncellenir) ---
function watch<T>(q: Query, map: (id: string, x: Record<string, unknown>) => T, onData: (rows: T[]) => void, onError: (e: unknown) => void): () => void {
  return onSnapshot(q, (s) => onData(s.docs.map((d) => map(d.id, d.data() as Record<string, unknown>))), (e) => onError(mapAdminError(e)));
}
export function subscribeMessages(deps: AdminDeps, status: ModStatus | "all", onData: (r: MessageRow[]) => void, onError: (e: unknown) => void, max = 200): () => void {
  const c: QueryConstraint[] = status === "all" ? [orderBy("createdAt", "desc")] : [where("modStatus", "==", status), orderBy("createdAt", "desc")];
  return watch(query(collection(deps.db, "messages"), ...c, qLimit(max)), msgRow, onData, onError);
}
export function subscribeSessionList(deps: AdminDeps, onData: (r: SessionRow[]) => void, onError: (e: unknown) => void, max = 300): () => void {
  return watch(query(collection(deps.db, "client_sessions"), orderBy("lastSeen", "desc"), qLimit(max)), sessionRow, onData, onError);
}
export function subscribeSenderTelemetry(deps: AdminDeps, onData: (r: SenderRow[]) => void, onError: (e: unknown) => void, max = 300): () => void {
  return watch(query(collection(deps.db, "message_telemetry"), orderBy("sentAt", "desc"), qLimit(max)), senderRow, onData, onError);
}
export function subscribeIpBans(deps: AdminDeps, onData: (r: IpBanRow[]) => void, onError: (e: unknown) => void, max = 500): () => void {
  return watch(query(collection(deps.db, "ip_bans"), qLimit(max)), (id, x) => ({ key: id, ip: String(x.ip ?? ""), reason: String(x.reason ?? ""), bannedAt: toDate(x.bannedAt) }), onData, onError);
}
export function subscribeRecentUsers(deps: AdminDeps, onData: (r: UserRow[]) => void, onError: (e: unknown) => void, max = 100): () => void {
  return watch(query(collection(deps.db, "users"), orderBy("createdAt", "desc"), qLimit(max)), userRow, onData, onError);
}
export function subscribeReports(deps: AdminDeps, status: ReportStatus | "all", onData: (r: ReportRow[]) => void, onError: (e: unknown) => void, max = 200): () => void {
  const c: QueryConstraint[] = status === "all" ? [] : [where("status", "==", status)];
  return watch(query(collection(deps.db, "message_reports"), ...c, qLimit(max)), repRow,
    (rows) => onData([...rows].sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0))), onError);
}
