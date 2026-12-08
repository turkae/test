/**
 * Aşama 11 — Telemetri (İSTEMCİ BEYANI). Spark'ta sunucu olmadığından IP/ülke/şehir/ISP bilgisi, ziyaretçinin TARAYICISININ
 * üçüncü taraf bir IP arama servisine (ipwho.is) yaptığı istekle öğrenilir. Bu veri doğrulanamaz ve sahtelenebilir (VPN, özel istemci).
 * Yalnızca admin okur; kullanıcılar/alıcılar ASLA görmez. Spark planında otomatik TTL yoktur: saklama süresi admin panelindeki "günlük temizliği" ile yönetilir.
 * Hiçbir işlev fırlatmaz: telemetri başarısızlığı uygulama deneyimini bozmamalıdır.
 */
import { collection, doc, getDoc, serverTimestamp, setDoc, updateDoc } from "firebase/firestore";
import type { Deps } from "../auth/accountService";

export const IP_LOOKUP_URL = "https://ipwho.is/";

export type DeviceType = "android" | "iphone" | "windows" | "mac" | "linux" | "other";
export interface DeviceInfo { deviceType: DeviceType; os: string; browser: string; screen: string }
export interface NetInfo { ip: string; country: string; city: string; isp: string }
export interface Telemetry extends DeviceInfo, NetInfo {}
export type EventType = "page_view" | "register" | "login" | "logout" | "message_sent" | "message_typed" | "link_copy" | "share" | "profile_view";

const clip = (s: unknown, n: number, fb = "bilinmiyor") => { const v = typeof s === "string" ? s.trim() : ""; return (v === "" ? fb : v).slice(0, n); };

/** Tam user-agent saklanmaz; yalnızca okunabilir özet (işletim sistemi + sürüm, tarayıcı + ana sürüm). */
export function parseDevice(ua: string, width: number, height: number): DeviceInfo {
  const u = ua || "";
  const lower = u.toLowerCase();
  let deviceType: DeviceType = "other"; let os = "Bilinmiyor";
  const android = /Android\s([\d.]+)/i.exec(u);
  const ios = /(?:iPhone|CPU) OS ([\d_]+)/i.exec(u);
  const win = /Windows NT ([\d.]+)/i.exec(u);
  if (/android/.test(lower)) { deviceType = "android"; os = `Android ${android?.[1] ?? ""}`.trim(); }
  else if (/iphone|ipad|ipod/.test(lower)) { deviceType = "iphone"; os = `iOS ${(ios?.[1] ?? "").replace(/_/g, ".")}`.trim(); }
  else if (/windows/.test(lower)) { deviceType = "windows"; os = `Windows ${win?.[1] === "10.0" ? "10/11" : (win?.[1] ?? "")}`.trim(); }
  else if (/mac os|macintosh/.test(lower)) { deviceType = "mac"; os = "macOS"; }
  else if (/linux|x11/.test(lower)) { deviceType = "linux"; os = "Linux"; }
  const model = /Android[^;)]*;\s*([^;)]+?)(?:\sBuild\/[^;)]*)?[;)]/.exec(u)?.[1]?.trim();
  if (deviceType === "android" && model && !/^(wv|Mobile|K)$/i.test(model)) os = `${os} · ${model}`;
  else if (deviceType === "iphone") os = `${os} · ${/ipad/i.test(u) ? "iPad" : "iPhone"}`;
  const wv = /ShadowAndroid\//.test(u) ? " (Shadow Android uygulaması)" : /; wv\)|webview/i.test(u) ? " (WebView)" : "";
  const m = /(Edg|EdgA|EdgiOS)\/(\d+)/.exec(u) ?? /(OPR)\/(\d+)/.exec(u) ?? /(Firefox|FxiOS)\/(\d+)/.exec(u) ?? /(CriOS|Chrome)\/(\d+)/.exec(u) ?? /Version\/(\d+)[^]*Safari/.exec(u);
  let browser = "Bilinmiyor";
  if (m) {
    const name = m.length === 3 ? ({ Edg: "Edge", EdgA: "Edge", EdgiOS: "Edge", OPR: "Opera", Firefox: "Firefox", FxiOS: "Firefox", CriOS: "Chrome", Chrome: "Chrome" } as Record<string, string>)[m[1]!] ?? m[1]! : "Safari";
    browser = `${name} ${m.length === 3 ? m[2] : m[1]}${wv}`;
  }
  return { deviceType, os: clip(os, 40), browser: clip(browser, 60), screen: `${Math.round(width)}x${Math.round(height)}`.slice(0, 20) };
}

