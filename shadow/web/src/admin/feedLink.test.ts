import { describe, expect, it } from "vitest";
import { feedLinkPath } from "./adminService";

describe("feedLinkPath", () => {
  it("ngl ve soru zarı → /u/<kullanıcı>; kart → ?c=<kart>", () => {
    expect(feedLinkPath({ recipientName: "ali", questionId: "" })).toBe("/u/ali");
    expect(feedLinkPath({ recipientName: "ali", questionId: "c:ngl" })).toBe("/u/ali");
    expect(feedLinkPath({ recipientName: "ali", questionId: "c:tbh" })).toBe("/u/ali?c=tbh");
  });
});

import { hourly } from "./pages/Command";
describe("hourly (saatlik grafik)", () => {
  it("son 24 saati 24 kovaya böler; en yeni mesaj son kovadadır", () => {
    const now = Date.UTC(2026, 11, 8, 12, 0, 0);
    const row = (ms: number) => ({ createdAt: new Date(ms) }) as never;
    const b = hourly([row(now - 1000), row(now - 2 * 36e5 - 5), row(now - 30 * 36e5)], now);
    expect(b).toHaveLength(24); expect(b[23]).toBe(1); expect(b[21]).toBe(1); expect(b.reduce((a, c) => a + c, 0)).toBe(2);
  });
});
