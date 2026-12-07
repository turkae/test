import { assertFails, initializeTestEnvironment, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDoc, setDoc, deleteDoc, collection, getDocs } from "firebase/firestore";
import { readFileSync } from "node:fs";
import { afterAll, beforeAll, describe, it } from "vitest";

let env: RulesTestEnvironment;

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-shadow",
    firestore: { rules: readFileSync(new URL("../firestore.rules", import.meta.url), "utf8"), host: "127.0.0.1", port: 8080 },
  });
});
afterAll(async () => env?.cleanup());

// Aşama 1 temel kuralı: kimliği doğrulanmış olsun olmasın hiçbir istemci hiçbir şey yapamaz.
const COLLECTIONS = [
  "users", "profiles", "messages", "message_reports", "visits", "analytics_daily",
  "premium_entitlements", "admin_allowlist", "admin_audit_logs", "admin_settings", "bilinmeyen_koleksiyon",
];

describe("Aşama 1 — varsayılan reddet", () => {
  for (const who of ["anonim istemci", "giriş yapmış kullanıcı", "admin gibi görünen kullanıcı"]) {
    const ctx = () =>
      who === "anonim istemci" ? env.unauthenticatedContext()
      : who === "giriş yapmış kullanıcı" ? env.authenticatedContext("u1")
      : env.authenticatedContext("admin1", { admin: true, isPremium: true, role: "admin" });

    for (const c of COLLECTIONS) {
      it(`${who}: ${c} okuma/yazma/silme/liste reddedilir`, async () => {
        const db = ctx().firestore();
        await assertFails(getDoc(doc(db, c, "x")));
        await assertFails(getDocs(collection(db, c)));
        await assertFails(setDoc(doc(db, c, "x"), { a: 1 }));
        await assertFails(deleteDoc(doc(db, c, "x")));
      });
    }
  }
});
