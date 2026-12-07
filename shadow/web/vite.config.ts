/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync } from "node:fs";

// E2E: firebase.json'daki GERÇEK CSP, `vite preview` yanıtlarına eklenir (yalnızca emulator uçları connect-src'ye ilave).
function e2eCsp(): Record<string, string> | undefined {
  const t = process.env.SHADOW_E2E_CSP;
  if (!t) return undefined;
  const fj = JSON.parse(readFileSync(new URL("../firebase/firebase.json", import.meta.url), "utf8"));
  const csp = fj.hosting.find((h: { target: string }) => h.target === t).headers[0].headers.find((x: { key: string }) => x.key === "Content-Security-Policy").value as string;
  return { "Content-Security-Policy": csp.replace("connect-src 'self'", "connect-src 'self' http://127.0.0.1:9099 http://127.0.0.1:8080 ws://127.0.0.1:8080") };
}

// İki ayrı derleme çıktısı: kullanıcı uygulaması (dist/app) ve Super Admin (dist/admin).
// Admin kodu kullanıcı paketine hiç girmez; ayrı Firebase Hosting sitesinde yayınlanır.
export default defineConfig(({ mode }) => {
  const isAdmin = mode === "admin";
  return {
    plugins: [react()],
    build: {
      outDir: isAdmin ? "dist/admin" : "dist/app",
      emptyOutDir: true,
      rollupOptions: { input: isAdmin ? "admin.html" : "index.html" },
    },
    preview: { headers: e2eCsp() },
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["./src/test-setup.ts"],
      include: ["src/**/*.test.{ts,tsx}"],
      exclude: ["src/**/*.integration.test.ts", "node_modules/**"],
    },
  };
});
