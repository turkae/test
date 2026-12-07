#!/usr/bin/env node
// SHADOW yayın öncesi statik kontroller. Kullanım: node scripts/preflight.mjs [--ci]
// --ci: yalnızca depo içeriğini denetler. Yerel mod: ayrıca .env.local / google-services.json / .firebaserc kontrol eder.
import { readFileSync, existsSync } from "node:fs";
import { execSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const ci = process.argv.includes("--ci");
const fails = [], warns = [];
const fail = (m) => fails.push(m), warn = (m) => warns.push(m);
const read = (p) => readFileSync(join(root, p), "utf8");

// 1) firebase.json
const fj = JSON.parse(read("firebase/firebase.json"));
const hosts = Object.fromEntries((fj.hosting ?? []).map((h) => [h.target, h]));
for (const t of ["app", "admin"]) {
  const h = hosts[t];
  if (!h) { fail(`firebase.json: '${t}' hosting hedefi yok`); continue; }
  const hdr = Object.fromEntries((h.headers ?? []).flatMap((x) => x.headers).map((x) => [x.key.toLowerCase(), x.value]));
  for (const k of ["x-content-type-options", "x-frame-options", "referrer-policy", "content-security-policy"]) if (!hdr[k]) fail(`${t}: ${k} başlığı eksik`);
  const csp = hdr["content-security-policy"] ?? "";
  if (/unsafe-eval/.test(csp)) fail(`${t}: CSP 'unsafe-eval' içeriyor`);
  if (/script-src[^;]*'unsafe-inline'/.test(csp)) fail(`${t}: CSP script-src 'unsafe-inline' içeriyor`);
  for (const d of ["object-src 'none'", "frame-ancestors 'none'", "base-uri 'self'"]) if (!csp.includes(d)) fail(`${t}: CSP '${d}' eksik`);
  if (/\*(?=[\s;]|$)/.test(csp.replace(/https?:\/\/\*\.[a-z.]+|wss:\/\/\*\.[a-z.]+/g, ""))) fail(`${t}: CSP çıplak '*' içeriyor`);
}
if (hosts.admin && !/no-store/.test(JSON.stringify(hosts.admin.headers))) fail("admin: Cache-Control no-store eksik");
if (hosts.admin && !/noindex/.test(JSON.stringify(hosts.admin.headers))) fail("admin: X-Robots-Tag noindex eksik");

// 2) Kurallar
const rules = read("firebase/firestore.rules");
if (!/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/.test(rules)) fail("firestore.rules: sondaki default-deny (catch-all) yok");
if (/request\.auth\.token\.(admin|isAdmin|role)/.test(rules)) fail("firestore.rules: admin yetkisi token claim'e bağlanmış");
if (!/function isAdmin\(\)[\s\S]{0,200}admin_allowlist/.test(rules)) fail("firestore.rules: isAdmin() admin_allowlist'e dayanmıyor");
if (/allow (read|write|get|list|create|update|delete)[^;]*:\s*if true/.test(rules)) fail("firestore.rules: 'if true' ile açık izin var");

// 3) İndeksler + TTL
const ix = JSON.parse(read("firebase/firestore.indexes.json"));
for (const c of ["visits", "user_activity", "security_events", "client_sessions", "client_events", "message_telemetry"]) {
  const o = (ix.fieldOverrides ?? []).find((f) => f.collectionGroup === c && f.fieldPath === "expireAt");
  if (!o || o.ttl !== true) fail(`indexes: ${c}.expireAt TTL politikası yok`);
}

// 4) Takip edilen yasaklı dosyalar
let tracked = [];
try { tracked = execSync("git ls-files shadow", { cwd: join(root, ".."), encoding: "utf8" }).split("\n").filter(Boolean); } catch { warn("git ls-files çalışmadı (depo dışı?)"); }
const banned = [/(^|\/)\.env(\.[^/]*)?$/, /google-services\.json$/, /-adminsdk-.*\.json$/, /serviceAccount.*\.json$/i, /\.(jks|keystore)$/, /(^|\/)\.firebaserc$/, /keystore\.properties$/];
for (const f of tracked) if (!/\.example$/.test(f) && banned.some((r) => r.test(f))) fail(`Depoda takip edilen yasaklı dosya: ${f}`);

// 5) .env.example ↔ kod
const envKeys = [...read("web/.env.example").matchAll(/^(VITE_[A-Z_]+)=/gm)].map((m) => m[1]);
for (const k of envKeys) {
  let used = true;
  try { execSync(`grep -rq "${k}" web/src`, { cwd: root }); } catch { used = false; }
  if (!used) warn(`${k} web/src içinde kullanılmıyor (.env.example ile uyumsuz olabilir)`);
}
if (/VITE_USE_EMULATORS\s*=\s*true/.test(read("web/.env.example"))) fail(".env.example: VITE_USE_EMULATORS=true olamaz");

// 6) Yerel mod
if (!ci) {
  const envp = join(root, "web/.env.local");
  if (!existsSync(envp)) fail("web/.env.local yok");
  else {
    const e = readFileSync(envp, "utf8");
    for (const k of envKeys.filter((k) => k !== "VITE_USE_EMULATORS")) if (!new RegExp(`^${k}=\\S+`, "m").test(e)) fail(`.env.local: ${k} boş/eksik`);
    if (/^VITE_USE_EMULATORS\s*=\s*true/m.test(e)) fail(".env.local: VITE_USE_EMULATORS=true (üretimde olamaz)");
    if (!/^VITE_FIREBASE_PROJECT_ID=shadow-dfb6f$/m.test(e)) warn(".env.local: proje kimliği shadow-dfb6f değil");
  }
  if (!existsSync(join(root, "android/app/google-services.json"))) warn("android/app/google-services.json yok (Android Firebase'e bağlanamaz)");
  const rc = join(root, "firebase/.firebaserc");
  if (!existsSync(rc)) fail("firebase/.firebaserc yok");
  else if (/REPLACE|your-project|placeholder/i.test(readFileSync(rc, "utf8"))) fail(".firebaserc hâlâ yer tutucu içeriyor");
}

for (const w of warns) console.log("UYARI  " + w);
for (const f of fails) console.log("HATA   " + f);
console.log(fails.length ? `\nPreflight BAŞARISIZ (${fails.length} hata)` : `\nPreflight temiz (${ci ? "ci" : "yerel"} modu, ${warns.length} uyarı)`);
process.exit(fails.length ? 1 : 0);
