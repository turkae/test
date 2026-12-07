export interface FirebaseWebConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket?: string;
  messagingSenderId?: string;
  appId: string;
}

type Env = Record<string, string | undefined>;

/**
 * Ortam değişkenlerinden Firebase yapılandırmasını okur.
 * Zorunlu alanlardan biri eksik/boşsa null döner: uygulama bu durumda
 * hiçbir Firebase çağrısı yapmaz ve "yapılandırılmadı" durumunu açıkça gösterir.
 */
export function readFirebaseConfig(env: Env = import.meta.env as Env): FirebaseWebConfig | null {
  const get = (k: string) => env[k]?.trim() || undefined;
  const apiKey = get("VITE_FIREBASE_API_KEY");
  const authDomain = get("VITE_FIREBASE_AUTH_DOMAIN");
  const projectId = get("VITE_FIREBASE_PROJECT_ID");
  const appId = get("VITE_FIREBASE_APP_ID");
  if (!apiKey || !authDomain || !projectId || !appId) return null;
  return {
    apiKey,
    authDomain,
    projectId,
    appId,
    storageBucket: get("VITE_FIREBASE_STORAGE_BUCKET"),
    messagingSenderId: get("VITE_FIREBASE_MESSAGING_SENDER_ID"),
  };
}

export function isFirebaseConfigured(env?: Env): boolean {
  return readFirebaseConfig(env) !== null;
}

export function readAppCheckSiteKey(env: Env = import.meta.env as Env): string | null {
  return env["VITE_APPCHECK_SITE_KEY"]?.trim() || null;
}
