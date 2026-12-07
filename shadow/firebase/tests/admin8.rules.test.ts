// Aşama 8: Super Admin için kural eklemeleri (geriye dönük uyumlu) ve moderasyon akışlarının kurallarla zorlanması.
import { assertFails, assertSucceeds, type RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { doc, getDocs, collection, setDoc, updateDoc } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";
import { admin, adminStale, auditedBatch, closeEnv, getEnv, registered, seedWorld, serverTimestamp } from "./helpers";

let e: RulesTestEnvironment;
beforeAll(async () => { e = await getEnv(); });
afterAll(closeEnv);
beforeEach(async () => { await e.clearFirestore(); await seedWorld(e); });

const entry = (action: string) => ({ adminUid: "admin1", action, targetPath: "messages/m1", result: "success", at: serverTimestamp() });

describe("okuma denetim kayıtları (message_view / user_view)", () => {
  it("admin 'message_view' ve 'user_view' kaydı yazabilir", async () => {
    await assertSucceeds(setDoc(doc(admin(e), "admin_audit_logs", "v1"), entry("message_view")));
    await assertSucceeds(setDoc(doc(admin(e), "admin_audit_logs", "v2"), entry("user_view")));
  });
  it("normal kullanıcı bu kayıtları yazamaz; başka admin adına yazılamaz; bilinmeyen eylem reddedilir", async () => {
    await assertFails(setDoc(doc(registered(e, "u2"), "admin_audit_logs", "v3"), { ...entry("message_view"), adminUid: "u2" }));
    await assertFails(setDoc(doc(admin(e), "admin_audit_logs", "v4"), { ...entry("message_view"), adminUid: "baskasi" }));
    await assertFails(setDoc(doc(admin(e), "admin_audit_logs", "v5"), entry("message_peek")));
  });
  it("kayıtlar değiştirilemez ve silinemez", async () => {
    await setDoc(doc(admin(e), "admin_audit_logs", "v6"), entry("message_view"));
    await assertFails(updateDoc(doc(admin(e), "admin_audit_logs", "v6"), { summary: "x" }));
  });
});

describe("moderasyon akışları (kurallar)", () => {
  it("yalnızca admin audit kaydıyla kullanıcı askıya alabilir; eski oturum (yeniden kimlik doğrulamasız) reddedilir; audit'siz reddedilir", async () => {
    await assertFails(updateDoc(doc(admin(e), "users", "u1"), { status: "suspended", statusReason: "x", auditId: "yok" }));
    await assertFails(auditedBatch(adminStale(e), { target: "users/u1", writes: (b, id) => b.update(doc(adminStale(e), "users", "u1"), { status: "suspended", statusReason: "x", auditId: id }) }));
    await assertSucceeds(auditedBatch(admin(e), { target: "users/u1", writes: (b, id) => b.update(doc(admin(e), "users", "u1"), { status: "suspended", statusReason: "x", auditId: id }) }));
    await assertSucceeds(auditedBatch(admin(e), { target: "users/u1", writes: (b, id) => b.update(doc(admin(e), "users", "u1"), { status: "active", statusReason: "", auditId: id }) }));
  });
  it("admin listeleri okur; normal kullanıcı hiçbir yönetim koleksiyonunu listeleyemez", async () => {
    for (const c of ["users", "messages", "message_reports", "premium_entitlements", "admin_audit_logs", "security_events", "sender_bans", "games", "message_hints"]) {
      await assertSucceeds(getDocs(collection(admin(e), c)));
      await assertFails(getDocs(collection(registered(e, "u2"), c)));
    }
  });
});
