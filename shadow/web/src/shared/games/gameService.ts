/**
 * Oyun Merkezi servisi (Aşama 7). Oturum sahibi KAYITLI hesaptır; konuklar web bağlantısından anonim yanıtlar.
 * Güvenlik sınırı firestore.rules'tır: Premium paket içeriği (`games`) yalnızca Premium'a açıktır; vitrin (`game_catalog`) herkese.
 * İstemci içerik denetimi atlanabilir (SECURITY F2/I). Konuğun ham anonim oturum UID'si yanıt belge kimliğidir ve ARAYÜZDE gösterilmez.
 */
import {
  collection, deleteDoc, doc, getDoc, getDocs, onSnapshot, query, serverTimestamp, setDoc, updateDoc, where, type Timestamp,
} from "firebase/firestore";
import { ensureAnonymousSession, type Deps } from "../auth/accountService";
import { checkMessage } from "../domain/contentFilter";
import { answerKindOf, mergeShowcase, splitQuestion, type CatalogDoc, type Choice, type ShowcaseItem } from "./catalog";
import { GameError, mapGameError } from "./errors";

export const ANSWER_MAX = 300;
export const PROMPT_MAX = 200;

// ---------------------------------------------------------------------------------------------
// Vitrin ve paket içeriği
// ---------------------------------------------------------------------------------------------

/** Vitrin: yerleşik + `game_catalog`. Ücretsiz kullanıcı kilitli oyunların adını/açıklamasını görür; içeriği göremez. */
export async function loadShowcase(deps: Deps, premium: boolean): Promise<ShowcaseItem[]> {
  let docs: CatalogDoc[] = [];
  try {
    const s = await getDocs(query(collection(deps.db, "game_catalog"), where("enabled", "==", true)));
    docs = s.docs.map((d) => ({ ...(d.data() as CatalogDoc), slug: d.id }));
  } catch { /* vitrin okunamazsa yerleşik liste yine gösterilir (güvenli geri dönüş) */ }
  return mergeShowcase(docs, premium);
}

/** Paket soruları. Premium değilse kurallar reddeder → GameError("locked"). */
export async function loadPackQuestions(deps: Deps, slug: string, locale: "tr" | "en"): Promise<string[]> {
  try {
    const d = await getDoc(doc(deps.db, "games", slug));
    if (!d.exists()) throw new GameError("not-found");
    const q = (d.data() as { questions?: unknown }).questions;
    return Array.isArray(q) ? q.filter((x): x is string => typeof x === "string").map((x) => splitQuestion(x, locale)) : [];
  } catch (e) {
    const m = mapGameError(e);
    throw m.code === "denied" ? new GameError("locked", e) : m;      // yok olan belge de kurallarca "reddedilir"
  }
}

// ---------------------------------------------------------------------------------------------
// Oturum sahibi
// ---------------------------------------------------------------------------------------------
export interface GameSession { id: string; gameId: string; prompt: string | null; status: "open" | "closed"; createdAt: Date | null }
export interface GameAnswer { id: string; text: string; choice: Choice | null; createdAt: Date | null }

const sessionOf = (id: string, d: { gameId: string; prompt?: string; status: "open" | "closed"; createdAt?: Timestamp | null }): GameSession =>
  ({ id, gameId: d.gameId, prompt: d.prompt ?? null, status: d.status, createdAt: d.createdAt ? d.createdAt.toDate() : null });

const newId = () => {
  const a = new Uint8Array(12); crypto.getRandomValues(a);
  return [...a].map((b) => b.toString(36).padStart(2, "0")).join("").slice(0, 20);
};

export async function createSession(deps: Deps, uid: string, input: { gameId: string; prompt?: string }): Promise<GameSession> {
  const prompt = input.prompt?.trim();
  if (prompt !== undefined && prompt !== "" && [...prompt].length > PROMPT_MAX) throw new GameError("too-long");
  if (prompt) { const c = checkMessage(prompt); if (!c.ok) throw new GameError(c.reason === "too-long" ? "too-long" : c.reason); }
  const id = newId();   // tahmin edilemez bağlantı kimliği
  try {
    await setDoc(doc(deps.db, "game_sessions", id), {
      ownerUid: uid, gameId: input.gameId, status: "open", createdAt: serverTimestamp(), ...(prompt ? { prompt } : {}),
    });
  } catch (e) { const m = mapGameError(e); throw m.code === "denied" ? new GameError("locked", e) : m; }
  return { id, gameId: input.gameId, prompt: prompt || null, status: "open", createdAt: new Date() };
}

/** Sahibin oturumları (sorguda ownerUid zorunlu; sıralama istemcide, indeks gerekmez). */
export function subscribeMySessions(deps: Deps, uid: string, onData: (s: GameSession[]) => void, onError: (e: GameError) => void): () => void {
  return onSnapshot(query(collection(deps.db, "game_sessions"), where("ownerUid", "==", uid)), (s) => {
    onData(s.docs.map((d) => sessionOf(d.id, d.data({ serverTimestamps: "estimate" }) as never)).sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)));
  }, (e) => onError(mapGameError(e)));
}

