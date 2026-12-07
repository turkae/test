// catalog.data.json → Android Kotlin kaynağı (tek kaynak: web). Kullanım: node scripts/androidCatalog.mjs  (dosyayı yeniden yazar)
import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

const k = (s) => `"${String(s).replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\$/g, "\\$")}"`;
const KIND = { text: "TEXT", truthDare: "TRUTH_DARE", flag: "FLAG", threeWords: "THREE_WORDS" };
const bi = (b) => `Bilingual(${k(b.tr)}, ${k(b.en)})`;

export function generateKotlin(data) {
  const games = data.games.map((g) => `        GameDef(
            id = ${k(g.id)}, answerKind = AnswerKind.${KIND[g.answerKind]}, order = ${g.order},
            title = ${bi(g.title)},
            desc = ${bi(g.desc)},
            prompts = listOf(
${g.prompts.map((p) => `                PromptDef(${k(p.id)}, ${k(p.tr)}, ${k(p.en)}),`).join("\n")}
            ),
        ),`).join("\n");
  const packs = data.packTeasers.map((p) => `        PackTeaser(${k(p.id)}, ${p.order}, ${bi(p.title)}, ${bi(p.desc)}),`).join("\n");
  return `// OTOMATİK ÜRETİLDİ — ELLE DEĞİŞTİRMEYİN. Kaynak: shadow/web/src/shared/games/catalog.data.json
// Yeniden üretmek için: cd shadow/web && node scripts/androidCatalog.mjs   (web testi dosyanın güncelliğini doğrular)
package com.shadow.app.domain.games

object GameCatalogData {
    val games: List<GameDef> = listOf(
${games}
    )

    val packTeasers: List<PackTeaser> = listOf(
${packs}
    )
}
`;
}

// Betik shadow/web dizininden çalıştırılır (npm/vitest cwd'si de budur).
const SRC = resolve(process.cwd(), "src/shared/games/catalog.data.json");
export const KOTLIN_PATH = resolve(process.cwd(), "../android/app/src/main/java/com/shadow/app/domain/games/GameCatalogData.kt");
if (process.argv[1] && process.argv[1].endsWith("androidCatalog.mjs")) {
  writeFileSync(KOTLIN_PATH, generateKotlin(JSON.parse(readFileSync(SRC, "utf8"))));
  console.log("yazıldı:", KOTLIN_PATH);
}
