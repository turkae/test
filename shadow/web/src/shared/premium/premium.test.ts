import { describe, expect, it } from "vitest";
import { evaluatePremium, featureAvailable, NO_PREMIUM, PREMIUM_FEATURES } from "./premium";

const NOW = 1_800_000_000_000;
const ent = (o: Partial<{ active: boolean; expiresAtMs: number | null }> = {}) => ({ active: true, expiresAtMs: null, ...o });
const ev = (i: Partial<Parameters<typeof evaluatePremium>[0]>) => evaluatePremium({ userStatus: "active", entitlement: null, settings: null, nowMs: NOW, ...i });

describe("evaluatePremium (kurallardaki isPremium ile aynı mantık)", () => {
  it("hiçbir şey yoksa Premium değil", () => { expect(ev({})).toEqual(NO_PREMIUM); });
  it("aktif entitlement → Premium (kaynak entitlement); süresiz ve süresi gelecekte", () => {
    expect(ev({ entitlement: ent() })).toMatchObject({ active: true, source: "entitlement", expiresAtMs: null });
    expect(ev({ entitlement: ent({ expiresAtMs: NOW + 1 }) }).active).toBe(true);
  });
  it("süresi dolmuş veya active=false entitlement Premium vermez", () => {
    expect(ev({ entitlement: ent({ expiresAtMs: NOW - 1 }) }).active).toBe(false);
    expect(ev({ entitlement: ent({ expiresAtMs: NOW }) }).active).toBe(false);
    expect(ev({ entitlement: ent({ active: false }) }).active).toBe(false);
  });
  it("geliştirme modu yalnızca environment=development iken açar; production veya eksik alanda açmaz", () => {
    expect(ev({ settings: { premiumDevMode: true, environment: "development" } })).toMatchObject({ active: true, source: "dev_mode" });
    expect(ev({ settings: { premiumDevMode: true, environment: "production" } }).active).toBe(false);
    expect(ev({ settings: { premiumDevMode: true } }).active).toBe(false);
    expect(ev({ settings: { premiumDevMode: false, environment: "development" } }).active).toBe(false);
    expect(ev({ settings: { environment: "development" } }).active).toBe(false);
  });
  it("entitlement dev modundan önceliklidir", () => {
    expect(ev({ entitlement: ent(), settings: { premiumDevMode: true, environment: "development" } }).source).toBe("entitlement");
  });
  it("aktif olmayan hesap (donmuş/askıda/yasaklı/silinmiş) Premium DEĞİLDİR, entitlement olsa bile", () => {
    for (const s of ["frozen", "suspended", "banned", "deleted"] as const)
      expect(ev({ userStatus: s, entitlement: ent(), settings: { premiumDevMode: true, environment: "development" } }).active).toBe(false);
  });
  it("özellik kataloğu: Premium'a bağlı altı özellik, hepsi aktif durumla açılır", () => {
    expect(PREMIUM_FEATURES.map((f) => f.id).sort()).toEqual(["inboxFilters", "premiumGames", "premiumPacks", "senderHints", "themes", "visitors"]);
    for (const f of PREMIUM_FEATURES) { expect(featureAvailable(f.id, NO_PREMIUM)).toBe(false); expect(featureAvailable(f.id, ev({ entitlement: ent() }))).toBe(true); }
  });
});