export function subscribeAnswers(deps: Deps, sessionId: string, onData: (a: GameAnswer[]) => void, onError: (e: GameError) => void): () => void {
  return onSnapshot(collection(deps.db, "game_sessions", sessionId, "answers"), (s) => {
    onData(s.docs.map((d) => {
      const x = d.data({ serverTimestamps: "estimate" }) as { text: string; choice?: Choice; createdAt?: Timestamp | null };
      return { id: d.id, text: x.text, choice: x.choice ?? null, createdAt: x.createdAt ? x.createdAt.toDate() : null };
    }).sort((a, b) => (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0)));
  }, (e) => onError(mapGameError(e)));
}

export async function closeSession(deps: Deps, id: string): Promise<void> {
  try { await updateDoc(doc(deps.db, "game_sessions", id), { status: "closed" }); } catch (e) { throw mapGameError(e); }
}
/** Oturumu siler: önce yanıtlar (sahip silebilir), sonra oturum. */
export async function deleteSession(deps: Deps, id: string): Promise<void> {
  try {
    const a = await getDocs(collection(deps.db, "game_sessions", id, "answers"));
    await Promise.all(a.docs.map((d) => deleteDoc(d.ref)));
    await deleteDoc(doc(deps.db, "game_sessions", id));
  } catch (e) { throw mapGameError(e); }
}
export async function deleteAnswer(deps: Deps, sessionId: string, answerId: string): Promise<void> {
  try { await deleteDoc(doc(deps.db, "game_sessions", sessionId, "answers", answerId)); } catch (e) { throw mapGameError(e); }
}

// ---------------------------------------------------------------------------------------------
// Konuk (anonim) akışı
// ---------------------------------------------------------------------------------------------
export interface GuestView {
  session: GameSession;
  /** Sahibin herkese açık görünen adı; profil görünür değilse (donmuş vb.) null. */
  ownerName: string | null;
}
/** "unavailable": oturum yok, kapatılmış ya da sahibinin profili görünmüyor. Kurallar bunları ayırt ettirmez (varlık bilgisi sızmaz). */
export type GuestLookup = { status: "ok"; view: GuestView } | { status: "unavailable" };

export async function lookupSession(senderDeps: Deps, sessionId: string): Promise<GuestLookup> {
  await ensureAnonymousSession(senderDeps.auth);
  let s;
  try { s = await getDoc(doc(senderDeps.db, "game_sessions", sessionId)); }
  catch (e) { const m = mapGameError(e); if (m.code === "denied") return { status: "unavailable" }; throw m; }   // kapalı/olmayan oturum: kural reddeder
  if (!s.exists()) return { status: "unavailable" };
  const d = s.data() as { ownerUid: string; gameId: string; prompt?: string; status: "open" | "closed"; createdAt?: Timestamp | null };
  let ownerName: string | null = null;
  try { const p = await getDoc(doc(senderDeps.db, "profiles", d.ownerUid)); ownerName = p.exists() ? (p.data() as { displayName: string }).displayName : null; } catch { /* profil görünmez */ }
  // Donmuş/askıdaki sahip: profil okunamaz → oyun da "kapalı" sayılır (yanıt toplanmaz).
  if (ownerName === null) return { status: "unavailable" };
  return { status: "ok", view: { session: sessionOf(s.id, d), ownerName } };
}

export interface AnswerInput { text: string; choice?: Choice }

/** Biçim + içerik denetimi (atlanabilir; kurallar yalnızca uzunluk/alan/choice uygular). */
export function validateAnswer(gameId: string, i: AnswerInput): GameError | null {
  const kind = answerKindOf(gameId);
  const text = i.text.trim();
  if (kind === "truthDare" && i.choice !== "truth" && i.choice !== "dare") return new GameError("need-choice");
  if (kind === "flag" && i.choice !== "red" && i.choice !== "green") return new GameError("need-choice");
  if (kind !== "truthDare" && kind !== "flag" && i.choice) return new GameError("need-choice");
  if (kind === "threeWords" && text.split(/\s+/).filter(Boolean).length !== 3) return new GameError(text ? "need-three-words" : "empty");
  if (text.length === 0) return new GameError("empty");
  if ([...text].length > ANSWER_MAX) return new GameError("too-long");
  const c = checkMessage(text);
  if (!c.ok) return new GameError(c.reason === "too-long" ? "too-long" : c.reason);
  return null;
}

export async function submitAnswer(senderDeps: Deps, sessionId: string, gameId: string, i: AnswerInput): Promise<void> {
  const bad = validateAnswer(gameId, i); if (bad) throw bad;
  const user = await ensureAnonymousSession(senderDeps.auth);
  const ref = doc(senderDeps.db, "game_sessions", sessionId, "answers", user.uid);
  try {
    if ((await getDoc(ref)).exists()) throw new GameError("already-answered");        // konuk kendi yanıtını okuyabilir
    await setDoc(ref, { guestUid: user.uid, text: i.text.trim(), createdAt: serverTimestamp(), ...(i.choice ? { choice: i.choice } : {}) });
  } catch (e) {
    const m = mapGameError(e);
    throw m.code === "denied" ? new GameError("closed", e) : m;                        // kapalı oturum/sahip yanıtı → kural reddi
  }
}
