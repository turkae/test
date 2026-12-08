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

export interface ThemeDef {
  id: string; label: { tr: string; en: string }; premium: boolean;
  /** Vurgu rengi (düğmeler, rozetler). */
  accent: string;
  /** Kart ve tüm arayüz tonu: üst/alt renk. */
  from: string; to: string;
  /** İsteğe bağlı orta renk (üçlü gradyan). */
  mid?: string;
  /** Kart üstünde büyük yazılan işaret (NGL'deki "PUB", "PIX" gibi); yoksa yalnızca avatar. */
  mark?: string;
}
/** `t_*` ücretsiz, `p_*` Premium (kurallar Premium olmayan kullanıcıya p_ temayı yazdırmaz). */
export const THEMES: readonly ThemeDef[] = [
  { id: "t_default", label: { tr: "Klasik", en: "Classic" }, premium: false, accent: "#ff1e56", from: "#FF1E56", mid: "#FF6B35", to: "#8A2BE2" },
  { id: "t_pub", label: { tr: "Holo", en: "Holo" }, premium: false, accent: "#38bdf8", from: "#67e8f9", to: "#e879f9", mark: "PUB" },
  { id: "t_pix", label: { tr: "Piksel", en: "Pixel" }, premium: false, accent: "#8b5cf6", from: "#a78bfa", to: "#312e81", mark: "PIX" },
  { id: "t_bit", label: { tr: "Bit", en: "Bit" }, premium: false, accent: "#2563eb", from: "#3b82f6", to: "#06b6d4", mark: "BIT" },
  { id: "t_gas", label: { tr: "Flamingo", en: "Flamingo" }, premium: false, accent: "#ec4899", from: "#ff8fb8", to: "#ffb199", mark: "GAS" },
  { id: "t_pop", label: { tr: "Pop", en: "Pop" }, premium: false, accent: "#f59e0b", from: "#ffd23f", to: "#ff5d8f", mark: "POP" },
  { id: "t_pt", label: { tr: "Film", en: "Film" }, premium: false, accent: "#a16207", from: "#78716c", to: "#292524", mark: "PT" },
  { id: "t_midnight", label: { tr: "Gece Yarısı", en: "Midnight" }, premium: false, accent: "#6d5cff", from: "#6366f1", to: "#1e1b4b" },
  { id: "t_rose", label: { tr: "Pembe Sis", en: "Rose Mist" }, premium: false, accent: "#ff7ac8", from: "#f9a8d4", to: "#be185d" },
  { id: "t_ngl", label: { tr: "Gün Batımı", en: "Sunset" }, premium: false, accent: "#ff4f8b", from: "#ee1d8f", to: "#ff8a1e" },
  { id: "t_neon", label: { tr: "Neon Siber", en: "Neon Cyber" }, premium: false, accent: "#22d3ee", from: "#22d3ee", to: "#2563eb" },
  { id: "p_zilla", label: { tr: "Dolap", en: "Lockers" }, premium: true, accent: "#7c3aed", from: "#8b5cf6", to: "#16a34a", mark: "ZILLA" },
  { id: "p_clo", label: { tr: "Orman", en: "Forest" }, premium: true, accent: "#16a34a", from: "#22c55e", to: "#14532d", mark: "CLO" },
  { id: "p_aurora", label: { tr: "Aurora", en: "Aurora" }, premium: true, accent: "#5cf2b0", from: "#5cf2b0", to: "#6366f1" },
  { id: "p_ember", label: { tr: "Kor", en: "Ember" }, premium: true, accent: "#ff8a4c", from: "#ff8a4c", to: "#b91c1c" },
  { id: "p_ice", label: { tr: "Buz", en: "Ice" }, premium: true, accent: "#6fd8ff", from: "#bae6fd", to: "#0ea5e9" },
];
export const themeById = (id: string | null | undefined): ThemeDef => THEMES.find((x) => x.id === id) ?? THEMES[0]!;
/** Tema vurgu rengi; bilinmeyen kimlik varsayılana düşer. */
export const themeAccent = (id: string) => themeById(id).accent;
export const isPremiumTheme = (id: string) => id.startsWith("p_");

export function validateEmail(v: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v.trim());
}
export function validatePassword(v: string): boolean {
  return v.length >= 8 && v.length <= 128;
}
