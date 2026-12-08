import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";
import { connectAuthEmulator, getAuth, type Auth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore, initializeFirestore, type Firestore } from "firebase/firestore";
import { readAppCheckSiteKey, readFirebaseConfig, type FirebaseWebConfig } from "./config";

export class FirebaseNotConfiguredError extends Error {
  constructor() {
    super("Firebase yapılandırılmadı (.env.local boş). docs/SETUP.md dosyasına bakın.");
    this.name = "FirebaseNotConfiguredError";
  }
}

const SENDER_APP = "shadow-anon-sender";
let appCheckStarted = false;
const emulatorsConnected = new Set<string>();

const useEmulators = () => (import.meta.env as Record<string, string | undefined>)["VITE_USE_EMULATORS"] === "true";

function connectEmulators(app: FirebaseApp, auth: Auth, db: Firestore) {
  if (!useEmulators() || emulatorsConnected.has(app.name)) return;
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  emulatorsConnected.add(app.name);
}

/**
 * Firestore istemcisi. Mobil ağ/WebView'de WebChannel akışı sık sık tamponlanır (mesaj "geç geliyor"):
 * uzun-sorgu (long polling) otomatik algılanır ve gerektiğinde devreye girer; ilk çağrıdan sonra aynı örnek döner.
 */
function firestoreFor(app: FirebaseApp): Firestore {
  try { return initializeFirestore(app, { experimentalAutoDetectLongPolling: true }); } catch { return getFirestore(app); }
}

function requireConfig(): FirebaseWebConfig {
  const config = readFirebaseConfig();
  if (!config) throw new FirebaseNotConfiguredError();
  return config;
}

/** Kayıtlı kullanıcı hesabı için ana Firebase uygulaması. Yapılandırma yoksa hata fırlatır; sahte istemci üretmez. */
export function getFirebaseApp(): FirebaseApp {
  const config = requireConfig();
  const app = getApps().some((a) => a.name === "[DEFAULT]") ? getApp() : initializeApp(config);
  const siteKey = readAppCheckSiteKey();
  if (siteKey && !appCheckStarted && !useEmulators()) {
    initializeAppCheck(app, { provider: new ReCaptchaV3Provider(siteKey), isTokenAutoRefreshEnabled: true });
    appCheckStarted = true;
  }
  return app;
}

export function getFirebaseAuth(): Auth {
  const app = getFirebaseApp();
  const auth = getAuth(app);
  connectEmulators(app, auth, firestoreFor(app));
  return auth;
}
export function getDb(): Firestore {
  const app = getFirebaseApp();
  const db = firestoreFor(app);
  connectEmulators(app, getAuth(app), db);
  return db;
}

/**
 * ANONİM GÖNDEREN oturumu için AYRI bir Firebase uygulaması (ayrı Auth örneği, ayrı oturum).
 * Kayıtlı hesap oturumu ile anonim gönderen oturumu hiçbir zaman karışmaz; kurallar da kayıtlı hesabın
 * mesaj göndermesini reddeder. Kullanım: Aşama 4 (anonim mesaj gönderme).
 */
export function getSenderApp(): FirebaseApp {
  const config = requireConfig();
  return getApps().some((a) => a.name === SENDER_APP) ? getApp(SENDER_APP) : initializeApp(config, SENDER_APP);
}
export function getSenderAuth(): Auth {
  const app = getSenderApp();
  const auth = getAuth(app);
  connectEmulators(app, auth, firestoreFor(app));
  return auth;
}
export function getSenderDb(): Firestore {
  const app = getSenderApp();
  const db = firestoreFor(app);
  connectEmulators(app, getAuth(app), db);
  return db;
}
