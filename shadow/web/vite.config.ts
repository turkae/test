/// <reference types="vitest/config" />
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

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
    test: {
      environment: "jsdom",
      globals: true,
      setupFiles: ["./src/test-setup.ts"],
      include: ["src/**/*.test.{ts,tsx}"],
      exclude: ["src/**/*.integration.test.ts", "node_modules/**"],
    },
  };
});
