import { defineConfig } from "vitest/config";
// Gerçek Auth + Firestore EMULATOR'ları gerektirir: `cd ../firebase && npm run test:integration`.
export default defineConfig({
  test: { environment: "node", globals: true, include: ["src/**/*.integration.test.ts"], testTimeout: 40000, hookTimeout: 40000, fileParallelism: false },
});
