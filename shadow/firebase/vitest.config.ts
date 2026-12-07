import { defineConfig } from "vitest/config";
// Testler tek bir emulator'ü paylaşır: dosyalar sırayla çalışır.
export default defineConfig({
  test: { include: ["tests/**/*.test.ts"], testTimeout: 30000, fileParallelism: false, silent: true },
});
