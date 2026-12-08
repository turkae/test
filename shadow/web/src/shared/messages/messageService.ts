import {
  collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, orderBy, query, serverTimestamp, setDoc, updateDoc, where, limit, writeBatch,
  type Timestamp,
} from "firebase/firestore";
import { checkMessage, MESSAGE_MAX } from "../domain/contentFilter";
import type { Hints } from "../domain/hints";
import type { Deps } from "../auth/accountService";
import { ensureAnonymousSession } from "../auth/accountService";
import { MessageError, mapMessageError } from "./errors";


/** Kurallardaki sabitlerle AYNI (firestore.rules → sender_limits): ön denetim içindir, güvenlik sınırı kurallardır. */
export const COOLDOWN_SEC = 20;
export const DAILY_LIMIT = 30;
export const REPORT_REASONS = ["spam", "harassment", "hate", "threat", "sexual", "other"] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

/** Kuralların `dayKey()` işleviyle aynı: UTC yyyymmdd. */
export const utcDayKey = (d = new Date()) => d.getUTCFullYear() * 10000 + (d.getUTCMonth() + 1) * 100 + d.getUTCDate();

// ---------------------------------------------------------------------------------------------
// Gönderme (anonim oturum, AYRI Firebase uygulaması)
// ---------------------------------------------------------------------------------------------

/** `telemetry`: gönderen IP/cihaz özeti (İSTEMCİ BEYANI; yalnızca admin okur). Verilmezse yazılmaz. Alan `senderSession` servis içinde doldurulur. */
export interface SendInput { recipientUid: string; body: string; questionId?: string; hints: Hints; telemetry?: Record<string, unknown> }
export interface SendResult { id: string }

/**
 * Tek batch: messages + message_hints + sender_limits (kurallar üçünün birlikte olmasını zorunlu kılar).
 * Ön denetimler (içerik, 20 sn bekleme, günlük 30) kullanıcıya erken ve anlaşılır geri bildirim içindir;
 * asıl zorlama kurallardadır. Reddedilme nedeni (engelli mi, yasaklı mı, sınır mı) gönderene AYRINTILI söylenmez.
 */
export async function sendMessage(senderDeps: Deps, input: SendInput, now: () => Date = () => new Date()): Promise<SendResult> {
  const check = checkMessage(input.body);
  if (!check.ok) throw new MessageError(check.reason);
  const user = await ensureAnonymousSession(senderDeps.auth);
  const { db } = senderDeps;
  const me = user.uid;

  let dayCount = 1;
  try {
    const lim = await getDoc(doc(db, "sender_limits", me));
    if (lim.exists()) {
      const d = lim.data() as { lastSentAt?: Timestamp; dayKey: number; dayCount: number };
      const last = d.lastSentAt?.toMillis() ?? 0;
      const wait = COOLDOWN_SEC - Math.floor((now().getTime() - last) / 1000);
      if (wait > 0) throw new MessageError("cooldown", wait);
      if (d.dayKey === utcDayKey(now())) {
        if (d.dayCount >= DAILY_LIMIT) throw new MessageError("daily-limit");
        dayCount = d.dayCount + 1;
      }
    }
  } catch (e) { throw mapMessageError(e); }

  const msgRef = doc(collection(db, "messages"));
  const b = writeBatch(db);
  b.set(msgRef, {
    recipientUid: input.recipientUid, senderSession: me, body: input.body,
    ...(input.questionId ? { questionId: input.questionId } : {}),
    createdAt: serverTimestamp(), favorite: false, archived: false, modStatus: "ok",
  });
  b.set(doc(db, "message_hints", msgRef.id), {
    recipientUid: input.recipientUid, senderSession: me, ...input.hints, sentAt: serverTimestamp(), trust: "client_reported",
  });
  b.set(doc(db, "sender_limits", me), { lastSentAt: serverTimestamp(), lastMessageId: msgRef.id, dayKey: utcDayKey(now()), dayCount });
  try { await b.commit(); } catch (e) {
    const err = mapMessageError(e);
    // İzin reddi: hesap artık görünmüyorsa "closed", aksi halde nedeni açıklamayan genel "denied".
    if (err.code === "denied") {
      try { await getDoc(doc(db, "profiles", input.recipientUid)); } catch { throw new MessageError("closed", undefined, e); }
    }
    console.error("[shadow] mesaj yazımı reddedildi:", (e as { code?: string })?.code, (e as { message?: string })?.message);
    throw err;
  }
  // Telemetri (yalnızca admin okur) mesajdan SONRA, en iyi çabayla yazılır: telemetri hatası mesajın ulaşmasını ASLA engellemez.
  // Kurallar: message_telemetry yalnızca ilgili mesaj var olduğunda ve aynı anonim oturum tarafından oluşturulabilir.
  if (input.telemetry) {
    try { await setDoc(doc(db, "message_telemetry", msgRef.id), { ...input.telemetry, senderSession: me, sentAt: serverTimestamp() }); }
    catch (e) { console.warn("[shadow] telemetri yazılamadı (mesaj gönderildi):", (e as { code?: string })?.code); }
  }
  return { id: msgRef.id };
}

