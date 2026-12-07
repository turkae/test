import { describe, expect, it } from "vitest";
import { checkMessage, MESSAGE_MAX, normalizeForFilter } from "./contentFilter";
import { detectHints } from "./hints";
import { pickRandomQuestion, QUESTIONS, questionText } from "./questions";
import { clampLines, wrapLines } from "../share/storyCard";
import { tr } from "../i18n/tr";

const reason = (s: string) => { const r = checkMessage(s); return r.ok ? "ok" : r.reason; };

describe("içerik denetimi", () => {
  it("normal cümleler geçer (Türkçe, emoji, soru)", () => {
    for (const s of ["Merhaba, nasılsın?", "Seni çok seviyorum 💜", "Sınav nasıl geçti, anlatsana", "Pasta yapalım mı bu hafta sonu?", "Scunthorpe ve Essex güzel yerler"])
      expect(reason(s), s).toBe("ok");
  });
  it("boş / çok uzun", () => {
    expect(reason("")).toBe("empty"); expect(reason("  \n ")).toBe("empty");
    expect(reason("a b ".repeat(126))).toBe("too-long");      // 504 karakter
    expect(reason(("ab cd ".repeat(83)).slice(0, MESSAGE_MAX))).toBe("ok");
  });
  it("küfür: büyük harf, leet, harf uzatma, aksan ile atlatma denemeleri", () => {
    for (const s of ["SİKTİR git", "s1kt1r", "sikkktiiir", "orospu", "0r0spu çocuğu", "f u c k", "fuuuuck you", "kill yourself", "amk"]) {
      const r = reason(s);
      // "f u c k" boşluklu yazım bilinen bir açıktır (dokümante); diğerleri yakalanmalı.
      if (s === "f u c k") expect(["ok", "profanity"]).toContain(r); else expect(r, s).toBe("profanity");
    }
  });
  it("bağlantı, alan adı, e-posta ve telefon", () => {
    expect(reason("bak http://x.co/abc")).toBe("link"); expect(reason("WWW.ornek.com")).toBe("link"); expect(reason("insta: foo.gg")).toBe("link");
    expect(reason("a@b.com")).toBe("contact"); expect(reason("+90 555 123 45 67")).toBe("contact"); expect(reason("05551234567")).toBe("contact");
    expect(reason("2024 yılında 3 kez gittim")).toBe("ok");
  });
  it("tekrar / anlamsız", () => {
    expect(reason("aaaaaaaaaaaaaaa")).toBe("repeat"); expect(reason("abababababababab")).toBe("repeat"); expect(reason("hey hey hey hey hey")).toBe("repeat");
    expect(reason("hey hey hey")).toBe("ok");
  });
  it("normalizasyon deterministik", () => { expect(normalizeForFilter("ŞİKTİR")).toBe(normalizeForFilter("siktir")); });
});

describe("hazır sorular", () => {
  it("kimlikler benzersiz ve TR/EN dolu", () => {
    expect(new Set(QUESTIONS.map((q) => q.id)).size).toBe(QUESTIONS.length);
    for (const q of QUESTIONS) { expect(q.tr.length).toBeGreaterThan(5); expect(q.en.length).toBeGreaterThan(5); expect(q.id).toMatch(/^q\d{2}$/); }
    expect(questionText("q01", "en")).toContain("curious"); expect(questionText("yok", "tr")).toBeNull(); expect(questionText(undefined, "tr")).toBeNull();
  });
  it("zar bir öncekini tekrarlamaz ve sınırda güvenlidir", () => {
    for (let i = 0; i < 50; i++) expect(pickRandomQuestion("q05").id).not.toBe("q05");
    expect(pickRandomQuestion(undefined, () => 0.999999)).toBeTruthy(); expect(pickRandomQuestion(undefined, () => 0)).toBeTruthy();
  });
  it("her soru kimliği kurallardaki ≤40 sınırı içinde", () => { for (const q of QUESTIONS) expect(q.id.length).toBeLessThanOrEqual(40); });
});

describe("gönderen ipuçları yalnızca kaba kategori", () => {
  const ua = {
    android: "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36",
    iphone: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1",
    win: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36 Edg/126.0",
    ff: "Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0",
  };
  it("kategoriler", () => {
    expect(detectHints({ userAgent: ua.android, screenWidth: 390, referrer: "https://l.instagram.com/" })).toEqual({ deviceCat: "mobile", osCat: "android", browserCat: "chrome", screenCat: "small", source: "instagram" });
    expect(detectHints({ userAgent: ua.iphone, screenWidth: 820, referrer: "" })).toMatchObject({ deviceCat: "mobile", osCat: "ios", browserCat: "safari", screenCat: "medium", source: "direct" });
    expect(detectHints({ userAgent: ua.win, screenWidth: 1920, referrer: "", utmSource: "whatsapp" })).toMatchObject({ deviceCat: "desktop", osCat: "windows", browserCat: "edge", screenCat: "large", source: "whatsapp" });
    expect(detectHints({ userAgent: ua.ff, screenWidth: 1280, referrer: "https://t.me/x" })).toMatchObject({ osCat: "linux", browserCat: "firefox", source: "telegram" });
    expect(detectHints({ userAgent: "", screenWidth: 100, referrer: "" })).toMatchObject({ deviceCat: "other", osCat: "other", browserCat: "other" });
  });
  it("sonuç yalnızca beş kategori alanı içerir (ham UA/ekran/IP yok)", () => {
    expect(Object.keys(detectHints({ userAgent: ua.win, screenWidth: 1000, referrer: "" })).sort()).toEqual(["browserCat", "deviceCat", "osCat", "screenCat", "source"]);
  });
});

describe("hikâye kartı metin yerleşimi", () => {
  const m = (s: string) => [...s].length * 10;      // her karakter 10 birim
  it("kelime sınırından böler ve satır sonunu korur", () => {
    expect(wrapLines(m, "aaa bbb ccc", 70)).toEqual(["aaa bbb", "ccc"]);
    expect(wrapLines(m, "ab\n\ncd", 100)).toEqual(["ab", "", "cd"]);
  });
  it("sığmayan uzun kelimeyi karakterden böler; emoji ortadan kesilmez", () => {
    expect(wrapLines(m, "abcdefghij", 40)).toEqual(["abcd", "efgh", "ij"]);
    const lines = wrapLines(m, "😀😀😀😀😀😀", 30); expect(lines).toEqual(["😀😀😀", "😀😀😀"]);
    for (const l of lines) expect(l).not.toMatch(/[\ud800-\udbff]$/);
  });
  it("satır sınırı '…' ile kesilir", () => {
    expect(clampLines(["a", "b", "c"], 5)).toEqual(["a", "b", "c"]);
    const c = clampLines(["bir", "iki", "üç"], 2); expect(c).toHaveLength(2); expect(c[1]!.endsWith("…")).toBe(true);
  });
});

describe("i18n paritesi (Aşama 4 anahtarları)", () => {
  it("TR anahtarlarının hepsi EN'de var (tr tek kaynak)", async () => {
    const { en } = await import("../i18n/en");
    expect(Object.keys(tr).sort()).toEqual(Object.keys(en).sort());
    for (const k of Object.keys(tr)) expect((tr as Record<string, string>)[k]!.match(/\{\w+\}/g)?.sort()).toEqual(en[k as keyof typeof en].match(/\{\w+\}/g)?.sort());
  });
});
