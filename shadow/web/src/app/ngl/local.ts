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
export const setNotify = (on: boolean) => set("notify", on ? "1" : "0");

/** Şifre yerine cihazda üretilen KURTARMA KODU (başka cihazdan giriş için). Yalnızca bu tarayıcıda saklanır. */
export const getRecovery = () => get("recovery") ?? "";
export const setRecovery = (c: string) => set("recovery", c);
export function newRecoveryCode(): string {
  const abc = "abcdefghjkmnpqrstuvwxyz23456789"; const b = new Uint8Array(20); crypto.getRandomValues(b);
  return Array.from(b, (x) => abc[x % abc.length]).join("").replace(/(.{5})(?!$)/g, "$1-");
}