// ---------------------------------------------------------------------------------------------
// Gelen kutusu (kayıtlı alıcı)
// ---------------------------------------------------------------------------------------------

/**
 * Arayüze verilen mesaj görünümü. `senderSession` (anonim oturum kimliği) BİLİNÇLİ OLARAK YOKTUR:
 * engelleme/raporlama bu kimliği yalnızca servis içinde, mesaj kimliği üzerinden kullanır.
 */
export interface MessageView {
  id: string; body: string; questionId?: string; createdAt: Date | null;
  favorite: boolean; archived: boolean; read: boolean; reply?: { text: string; at: Date | null };
  modStatus: "ok" | "flagged" | "removed"; senderBlocked: boolean;
}
interface RawMessage {
  recipientUid: string; senderSession: string; body: string; questionId?: string; createdAt?: Timestamp | null;
  favorite: boolean; archived: boolean; readAt?: Timestamp | null; reply?: { text: string; at?: Timestamp | null }; modStatus: "ok" | "flagged" | "removed";
}

export const INBOX_LIMIT = 200;

/**
 * Gerçek zamanlı gelen kutusu: messages (recipientUid == uid) + blocked_users (ownerUid == uid) dinlenir ve
 * birleştirilir. Sorgular kuralların gerektirdiği filtreleri içerir (aksi halde list reddedilir).
 * Dönen fonksiyon dinlemeyi bırakır.
 */
export function subscribeInbox(deps: Deps, uid: string, onData: (m: MessageView[]) => void, onError: (e: MessageError) => void): () => void {
  let raws: Array<{ id: string; d: RawMessage }> | null = null;
  let blocked: Set<string> | null = null;
  const emit = () => {
    if (!raws || !blocked) return;
    const bl = blocked;
    onData(raws.map(({ id, d }) => ({
      id, body: d.body, ...(d.questionId ? { questionId: d.questionId } : {}),
      createdAt: d.createdAt ? d.createdAt.toDate() : null, favorite: d.favorite, archived: d.archived, read: !!d.readAt,
      ...(d.reply ? { reply: { text: d.reply.text, at: d.reply.at ? d.reply.at.toDate() : null } } : {}),
      modStatus: d.modStatus, senderBlocked: bl.has(d.senderSession),
    })));
  };
  const fail = (e: unknown) => onError(mapMessageError(e));
  const u1 = onSnapshot(query(collection(deps.db, "messages"), where("recipientUid", "==", uid), orderBy("createdAt", "desc"), limit(INBOX_LIMIT)),
    (s) => { raws = s.docs.map((x) => ({ id: x.id, d: x.data() as RawMessage })); emit(); }, fail);
  const u2 = onSnapshot(query(collection(deps.db, "blocked_users"), where("ownerUid", "==", uid)),
    (s) => { blocked = new Set(s.docs.map((x) => (x.data() as { blockedSession: string }).blockedSession)); emit(); }, fail);
  return () => { u1(); u2(); };
}

const msgRef = (deps: Deps, id: string) => doc(deps.db, "messages", id);

