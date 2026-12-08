// web/dist/{app,admin} -> firebase/public/{app,admin}
// Yeni Firebase CLI, proje klasörü dışındaki "public" yoluna izin vermez.
import { cpSync, rmSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
for (const t of ["app", "admin"]) {
  const from = join(root, "..", "web", "dist", t);
  const to = join(root, "public", t);
  if (!existsSync(from)) {
    console.error(`Eksik: ${from} — önce 'cd web && npm run build' çalıştırın.`);
    process.exit(1);
  }
  rmSync(to, { recursive: true, force: true });
  cpSync(from, to, { recursive: true });
  console.log(`kopyalandı: ${t}`);
}
