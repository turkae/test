import { isFirebaseConfigured, readAppCheckSiteKey, readFirebaseConfig } from "./config";

const full = {
  VITE_FIREBASE_API_KEY: "k",
  VITE_FIREBASE_AUTH_DOMAIN: "x.firebaseapp.com",
  VITE_FIREBASE_PROJECT_ID: "x",
  VITE_FIREBASE_APP_ID: "1:2:web:3",
};

describe("firebase config", () => {
  it("boş ortamda yapılandırılmamış sayılır", () => {
    expect(readFirebaseConfig({})).toBeNull();
    expect(isFirebaseConfigured({})).toBe(false);
  });
  it("zorunlu alan eksikse yapılandırılmamış sayılır", () => {
    expect(isFirebaseConfigured({ ...full, VITE_FIREBASE_APP_ID: "  " })).toBe(false);
  });
  it("tam ortamda yapılandırma okunur", () => {
    expect(readFirebaseConfig(full)?.projectId).toBe("x");
  });
  it("App Check anahtarı boşsa null", () => {
    expect(readAppCheckSiteKey({})).toBeNull();
    expect(readAppCheckSiteKey({ VITE_APPCHECK_SITE_KEY: "abc" })).toBe("abc");
  });
});
