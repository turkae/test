import { collection, doc, limit, onSnapshot, orderBy, query, updateDoc, where } from "firebase/firestore";
import type { Deps } from "../auth/accountService";

/** "SHADOW YÖNETİM" mesajı: yöneticinin tek kullanıcıya (notifications) veya herkese (broadcasts) gönderdiği resmi duyuru. */
export interface AdminNote { id: string; kind: "direct" | "broadcast"; title: string; body: string; at: Date | null; read: boolean }

const SEEN_KEY = "shadow.bc.seen";
const seenSet = (): Set<string> => { try { return new Set(JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]") as string[]); } catch { return new Set(); } };
export function markBroadcastsSeen(ids: string[]): void {
  try { const s = seenSet(); ids.forEach((i) => s.add(i)); localStorage.setItem(SEEN_KEY, JSON.stringify([...s].slice(-200))); } catch { /* depolama kapalı */ }
}
export async function markNoteRead(deps: Deps, n: AdminNote): Promise<void> {
  if (n.read) return;
  if (n.kind === "broadcast") { markBroadcastsSeen([n.id]); return; }
  try { await updateDoc(doc(deps.db, "notifications", n.id), { read: true }); } catch { /* en iyi çaba */ }
}

/** Bireysel bildirimler + toplu duyurular tek listede (yeni → eski). Hata sessizdir: gelen kutusu bu yüzden bozulmaz. */
export function subscribeAdminNotes(deps: Deps, uid: string, onData: (n: AdminNote[]) => void): () => void {
  let direct: AdminNote[] = []; let bc: AdminNote[] = []; let seenTick = 0;
  const emit = () => {
    const seen = seenSet(); void seenTick;
    onData([...direct, ...bc.map((b) => ({ ...b, read: seen.has(b.id) }))].sort((a, b) => (b.at?.getTime() ?? 0) - (a.at?.getTime() ?? 0)));
  };
  const toDate = (v: unknown) => (v as { toDate?: () => Date } | null | undefined)?.toDate?.() ?? null;
  const u1 = onSnapshot(query(collection(deps.db, "notifications"), where("uid", "==", uid), limit(30)), (s) => {
    direct = s.docs.map((d) => { const x = d.data(); return { id: d.id, kind: "direct" as const, title: String(x["title"] ?? ""), body: String(x["body"] ?? ""), at: toDate(x["createdAt"]), read: x["read"] === true }; });
    emit();
  }, () => { direct = []; emit(); });
  const u2 = onSnapshot(query(collection(deps.db, "broadcasts"), orderBy("createdAt", "desc"), limit(20)), (s) => {
    bc = s.docs.map((d) => { const x = d.data(); return { id: d.id, kind: "broadcast" as const, title: String(x["title"] ?? ""), body: String(x["body"] ?? ""), at: toDate(x["createdAt"]), read: false }; });
    seenTick++; emit();
  }, () => { bc = []; emit(); });
  return () => { u1(); u2(); };
}
