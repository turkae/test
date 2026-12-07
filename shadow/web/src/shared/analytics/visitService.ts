/**
 * Ziyaretçi analitiği (Aşama 5). Tüm veriler İSTEMCİ BEYANIDIR (trust = client_reported) ve sunucu tarafından doğrulanmaz.
 * Toplanmayanlar: IP, konum, parmak izi, tam user-agent, kimlik. Yalnızca kaba kategori + gün.
 * "Kim baktı?" gerçek kimlik göstermez: web'de ziyaretçi anonim oturumdur, `visitorUid` hiç yazılmaz.
 */
import {
  collection, doc, getDocs, increment, limit, query, serverTimestamp, setDoc, Timestamp, updateDoc, where, writeBatch,
} from "firebase/firestore";
import { ensureAnonymousSession, type Deps } from "../auth/accountService";
import type { Hints } from "../domain/hints";
import type { ProfileDoc } from "../domain/types";
import { utcDayKey } from "../messages/messageService";

export const VISIT_TTL_DAYS = 180;
const DAY_MS = 86_400_000;

export type RecordOutcome =
  | { status: "recorded" | "counted" }
  | { status: "skipped"; reason: "tracking_off" | "own_profile" | "already_recorded" | "not_allowed" }
  | { status: "failed" };

const codeOf = (e: unknown) => (typeof e === "object" && e && "code" in e ? String((e as { code: unknown }).code) : "");

/** Aynı sekmede/oturumda aynı profil için tekrar yazmayı önler (kurallar ayrıca ≥30 sn ve ≤50 sayaç uygular). */
const seen = new Set<string>();
export const _resetSeenForTests = () => seen.clear();

/**
 * Ziyaret kaydı yazar. Asla fırlatmaz: analitik başarısızlığı genel profil/mesaj deneyimini bozmamalıdır.
 * `ownUid`: bu tarayıcıda kayıtlı oturum açıksa UID'si; profil sahibinin kendi ziyareti sayılmaz.
 */
export async function recordVisit(
  senderDeps: Deps,
  input: { profileUid: string; profile: ProfileDoc; hints: Hints; ownUid?: string | null; now?: () => Date },
): Promise<RecordOutcome> {
  const { profileUid, profile, hints } = input;
  const now = input.now ?? (() => new Date());
  if (!profile.privacy.trackVisits) return { status: "skipped", reason: "tracking_off" };
  if (input.ownUid && input.ownUid === profileUid) return { status: "skipped", reason: "own_profile" };
  try {
    const user = await ensureAnonymousSession(senderDeps.auth);
    const dayKey = Number(utcDayKey(now()));
    const id = `${user.uid}_${profileUid}_${dayKey}`;
    if (seen.has(id)) return { status: "skipped", reason: "already_recorded" };
    seen.add(id);
    const ref = doc(senderDeps.db, "visits", id);
    try {
      await setDoc(ref, {
        profileUid, visitorSession: user.uid, dayKey,
        firstAt: serverTimestamp(), lastAt: serverTimestamp(), count: 1,
        deviceCat: hints.deviceCat, osCat: hints.osCat, browserCat: hints.browserCat, screenCat: hints.screenCat, source: hints.source,
        trust: "client_reported", expireAt: Timestamp.fromMillis(now().getTime() + VISIT_TTL_DAYS * DAY_MS),
      });
      return { status: "recorded" };
    } catch (e) {
      if (codeOf(e) !== "permission-denied") return { status: "failed" };
    }
    // Bugün zaten kayıt var (create reddedilir) ya da profil kapalı/aktif değil: sayaç artırmayı dene.
    try { await updateDoc(ref, { count: increment(1), lastAt: serverTimestamp() }); return { status: "counted" }; }
    catch { return { status: "skipped", reason: "not_allowed" }; }
  } catch { return { status: "failed" }; }
}

