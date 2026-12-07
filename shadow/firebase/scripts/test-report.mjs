// test-results.json (vitest JSON çıktısı) dosyasından docs/TEST_REPORT.md üretir.
// Kullanım: npm run test:rules:json && node scripts/test-report.mjs
import { readFileSync, writeFileSync } from "node:fs";
const r = JSON.parse(readFileSync(new URL("../test-results.json", import.meta.url), "utf8"));
const rows = [];
let out = "";
for (const f of r.testResults) {
  const name = f.name.split("/").pop();
  const by = new Map();
  for (const t of f.assertionResults) {
    const g = t.ancestorTitles.join(" › ") || "(kök)";
    if (!by.has(g)) by.set(g, []);
    by.get(g).push(t);
  }
  const pass = f.assertionResults.filter((t) => t.status === "passed").length;
  rows.push(`| \`${name}\` | ${f.assertionResults.length} | ${pass} | ${f.assertionResults.length - pass} |`);
  out += `\n### ${name}\n`;
  for (const [g, ts] of by) {
    out += `\n**${g}** (${ts.filter((t) => t.status === "passed").length}/${ts.length})\n\n`;
    for (const t of ts) out += `- ${t.status === "passed" ? "✅" : "❌"} ${t.title}\n`;
  }
}
const md = `# Aşama 2 — Firestore Rules test raporu

> Bu dosya \`scripts/test-report.mjs\` ile **gerçek test çıktısından** üretilir (elle yazılmaz).
> Çalıştırma: \`cd shadow/firebase && npm run test:rules:json && node scripts/test-report.mjs\`

- Ortam: Firebase Firestore Emulator (\`firebase emulators:exec\`), \`@firebase/rules-unit-testing\`, demo proje \`demo-shadow\`
- Toplam: **${r.numTotalTests}** test · geçen: **${r.numPassedTests}** · kalan: **${r.numFailedTests}**
- \`assertFails\` yalnızca \`permission-denied\` hatasını kabul eder; başka nedenle (ör. sözdizimi) başarısız olan negatif test geçmez.

| Dosya | Test | Geçen | Başarısız |
|---|---|---|---|
${rows.join("\n")}

## Ayrıntı
${out}`;
writeFileSync(new URL("../../docs/TEST_REPORT.md", import.meta.url), md);
console.log("docs/TEST_REPORT.md yazıldı");
