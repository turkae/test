import type { Platform } from "./strings";

/** Yalnızca cihaz tercihi/ilerleme bayrakları (kişisel veri değil). Depolama kapalıysa sessizce çalışır. */
const K = "shadow.";
const get = (k: string): string | null => { try { return localStorage.getItem(K + k); } catch { return null; } };
const set = (k: string, v: string) => { try { localStorage.setItem(K + k, v); } catch { /* özel mod */ } };

export const getPlatform = (): Platform => { const v = get("platform"); return v === "snapchat" || v === "whatsapp" || v === "x" ? v : "instagram"; };
export const setPlatform = (p: Platform) => set("platform", p);
export const getFlag = (k: string) => get(`flag.${k}`) === "1";
export const setFlag = (k: string) => set(`flag.${k}`, "1");
export const getNotify = () => get("notify") === "1";
/** Kullanıcı bildirim tercihini hiç seçmediyse false (Android uygulamasında varsayılan AÇIK sayılır). */
export const notifyChosen = () => get("notify") !== null;
export const setNotify = (on: boolean) => set("notify", on ? "1" : "0");

/** Şifre yerine cihazda üretilen KURTARMA KODU (başka cihazdan giriş için). Yalnızca bu tarayıcıda saklanır. */
export const getRecovery = () => get("recovery") ?? "";
export const setRecovery = (c: string) => set("recovery", c);
export function newRecoveryCode(): string {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789"; const b = new Uint8Array(20); crypto.getRandomValues(b);
  return Array.from(b, (x) => abc[x % abc.length]).join("").replace(/(.{5})(?!$)/g, "$1-");
}

/** Gizli kelimeler ve bağlantı filtresi: yalnızca bu cihazda saklanır; gelen kutusunda eşleşen mesajlar gizlenir. */
export const getHiddenWords = (): string[] => { try { const v = JSON.parse(get("hiddenWords") ?? "[]") as unknown; return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").slice(0, 50) : []; } catch { return []; } };
export const setHiddenWords = (w: string[]) => set("hiddenWords", JSON.stringify(w.slice(0, 50)));
export const getLinkFilter = () => get("filterLinks") === "1";
export const setLinkFilter = (on: boolean) => set("filterLinks", on ? "1" : "0");
const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i").toLowerCase();
/** Mesaj gizli kelime ya da (açıksa) bağlantı içeriyor mu? */
export function isFiltered(body: string, words: string[], links: boolean): boolean {
  const b = fold(body);
  if (links && /(https?:\/\/|www\.|\b[a-z0-9-]+\.(com|net|org|io|me|tr|co|ly)\b)/i.test(body)) return true;
  return words.some((w) => w.trim() !== "" && b.includes(fold(w.trim())));
}
