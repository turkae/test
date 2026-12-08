/**
 * Paylaşım yardımcıları (web + Android WebView köprüsü).
 * Android uygulaması (WebView) `window.ShadowAndroid` nesnesini enjekte eder; böylece "Paylaş!" düğmesi sistem paylaşım menüsünü,
 * Instagram Hikâye'yi ve WhatsApp'ı DOĞRUDAN açar. Köprü yoksa Web Share API, o da yoksa panoya kopyalama kullanılır.
 */
export interface ShadowAndroidBridge {
  /** Sistem paylaşım menüsü (ACTION_SEND, text/plain). */
  share(text: string, url: string): void;
  /** Instagram Hikâye (com.instagram.android.ADD_TO_STORY) — uygulama yoksa sistem menüsüne düşer. */
  shareToInstagram(text: string, url: string): void;
  /** WhatsApp (com.whatsapp) — uygulama yoksa sistem menüsüne düşer. */
  shareToWhatsApp(text: string, url: string): void;
  /** PNG (base64) paylaşımı: yanıt kartı. */
  shareImage(base64Png: string, text: string): void;
  copy(text: string): void;
  /** Instagram Hikâye düzenleyicisini DOĞRUDAN açar: 1080×1920 hikâye görseli (PNG base64) arka plan olarak eklenir; bağlantı panoya kopyalanır (kullanıcı bağlantı etiketine yapıştırır). */
  shareStoryToInstagram?(base64Png: string, url: string, topColor: string, bottomColor: string): void;
  /** Yerel bildirim (sesli). Yalnızca uygulama arka plandayken kullanılır. */
  notify?(title: string, body: string): void;
  /** Arka plan mesaj denetimini açar (WorkManager; ~15 dk) ve bildirim izni ister. */
  enableNotifications?(uid: string, apiKey: string, projectId: string, refreshToken: string): void;
  disableNotifications?(): void;
  /** Sistem bildirim izni açık mı? */
  notificationsAllowed?(): boolean;
}
declare global { interface Window { ShadowAndroid?: ShadowAndroidBridge } }

export const androidBridge = (): ShadowAndroidBridge | null => (typeof window !== "undefined" && window.ShadowAndroid ? window.ShadowAndroid : null);

export async function copyText(text: string): Promise<boolean> {
  try { if (navigator.clipboard?.writeText) { await navigator.clipboard.writeText(text); return true; } } catch { /* düş */ }
  try { const b = androidBridge(); if (b) { b.copy(text); return true; } } catch { /* düş */ }
  try {
    const ta = document.createElement("textarea");
    ta.value = text; ta.setAttribute("readonly", ""); ta.style.position = "fixed"; ta.style.opacity = "0";
    document.body.appendChild(ta); ta.select();
    const ok = document.execCommand?.("copy") ?? false;
    ta.remove();
    return ok;
  } catch { return false; }
}

export type ShareHow = "native" | "web" | "copied" | "cancelled" | "failed";

export async function shareLink(text: string, url: string): Promise<ShareHow> {
  const b = androidBridge();
  if (b) { try { b.share(text, url); return "native"; } catch { /* düş */ } }
  const nav = navigator as Navigator & { share?: (d: ShareData) => Promise<void> };
  if (nav.share) {
    try { await nav.share({ title: "SHADOW", text, url }); return "web"; } catch (e) { return (e as { name?: string }).name === "AbortError" ? "cancelled" : "failed"; }
  }
  return (await copyText(`${text} ${url}`)) ? "copied" : "failed";
}

/** Instagram Hikâye: Android'de doğrudan açılır; web'de bağlantı kopyalanır ve kullanıcıya "çıkartma olarak yapıştır" denir. */
export async function shareInstagramStory(text: string, url: string): Promise<ShareHow> {
  const b = androidBridge();
  if (b) { try { b.shareToInstagram(text, url); return "native"; } catch { /* düş */ } }
  return (await copyText(url)) ? "copied" : "failed";
}

export const whatsappHref = (text: string, url: string) => `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`;

export async function shareToWhatsApp(text: string, url: string): Promise<ShareHow> {
  const b = androidBridge();
  if (b) { try { b.shareToWhatsApp(text, url); return "native"; } catch { /* düş */ } }
  window.open(whatsappHref(text, url), "_blank", "noopener,noreferrer");
  return "web";
}

/** Yanıt kartı PNG'sini Android'de sistem menüsüne, web'de Web Share/indirme akışına verir. */
export async function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result).split(",")[1] ?? "");
    r.onerror = () => rej(r.error);
    r.readAsDataURL(blob);
  });
}

/** Instagram Hikâye'ye kartı çıkartma olarak ekler (Android: doğrudan düzenleyici; web: sistem paylaşımı/indirme). Bağlantı her durumda panoya kopyalanır. */
export async function shareStoryToInstagram(png: Blob, url: string, from: string, to: string): Promise<"native" | "fallback" | "failed"> {
  await copyText(url);
  const b = androidBridge();
  if (b?.shareStoryToInstagram) {
    try { b.shareStoryToInstagram(await blobToBase64(png), url, from, to); return "native"; } catch { /* düş */ }
  }
  return "fallback";
}