/** Okundu işareti yalnızca bir kez yazılabilir (kural: readAt yoksa ve == request.time). */
export async function markRead(deps: Deps, id: string): Promise<void> {
  try { await updateDoc(msgRef(deps, id), { readAt: serverTimestamp() }); } catch (e) { throw mapMessageError(e); }
}
export async function setFavorite(deps: Deps, id: string, value: boolean): Promise<void> {
  try { await updateDoc(msgRef(deps, id), { favorite: value }); } catch (e) { throw mapMessageError(e); }
}
export async function setArchived(deps: Deps, id: string, value: boolean): Promise<void> {
  try { await updateDoc(msgRef(deps, id), { archived: value }); } catch (e) { throw mapMessageError(e); }
}
export async function replyToMessage(deps: Deps, id: string, text: string): Promise<void> {
  if (text.trim().length === 0 || text.length > MESSAGE_MAX || [...text].length > MESSAGE_MAX) throw new MessageError("invalid-reply");
  try { await updateDoc(msgRef(deps, id), { reply: { text, at: serverTimestamp() } }); } catch (e) { throw mapMessageError(e); }
}

/** Mesajı siler (önce ipucu belgesi; Premium değilse okunamaz ama silinebilir, hata yutulur). Gönderen silemez. */
export async function deleteMessage(deps: Deps, id: string): Promise<void> {
  try { await deleteDoc(doc(deps.db, "message_hints", id)); } catch { /* ipucu yok/silinemedi: mesaj silmeyi engellemez */ }
  try { await deleteDoc(msgRef(deps, id)); } catch (e) { throw mapMessageError(e); }
}

async function readOwn(deps: Deps, id: string): Promise<RawMessage> {
  let snap;
  try { snap = await getDoc(msgRef(deps, id)); } catch (e) { throw mapMessageError(e); }
  if (!snap.exists()) throw new MessageError("not-found");
  return snap.data() as RawMessage;
}

/** Gönderen oturumunu engeller. Oturum kimliği arayüze çıkmaz; yalnızca bu işlevde kullanılır. */
export async function blockSender(deps: Deps, ownerUid: string, messageId: string): Promise<void> {
  const m = await readOwn(deps, messageId);
  const b = writeBatch(deps.db);
  b.set(doc(deps.db, "blocked_users", `${ownerUid}_${m.senderSession}`), { ownerUid, blockedSession: m.senderSession, messageId, createdAt: serverTimestamp() });
  try { await b.commit(); } catch (e) { throw mapMessageError(e); }
}
export async function unblockSender(deps: Deps, ownerUid: string, messageId: string): Promise<void> {
  const m = await readOwn(deps, messageId);
  try { await deleteDoc(doc(deps.db, "blocked_users", `${ownerUid}_${m.senderSession}`)); } catch (e) { throw mapMessageError(e); }
}

/** Engellenen oturumlar (kimlik YOK; yalnızca kimlik/zaman). Ayarlar'daki "Engellenmiş kullanıcılar" listesi için. */
export interface BlockedView { id: string; at: Date | null }
export async function listBlocked(deps: Deps, ownerUid: string): Promise<BlockedView[]> {
  try {
    const s = await getDocs(query(collection(deps.db, "blocked_users"), where("ownerUid", "==", ownerUid)));
    return s.docs.map((x) => ({ id: x.id, at: (x.data() as { createdAt?: Timestamp | null }).createdAt?.toDate() ?? null })).sort((a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0));
  } catch (e) { throw mapMessageError(e); }
}
export async function unblockById(deps: Deps, blockId: string): Promise<void> {
  try { await deleteDoc(doc(deps.db, "blocked_users", blockId)); } catch (e) { throw mapMessageError(e); }
}

/** Şikâyet: gövde ve gönderen oturumu delil olarak kopyalanır (yalnızca yönetici okur). Mesaj başına tek rapor. */
export async function reportMessage(deps: Deps, reporterUid: string, messageId: string, reason: ReportReason, note: string): Promise<void> {
  if (!REPORT_REASONS.includes(reason) || note.length > 300) throw new MessageError("invalid-report");
  const m = await readOwn(deps, messageId);
  try {
    await writeBatch(deps.db)
      .set(doc(deps.db, "message_reports", `${reporterUid}_${messageId}`), {
        reporterUid, messageId, reason, note, bodySnapshot: m.body, senderSession: m.senderSession, status: "open", createdAt: serverTimestamp(),
      }).commit();
  } catch (e) {
    const err = mapMessageError(e);
    // Aynı mesaj ikinci kez raporlanırsa kural (güncelleme yalnızca admin) reddeder.
    throw err.code === "denied" ? new MessageError("already-reported", undefined, e) : err;
  }
}
