/**
 * Gönderen ipuçları (message_hints): YALNIZCA kaba kategoriler ve İSTEMCİ BEYANI (trust = client_reported).
 * Bu "ipucu" belgesi yalnızca kaba kategoriler içerir (Premium alıcıya görünür). IP/konum/cihaz ayrıntısı ayrı `message_telemetry` belgesinde yalnızca yöneticiye görünür.
 */
export type DeviceCat = "mobile" | "desktop" | "tablet" | "other";
export type OsCat = "android" | "ios" | "windows" | "macos" | "linux" | "other";
export type BrowserCat = "chrome" | "safari" | "firefox" | "edge" | "other";
export type ScreenCat = "small" | "medium" | "large";
export type SourceCat = "direct" | "instagram" | "snapchat" | "whatsapp" | "twitter" | "tiktok" | "telegram" | "other";
export interface Hints { deviceCat: DeviceCat; osCat: OsCat; browserCat: BrowserCat; screenCat: ScreenCat; source: SourceCat }

export function detectHints(i: { userAgent: string; screenWidth: number; referrer: string; utmSource?: string | null }): Hints {
  const ua = i.userAgent.toLowerCase();
  const osCat: OsCat = /android/.test(ua) ? "android" : /iphone|ipad|ipod/.test(ua) ? "ios" : /windows/.test(ua) ? "windows"
    : /mac os|macintosh/.test(ua) ? "macos" : /linux|x11/.test(ua) ? "linux" : "other";
  const deviceCat: DeviceCat = /ipad|tablet/.test(ua) || (/android/.test(ua) && !/mobile/.test(ua)) ? "tablet"
    : /mobile|iphone|ipod|android/.test(ua) ? "mobile" : osCat === "other" ? "other" : "desktop";
  // Sıra önemli: Edge ve Chrome UA'ları birbirini içerir; Safari "chrome" içermez.
  const browserCat: BrowserCat = /edg\//.test(ua) ? "edge" : /firefox|fxios/.test(ua) ? "firefox"
    : /chrome|crios/.test(ua) ? "chrome" : /safari/.test(ua) ? "safari" : "other";
  const screenCat: ScreenCat = i.screenWidth < 600 ? "small" : i.screenWidth < 1024 ? "medium" : "large";
  const hay = `${(i.utmSource ?? "").toLowerCase()} ${i.referrer.toLowerCase()}`.trim();
  const source: SourceCat = hay === "" ? "direct" : /instagram/.test(hay) ? "instagram" : /snapchat/.test(hay) ? "snapchat"
    : /whatsapp|wa\.me/.test(hay) ? "whatsapp" : /twitter|t\.co|x\.com/.test(hay) ? "twitter" : /tiktok/.test(hay) ? "tiktok"
    : /telegram|t\.me/.test(hay) ? "telegram" : "other";
  return { deviceCat, osCat, browserCat, screenCat, source };
}
