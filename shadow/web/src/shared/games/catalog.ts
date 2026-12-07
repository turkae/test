/**
 * Oyun kataloğu (Aşama 7). Ücretsiz modların içeriği yerleşiktir (herkese açık metinler; Android ile `catalog.data.json`'dan üretilir).
 * Premium soru paketlerinin İÇERİĞİ istemcide YOKTUR: yalnızca Firestore `games/{slug}` içinde, kurallarla Premium'a bağlı.
 * Vitrin (başlık/açıklama/kilit) herkese görünür: yerleşik ipuçları + `game_catalog` belgeleri.
 */
import data from "./catalog.data.json";

export type AnswerKind = "text" | "truthDare" | "flag" | "threeWords";
export type Choice = "truth" | "dare" | "red" | "green";
export interface Bilingual { tr: string; en: string }
export interface PromptDef { id: string; tr: string; en: string }
export interface GameDef { id: string; answerKind: AnswerKind; order: number; title: Bilingual; desc: Bilingual; prompts: PromptDef[] }
export interface PackTeaser { id: string; order: number; title: Bilingual; desc: Bilingual }

export const BUILTIN_GAMES = data.games as GameDef[];
export const PACK_TEASERS = data.packTeasers as PackTeaser[];
export const BUILTIN_GAME_IDS = BUILTIN_GAMES.map((g) => g.id);

export const gameById = (id: string): GameDef | undefined => BUILTIN_GAMES.find((g) => g.id === id);
/** Paket oturumları düz metin yanıt alır. */
export const answerKindOf = (gameId: string): AnswerKind => gameById(gameId)?.answerKind ?? "text";

export interface ShowcaseItem {
  id: string; kind: "game" | "pack"; tier: "free" | "premium"; order: number; title: Bilingual; desc: Bilingual;
  /** Premium kademe ve kullanıcı Premium değil → kilit rozeti; içeriğe erişim kurallarla da kapalıdır. */
  locked: boolean;
}

export interface CatalogDoc { slug: string; kind: "game" | "pack"; titleTr: string; titleEn: string; descTr: string; descEn: string; tier: "free" | "premium"; enabled: boolean; order: number }

/**
 * Saf: yerleşik oyunlar + yerleşik paket ipuçları + Firestore vitrin belgeleri (aynı kimlik → Firestore kaydı geçerlidir).
 * Not: sorgu yalnızca ETKİN belgeleri döndürür; bu yüzden Firestore, yerleşik paket ipucunu GİZLEYEMEZ (yalnızca geçersiz kılar / yeni paket ekler).
 */
export function mergeShowcase(docs: CatalogDoc[], premium: boolean): ShowcaseItem[] {
  const map = new Map<string, ShowcaseItem>();
  for (const g of BUILTIN_GAMES) map.set(g.id, { id: g.id, kind: "game", tier: "free", order: g.order, title: g.title, desc: g.desc, locked: false });
  for (const p of PACK_TEASERS) map.set(p.id, { id: p.id, kind: "pack", tier: "premium", order: p.order, title: p.title, desc: p.desc, locked: !premium });
  for (const d of docs) {
    if (!d.enabled) { if (!BUILTIN_GAME_IDS.includes(d.slug)) map.delete(d.slug); continue; }   // yerleşik ücretsiz modlar kapatılamaz
    if (BUILTIN_GAME_IDS.includes(d.slug)) continue;
    map.set(d.slug, {
      id: d.slug, kind: d.kind, tier: d.tier, order: d.order, title: { tr: d.titleTr, en: d.titleEn }, desc: { tr: d.descTr, en: d.descEn },
      locked: d.tier === "premium" && !premium,
    });
  }
  return [...map.values()].sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

/** Paket sorusu biçimi: "TR ‖ EN". Ayraç yoksa her iki dil için aynı metin. */
export function splitQuestion(q: string, locale: "tr" | "en"): string {
  const [tr, en] = q.split("‖").map((s) => s.trim());
  return (locale === "en" ? en ?? tr : tr) ?? q;
}
