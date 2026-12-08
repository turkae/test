/**
 * İstemci tarafı doğrulama. Kurallar (firestore.rules) AYNI kısıtları sunucuda zorlar;
 * buradaki kontroller yalnızca kullanıcıya erken ve anlaşılır geri bildirim içindir, güvenlik sınırı DEĞİLDİR.
 * Kaynak: firebase/firestore.rules → validUsername, validProfile.
 */
export const RESERVED_USERNAMES: readonly string[] = [
  "admin", "administrator", "root", "shadow", "support", "help", "api", "app", "login", "signup", "register",
  "settings", "privacy", "terms", "about", "null", "undefined", "moderator", "system", "staff", "official",
];

export type UsernameError = "empty" | "format" | "reserved";

export function normalizeUsername(input: string): string {
  return input.trim().toLowerCase();
}

export function validateUsername(input: string): UsernameError | null {
  const n = normalizeUsername(input);
  if (n.length === 0) return "empty";
  if (!/^[a-z0-9_]{3,20}$/.test(n)) return "format";
  if (RESERVED_USERNAMES.includes(n)) return "reserved";
  return null;
}

export const DISPLAY_NAME_MAX = 40;
export const BIO_MAX = 160;

export function validateDisplayName(v: string): boolean {
  return v.trim().length >= 1 && v.length <= DISPLAY_NAME_MAX;
}
export function validateBio(v: string): boolean {
  return v.length <= BIO_MAX;
}

export const AVATAR_IDS: readonly string[] = Array.from({ length: 24 }, (_, i) => `a${String(i + 1).padStart(2, "0")}`);
export const isValidAvatar = (id: string) => /^a[0-9]{2}$/.test(id);

export interface ThemeDef { id: string; label: { tr: string; en: string }; premium: boolean; accent: string }
/** `t_*` ücretsiz, `p_*` Premium (kurallar Premium olmayan kullanıcıya p_ temayı yazdırmaz). */
export const THEMES: readonly ThemeDef[] = [
  { id: "t_default", label: { tr: "Gölge", en: "Shadow" }, premium: false, accent: "#b24bff" },
  { id: "t_midnight", label: { tr: "Gece Yarısı", en: "Midnight" }, premium: false, accent: "#6d5cff" },
  { id: "t_rose", label: { tr: "Pembe Sis", en: "Rose Mist" }, premium: false, accent: "#ff7ac8" },
  { id: "t_ngl", label: { tr: "Gün Batımı", en: "Sunset" }, premium: false, accent: "#ff4f8b" },
  { id: "t_neon", label: { tr: "Neon Siber", en: "Neon Cyber" }, premium: false, accent: "#22d3ee" },
  { id: "p_aurora", label: { tr: "Aurora", en: "Aurora" }, premium: true, accent: "#5cf2b0" },
  { id: "p_ember", label: { tr: "Kor", en: "Ember" }, premium: true, accent: "#ff8a4c" },
  { id: "p_ice", label: { tr: "Buz", en: "Ice" }, premium: true, accent: "#6fd8ff" },
];
/** Tema vurgu rengi; bilinmeyen kimlik varsayılana düşer. */
export const themeAccent = (id: string) => (THEMES.find((x) => x.id === id) ?? THEMES[0]!).accent;
export const isPremiumTheme = (id: string) => id.startsWith("p_");

export function validateEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
}
export function validatePassword(v: string): boolean {
  return v.length >= 8 && v.length <= 128;
}
