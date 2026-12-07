/**
 * İSTEMCİ TARAFI temel küfür/spam denetimi. GÜVENLİK SINIRI DEĞİLDİR: değiştirilmiş istemci atlatır (docs/SECURITY.md B-5).
 * Amaç, dürüst kullanıcıya erken geri bildirim vermek ve bariz kötüye kullanımı azaltmaktır. Kurallar yalnızca
 * uzunluk/biçim zorlar. Kelime listesi bilerek KISA tutulur: yanlış pozitifler (masum kelimeyi engelleme) yanlış negatiflerden
 * daha zararlı sayıldı; asıl koruma raporlama, engelleme ve yönetici moderasyonudur.
 */
export const MESSAGE_MAX = 500;

export type MessageProblem = "empty" | "too-long" | "profanity" | "link" | "contact" | "repeat";
export type MessageCheck = { ok: true } | { ok: false; reason: MessageProblem };

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "@": "a", $: "s", "!": "i" };

/** Küçük harf, aksan/Türkçe karakter sadeleştirme, leet çözme, tekrarlayan harfleri teke indirme. */
export function normalizeForFilter(s: string): string {
  const lower = s.replace(/İ/g, "i").replace(/I/g, "ı").toLowerCase().replace(/ı/g, "i");
  const stripped = lower.normalize("NFD").replace(/[̀-ͯ]/g, "");
  const unleet = stripped.replace(/[0134 57@$!]/g, (c) => (c === " " ? " " : LEET[c] ?? c));
  return unleet.replace(/(.)\1+/g, "$1");
}

// Tam eşleşen kısa kelimeler ve önek (kök) eşleşen uzun kökler. Liste de aynı sadeleştirmeden geçirilir.
const EXACT = ["amk", "aq", "amq", "ibne", "gavat", "kahpe", "pezevenk", "geber", "kys", "slut", "whore", "bitch", "cunt", "dick", "pussy"];
const STEMS = ["siktir", "sikeyim", "sikerim", "orospu", "oruspu", "yarrak", "amcik", "aminakoy", "aminakod", "serefsiz", "fuck", "shit", "asshole", "nigg", "fagg", "retard", "motherfuck"];
const PHRASES = ["kill yourself", "kill your self", "intihar et", "olup git"];

const prep = (w: string) => normalizeForFilter(w).replace(/ /g, "");
const EXACT_N = new Set(EXACT.map(prep));
const STEMS_N = STEMS.map(prep);
const PHRASES_N = PHRASES.map(normalizeForFilter);

function hasProfanity(body: string): boolean {
  const n = normalizeForFilter(body);
  if (PHRASES_N.some((p) => n.includes(p))) return true;
  const tokens = n.split(/[^a-z0-9]+/).filter(Boolean);
  return tokens.some((tok) => EXACT_N.has(tok) || STEMS_N.some((s) => tok.startsWith(s)));
}

const URL_RE = /(https?:\/\/|www\.)\S+/i;
const DOMAIN_RE = /\b[a-z0-9-]{2,}\.(com|net|org|io|me|co|ly|xyz|tr|ru|info|biz|gl|link|app|gg|tv)\b/i;
const EMAIL_RE = /[^\s@]+@[^\s@]+\.[^\s@]{2,}/;
const PHONE_RE = /(\+?\d[\d\s().-]{8,}\d)/;

function isRepetitive(body: string): boolean {
  const compact = body.trim();
  if (/(.)\1{11,}/u.test(compact)) return true;                                   // aynı karakter 12+ kez
  const words = compact.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length >= 5 && new Set(words).size === 1) return true;                 // aynı kelime tekrarı
  const letters = [...compact.replace(/\s/g, "")];
  return letters.length >= 10 && new Set(letters).size <= 2;                       // 10+ karakter, en çok 2 farklı karakter
}

export function checkMessage(body: string): MessageCheck {
  const trimmed = body.trim();
  if (trimmed.length === 0) return { ok: false, reason: "empty" };
  // UTF-16 uzunluğu ve kod noktası sayısı birlikte sınırlanır: kuralların `size()` ölçüsü hangisi olursa olsun güvenli kalır.
  if (body.length > MESSAGE_MAX || [...body].length > MESSAGE_MAX) return { ok: false, reason: "too-long" };
  if (URL_RE.test(body) || DOMAIN_RE.test(body)) return { ok: false, reason: "link" };
  if (EMAIL_RE.test(body) || PHONE_RE.test(body)) return { ok: false, reason: "contact" };
  if (hasProfanity(body)) return { ok: false, reason: "profanity" };
  if (isRepetitive(body)) return { ok: false, reason: "repeat" };
  return { ok: true };
}
