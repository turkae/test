/**
 * Paylaşım kartları (NGL tarzı oyun kartları). Her kartın kendi bağlantısı vardır: `/u/<kullanici>?c=<kart>`.
 * Mesajla birlikte `questionId = "c:<kart>"` saklanır; gelen kutusu hangi karttan geldiğini bu kimlikle çözer.
 * `premium: true` kartlar yalnızca Premium (ya da Super Admin) hesabın paylaşabileceği kartlardır.
 */
export interface ShareCard {
  id: string;
  premium: boolean;
  /** Başlık yazısı (görsel logo yerine tipografik işaret). */
  mark: { tr: string; en: string };
  markClass: string;
  prompt: { tr: string; en: string };
  /** Kart üst bandı ve paylaş düğmesi gradyanı. */
  from: string; to: string;
}

export const CARDS: readonly ShareCard[] = [
  { id: "ngl", premium: false, mark: { tr: "SHADOW", en: "SHADOW" }, markClass: "mk-plain", prompt: { tr: "bana anonim olarak mesajlar gönder!", en: "send me anonymous messages!" }, from: "#7a5d55", to: "#2b201d" },
  { id: "confess", premium: false, mark: { tr: "Confessions", en: "Confessions" }, markClass: "mk-confess", prompt: { tr: "bana isimsiz itiraflar gönder", en: "send me anonymous confessions" }, from: "#2fb0f5", to: "#5a45ff" },
  { id: "3words", premium: false, mark: { tr: "3 WORDS", en: "3 WORDS" }, markClass: "mk-3words", prompt: { tr: "beni anonim olarak 3 kelimeyle anlat", en: "describe me in 3 words, anonymously" }, from: "#ff0a8a", to: "#d40000" },
  { id: "neverhave", premium: false, mark: { tr: "NEVER HAVE I EVER", en: "NEVER HAVE I EVER" }, markClass: "mk-never", prompt: { tr: "bana anonim olarak asla sahip olmadığım bir şey gönder", en: "send me something I have never done, anonymously" }, from: "#3a0a5c", to: "#8a00e6" },
  { id: "tbh", premium: false, mark: { tr: "tbh", en: "tbh" }, markClass: "mk-tbh", prompt: { tr: "Bende bir şeyi değiştirebilseydin, ne olurdu?", en: "If you could change one thing about me, what would it be?" }, from: "#ff3a3a", to: "#ff7bff" },
  { id: "shipme", premium: false, mark: { tr: "BENİ SHİP'LE", en: "SHIP ME" }, markClass: "mk-ship", prompt: { tr: "beni kiminle shiplerdin?", en: "who would you ship me with?" }, from: "#02030f", to: "#0036d6" },
  { id: "crush", premium: true, mark: { tr: "YOUR CRUSH", en: "YOUR CRUSH" }, markClass: "mk-crush", prompt: { tr: "bana anonim olarak aşkını söyle", en: "tell me your crush on me, anonymously" }, from: "#f060ff", to: "#00c8ff" },
  { id: "cancelled", premium: true, mark: { tr: "CANCELLED", en: "CANCELLED" }, markClass: "mk-cancelled", prompt: { tr: "cancel'lanma sebebi olacak bir görüş paylaş", en: "share an opinion that would get you cancelled" }, from: "#6a0050", to: "#007c78" },
  { id: "dealbreaker", premium: true, mark: { tr: "DEALBREAKER", en: "DEALBREAKER" }, markClass: "mk-deal", prompt: { tr: "onlar 10 ama...", en: "they're a 10 but..." }, from: "#ff3a7a", to: "#5200e0" },
];

export const cardById = (id: string | null | undefined): ShareCard | undefined => CARDS.find((c) => c.id === id);
export const cardQuestionId = (id: string): string => `c:${id}`;
export const cardFromQuestionId = (qid: string | undefined): ShareCard | undefined => (qid && qid.startsWith("c:") ? cardById(qid.slice(2)) : undefined);

/** Kart bağlantısı: ilk kart (genel) düz profil bağlantısıdır, diğerleri `?c=` taşır. */
export const cardUrl = (base: string, username: string, cardId: string): string => {
  const root = `${base.replace(/\/$/, "")}/u/${username}`;
  return cardId === "ngl" ? root : `${root}?c=${cardId}`;
};
/** Ekranda gösterilen kısa bağlantı (şema olmadan, büyük harf). */
export const shortLink = (url: string): string => url.replace(/^https?:\/\//, "").toUpperCase();
