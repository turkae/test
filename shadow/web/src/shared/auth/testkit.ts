// Entegrasyon testleri için yardımcılar: GERÇEK Auth + Firestore emulator'leri, GERÇEK firestore.rules.
import { initializeApp, deleteApp, type FirebaseApp } from "firebase/app";
import { connectAuthEmulator, getAuth } from "firebase/auth";
import { connectFirestoreEmulator, getFirestore, Timestamp, doc, setDoc, type Firestore } from "firebase/firestore";
import { initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { readFileSync } from "node:fs";
import type { Deps } from "./accountService";

export const PROJECT = "demo-shadow";
const apps: FirebaseApp[] = [];
let seq = 0;
export const uniq = () => `${Date.now().toString(36)}${(seq++).toString(36)}`;

/** Her çağrı yeni, bağımsız bir "cihaz/oturum" (ayrı Auth + Firestore örneği). */
export function makeDeps(label = "d"): Deps {
  const app = initializeApp({ apiKey: "fake", authDomain: "demo-shadow.firebaseapp.com", projectId: PROJECT, appId: "1:1:web:1" }, `${label}-${uniq()}`);
  apps.push(app);
  const auth = getAuth(app);
  connectAuthEmulator(auth, "http://127.0.0.1:9099", { disableWarnings: true });
  const db = getFirestore(app);
  connectFirestoreEmulator(db, "127.0.0.1", 8080);
  return { auth, db };
}
export async function disposeApps() { await Promise.all(apps.splice(0).map((a) => deleteApp(a))); }

let env: RulesTestEnvironment | undefined;
export async function testEnv() {
  env ??= await initializeTestEnvironment({
    projectId: PROJECT,
    firestore: { rules: readFileSync(new URL("../../../../firebase/firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8080 },
  });
  return env;
}
export async function closeTestEnv() { await env?.cleanup(); env = undefined; }
/** Kuralları atlayarak veri ekler (yalnızca test; üretimde yoktur). */
export async function seedDb(fn: (db: Firestore) => Promise<void>) {
  await (await testEnv()).withSecurityRulesDisabled(async (ctx) => fn(ctx.firestore() as unknown as Firestore));
}
export { Timestamp, doc, setDoc };

export async function oobCodes(): Promise<Array<{ email: string; requestType: string; oobCode: string }>> {
  const r = await fetch(`http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/oobCodes`);
  return ((await r.json()) as { oobCodes: Array<{ email: string; requestType: string; oobCode: string }> }).oobCodes;
}
export const newUser = (n = "") => { const u = uniq(); return { email: `u${n}${u}@test.dev`, password: "Sifre12345", username: `usr${n}${u}`.slice(0, 20).replace(/[^a-z0-9_]/g, "x"), displayName: "Test Kullanıcı" }; };