export const currentDevice = (): DeviceInfo => {
  const w = typeof window !== "undefined" ? window : undefined;
  return parseDevice(typeof navigator !== "undefined" ? navigator.userAgent : "", w?.screen?.width ?? w?.innerWidth ?? 0, w?.screen?.height ?? w?.innerHeight ?? 0);
};

export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

const UNKNOWN_NET: NetInfo = { ip: "bilinmiyor", country: "bilinmiyor", city: "bilinmiyor", isp: "bilinmiyor" };
let netCache: Promise<NetInfo> | null = null;
export const _resetNetCacheForTests = () => { netCache = null; };

/** IP + konum özeti (üçüncü taraf, tarayıcıdan). Başarısızlıkta "bilinmiyor". Oturum boyunca tek istek. */
export function lookupNet(fetchImpl: typeof fetch = fetch, timeoutMs = 4000): Promise<NetInfo> {
  netCache ??= (async () => {
    try {
      const ctl = new AbortController(); const timer = setTimeout(() => ctl.abort(), timeoutMs);
      const r = await fetchImpl(IP_LOOKUP_URL, { signal: ctl.signal, credentials: "omit", referrerPolicy: "no-referrer" });
      clearTimeout(timer);
      const j = (await r.json()) as { success?: boolean; ip?: string; country?: string; city?: string; connection?: { isp?: string; org?: string } };
      if (!r.ok || j.success === false || typeof j.ip !== "string" || j.ip.length < 3) return UNKNOWN_NET;
      return { ip: j.ip.slice(0, 45), country: clip(j.country, 60), city: clip(j.city, 80), isp: clip(j.connection?.isp ?? j.connection?.org, 100) };
    } catch { return UNKNOWN_NET; }
  })();
  return netCache;
}

export async function ipKeyOf(ip: string): Promise<string> { return sha256Hex(ip.trim().toLowerCase()); }

/** Bu IP, yönetici tarafından engellenmiş mi? Okuma hatasında engelli SAYILMAZ (kullanılabilirlik); asıl sınır kurallardadır. */
export async function isIpBanned(deps: Deps, ip: string): Promise<boolean> {
  if (ip === UNKNOWN_NET.ip) return false;
  try { return (await getDoc(doc(deps.db, "ip_bans", await ipKeyOf(ip)))).exists(); } catch { return false; }
}

/** Geldiği kaynak: aynı site içi gezinme "doğrudan" sayılır; yalnızca ana makine + kısa yol saklanır (sorgu/parça atılır). */
export function referrerOf(ref: string = typeof document !== "undefined" ? document.referrer : "", selfHost: string = typeof location !== "undefined" ? location.host : ""): string {
  if (!ref) return "doğrudan";
  try { const u = new URL(ref); if (u.host === selfHost) return "doğrudan"; return `${u.host}${u.pathname === "/" ? "" : u.pathname}`.slice(0, 120); } catch { return "doğrudan"; }
}
const rand = () => { const a = new Uint8Array(12); crypto.getRandomValues(a); return "s" + [...a].map((b) => b.toString(16).padStart(2, "0")).join(""); };

const sessions = new Map<string, { sid: string; lastTouch: number; actions: number; written: number }>();
export const _resetSessionsForTests = () => sessions.clear();

