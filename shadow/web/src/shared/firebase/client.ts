import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { initializeAppCheck, ReCaptchaV3Provider } from "firebase/app-check";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";
import { readAppCheckSiteKey, readFirebaseConfig } from "./config";

export class FirebaseNotConfiguredError extends Error {
  constructor() {
    super("Firebase yapılandırılmadı (.env.local boş). docs/SETUP.md dosyasına bakın.");
    this.name = "FirebaseNotConfiguredError";
  }
}

let appCheckStarted = false;

/** Yapılandırma yoksa FirebaseNotConfiguredError fırlatır; sessizce sahte istemci döndürmez. */
export function getFirebaseApp(): FirebaseApp {
  const config = readFirebaseConfig();
  if (!config) throw new FirebaseNotConfiguredError();
  const app = getApps().length > 0 ? getApp() : initializeApp(config);
  const siteKey = readAppCheckSiteKey();
  if (siteKey && !appCheckStarted) {
    initializeAppCheck(app, { provider: new ReCaptchaV3Provider(siteKey), isTokenAutoRefreshEnabled: true });
    appCheckStarted = true;
  }
  return app;
}

export const getFirebaseAuth = (): Auth => getAuth(getFirebaseApp());
export const getDb = (): Firestore => getFirestore(getFirebaseApp());