// ---------------------------------------------------------------------------------------------
// İstatistik (profil sahibi, Premium kapısı kurallarda)
// ---------------------------------------------------------------------------------------------
export interface VisitDoc {
  profileUid: string; visitorSession: string; dayKey: number; count: number;
  deviceCat: string; osCat: string; browserCat: string; screenCat: string; source: string; trust: string;
}
export type Distribution = Array<{ key: string; n: number }>;
export interface VisitStats {
  total: number; today: number; last7: number; last30: number;
  /** Farklı ziyaretçi oturumu sayısı (kimlik DEĞİL; yeni anonim oturumla şişirilebilir). */
  uniqueSessions: number;
  daily: Array<{ dayKey: number; n: number }>;      // son 14 gün, eskiden yeniye
  device: Distribution; os: Distribution; browser: Distribution; source: Distribution;
  trust: "client_reported";
}
export type StatsResult =
  | { status: "ok"; stats: VisitStats; truncated: boolean }
  | { status: "locked" }                  // Premium değil (kurallar reddetti)
  | { status: "error" };

const dist = (rows: VisitDoc[], pick: (v: VisitDoc) => string): Distribution => {
  const m = new Map<string, number>();
  for (const v of rows) m.set(pick(v), (m.get(pick(v)) ?? 0) + v.count);
  return [...m].map(([key, n]) => ({ key, n })).sort((a, b) => b.n - a.n || a.key.localeCompare(b.key));
};
const keyOf = (d: Date) => Number(utcDayKey(d));

/** Saf toplulaştırma (test edilebilir). Gün anahtarları UTC'dir. */
export function aggregateVisits(rows: VisitDoc[], now: Date): VisitStats {
  const dayKeyBack = (n: number) => keyOf(new Date(now.getTime() - n * DAY_MS));
  const today = keyOf(now), k7 = dayKeyBack(6), k30 = dayKeyBack(29);
  const sum = (f: (v: VisitDoc) => boolean) => rows.filter(f).reduce((a, v) => a + v.count, 0);
  const daily = Array.from({ length: 14 }, (_, i) => { const dk = dayKeyBack(13 - i); return { dayKey: dk, n: sum((v) => v.dayKey === dk) }; });
  return {
    total: sum(() => true), today: sum((v) => v.dayKey === today), last7: sum((v) => v.dayKey >= k7 && v.dayKey <= today),
    last30: sum((v) => v.dayKey >= k30 && v.dayKey <= today), uniqueSessions: new Set(rows.map((v) => v.visitorSession)).size,
    daily, device: dist(rows, (v) => v.deviceCat), os: dist(rows, (v) => v.osCat), browser: dist(rows, (v) => v.browserCat),
    source: dist(rows, (v) => v.source), trust: "client_reported",
  };
}

const MAX_DOCS = 2000;
/** Kendi profilinin ziyaret kayıtlarını okur. Premium değilse kurallar sorguyu reddeder → "locked". */
export async function loadVisitStats(deps: Deps, uid: string, now: Date = new Date()): Promise<StatsResult> {
  try {
    const snap = await getDocs(query(collection(deps.db, "visits"), where("profileUid", "==", uid), limit(MAX_DOCS)));
    const rows = snap.docs.map((d) => d.data() as VisitDoc);
    return { status: "ok", stats: aggregateVisits(rows, now), truncated: snap.size >= MAX_DOCS };
  } catch (e) { return codeOf(e) === "permission-denied" ? { status: "locked" } : { status: "error" }; }
}

/** Veri minimizasyonu: sahibi kendi profiline ait tüm ziyaret kayıtlarını siler. Silinen kayıt sayısını döndürür. */
export async function clearVisits(deps: Deps, uid: string): Promise<number> {
  const snap = await getDocs(query(collection(deps.db, "visits"), where("profileUid", "==", uid), limit(MAX_DOCS)));
  let n = 0;
  for (let i = 0; i < snap.docs.length; i += 400) {
    const b = writeBatch(deps.db);
    snap.docs.slice(i, i + 400).forEach((d) => b.delete(d.ref));
    await b.commit(); n += Math.min(400, snap.docs.length - i);
  }
  return n;
}
