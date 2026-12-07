import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { BUILTIN_GAME_IDS, BUILTIN_GAMES, mergeShowcase, PACK_TEASERS, splitQuestion, answerKindOf } from "./catalog";
// @ts-expect-error .mjs üretici betiği tipsiz
import { generateKotlin, KOTLIN_PATH } from "../../../scripts/androidCatalog.mjs";
import data from "./catalog.data.json";

describe("oyun kataloğu", () => {
  it("5 yerleşik ücretsiz mod; kimlikler kurallardaki listeyle AYNI", () => {
    expect(BUILTIN_GAME_IDS).toEqual(["truth_or_dare", "know_me", "confessions", "flags", "first_impression"]);
    const rules = readFileSync(resolve(process.cwd(), "../firebase/firestore.rules"), "utf8");
    const m = rules.match(/d\.gameId in \[([^\]]+)\]/)!;
    expect(m[1]!.split(",").map((s) => s.trim().replace(/'/g, ""))).toEqual(BUILTIN_GAME_IDS);
  });
  it("her oyunda 6 istem, iki dilde dolu ve kimlikler benzersiz; yanıt türleri doğru", () => {
    const ids = new Set<string>();
    for (const g of BUILTIN_GAMES) { expect(g.prompts).toHaveLength(6); for (const p of g.prompts) { expect(p.tr && p.en).toBeTruthy(); expect(ids.has(p.id)).toBe(false); ids.add(p.id); } }
    expect(["truth_or_dare", "know_me", "confessions", "flags", "first_impression", "vip_deep"].map(answerKindOf)).toEqual(["truthDare", "text", "text", "flag", "threeWords", "text"]);
  });
  it("paket ipuçlarında SORU İÇERİĞİ yoktur (yalnızca başlık/açıklama)", () => {
    expect(PACK_TEASERS.length).toBeGreaterThanOrEqual(2);
    for (const p of PACK_TEASERS) expect(Object.keys(p).sort()).toEqual(["desc", "id", "order", "title"]);
    expect(JSON.stringify(PACK_TEASERS)).not.toMatch(/questions/);
  });
  it("mergeShowcase: kilit durumu Premium'a bağlı; bilinmeyen kimlik yerleşiği bozmaz; sıralama order'a göre", () => {
    expect(mergeShowcase([], false).filter((x) => x.locked).map((x) => x.id)).toEqual(["vip_deep", "vip_fun"]);
    expect(mergeShowcase([], true).some((x) => x.locked)).toBe(false);
    const d = { slug: "truth_or_dare", kind: "game" as const, titleTr: "HACK", titleEn: "HACK", descTr: "", descEn: "", tier: "premium" as const, enabled: true, order: 0 };
    expect(mergeShowcase([d], false).find((x) => x.id === "truth_or_dare")!.title.tr).toBe("Doğruluk mu Cesaret mi?");   // yerleşik ücretsiz mod Firestore ile kilitlenemez
    const orders = mergeShowcase([], false).map((x) => x.order); expect(orders).toEqual([...orders].sort((a, b) => a - b));
  });
  it("splitQuestion: 'TR ‖ EN' dile göre bölünür; ayraç yoksa aynı metin", () => {
    expect(splitQuestion("Merhaba ‖ Hello", "tr")).toBe("Merhaba"); expect(splitQuestion("Merhaba ‖ Hello", "en")).toBe("Hello");
    expect(splitQuestion("Sadece", "en")).toBe("Sadece");
  });
  it("Android kataloğu bu JSON'dan üretilmiş ve GÜNCEL (elle değişmemiş)", () => {
    expect(readFileSync(KOTLIN_PATH, "utf8")).toBe(generateKotlin(data));
  });
});