/** Oturumu (yoksa) oluşturur; sonraki çağrılarda ≥30 sn arayla `lastSeen/path/actions` günceller. Asla fırlatmaz. Oturum kimliğini döndürür. */
export async function touchSession(deps: Deps, role: "visitor" | "user", path: string, now = Date.now(), username?: string): Promise<string | null> {
  const p = path.slice(0, 120);
  try {
    const uid = deps?.auth?.currentUser?.uid;
    if (!uid) return null;
    const cur = sessions.get(uid);
    if (!cur) {
      const t = { ...(await lookupNet()), ...currentDevice() };
      const sid = ((): string => { try { return sessionStorage.getItem(`shadow.sid.${uid}`) ?? ""; } catch { return ""; } })() || rand();
      try { sessionStorage.setItem(`shadow.sid.${uid}`, sid); } catch { /* özel mod */ }
      sessions.set(uid, { sid, lastTouch: now, actions: 1, written: 1 });
      await setDoc(doc(deps.db, "client_sessions", sid), {
        uid, role, ...t, path: p, actions: 1, firstSeen: serverTimestamp(), lastSeen: serverTimestamp(), trust: "client_reported", referrer: referrerOf(),
        ...(username ? { username: username.slice(0, 30) } : {}),
      });
      return sid;
    }
    cur.actions += 1;
    if (now - cur.lastTouch >= 30_000) {
      cur.lastTouch = now;
      const next = Math.min(cur.actions, cur.written + 50); // kurallar: tek güncellemede en çok +50
      await updateDoc(doc(deps.db, "client_sessions", cur.sid), { path: p, actions: next, lastSeen: serverTimestamp(), role, ...(username ? { username: username.slice(0, 30) } : {}) });
      cur.written = next;
    }
    return cur.sid;
  } catch { return null; }
}

/** `target`: olayın hedefi (ör. bakılan profil `@ad`, gönderilen mesajın alıcısı). Admin zaman çizelgesinde gösterilir. */
export async function logEvent(deps: Deps, role: "visitor" | "user", type: EventType, path: string, target?: string, username?: string): Promise<void> {
  try {
    const uid = deps?.auth?.currentUser?.uid;
    if (!uid) return;
    const sid = await touchSession(deps, role, path, Date.now(), username);
    if (!sid) return;
    await setDoc(doc(collection(deps.db, "client_events")), { sessionId: sid, uid, type, path: path.slice(0, 120), ts: serverTimestamp(), ...(target ? { target: target.slice(0, 80) } : {}) });
  } catch { /* telemetri hatası yutulur */ }
}

/** Çevrimiçi göstergesi: yalnızca `lastSeen` güncellenir. Görünür sekmede ≥2 dk arayla çağrılır (Spark yazma kotasını korumak için seyrek). */
export async function heartbeat(deps: Deps): Promise<void> {
  try {
    const uid = deps?.auth?.currentUser?.uid; const cur = uid ? sessions.get(uid) : undefined;
    if (!cur) return;
    await updateDoc(doc(deps.db, "client_sessions", cur.sid), { lastSeen: serverTimestamp() });
  } catch { /* yut */ }
}

/** Mesaj batch'ine eklenecek gönderen telemetrisi (kurallar: yalnızca anonim gönderici, mesajla aynı batch). */
export async function messageTelemetryDoc(sender: string, account?: { uid: string; username: string }): Promise<{ data: Record<string, unknown>; ip: string } | null> {
  try {
    const net = await lookupNet(); const dev = currentDevice();
    return { ip: net.ip, data: {
      senderSession: sender, ipKey: await ipKeyOf(net.ip), ...net, ...dev, sentAt: serverTimestamp(), trust: "client_reported", referrer: referrerOf(),
      ...(account ? { senderUid: account.uid.slice(0, 40), senderName: account.username.slice(0, 30) } : {}),
    } };
  } catch { return null; }
}

