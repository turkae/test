import { AVATAR_IDS, isPremiumTheme, normalizeUsername, THEMES, validateBio, validateDisplayName, validateEmail, validatePassword, validateUsername } from "./validators";

describe("validators", () => {
  it("geçerli kullanıcı adları", () => { for (const n of ["abc", "ali_veli", "User_123", "a".repeat(20)]) expect(validateUsername(n)).toBeNull(); });
  it("geçersiz biçim, boş ve rezerve adlar", () => {
    expect(validateUsername("")).toBe("empty"); expect(validateUsername("   ")).toBe("empty");
    for (const n of ["ab", "a".repeat(21), "bosluk var", "türkçe", "a-b", "a.b", "ali!"]) expect(validateUsername(n), n).toBe("format");
    for (const n of ["admin", "Admin", "SHADOW", "app", "login", "support"]) expect(validateUsername(n), n).toBe("reserved");
  });
  it("normalizasyon küçük harf + kırpma", () => { expect(normalizeUsername("  Ali_Veli ")).toBe("ali_veli"); });
  it("görünen ad, biyografi, e-posta, şifre sınırları", () => {
    expect(validateDisplayName("  ")).toBe(false); expect(validateDisplayName("A")).toBe(true); expect(validateDisplayName("x".repeat(41))).toBe(false);
    expect(validateBio("x".repeat(160))).toBe(true); expect(validateBio("x".repeat(161))).toBe(false);
    expect(validateEmail("a@b.co")).toBe(true); expect(validateEmail("a@b")).toBe(false); expect(validateEmail("a b@c.de")).toBe(false);
    expect(validatePassword("12345678")).toBe(true); expect(validatePassword("1234567")).toBe(false);
  });
  it("24 hazır avatar ve tema tanımları tutarlı", () => {
    expect(AVATAR_IDS).toHaveLength(24); expect(AVATAR_IDS.every((a) => /^a[0-9]{2}$/.test(a))).toBe(true);
    expect(THEMES.every((t) => t.premium === isPremiumTheme(t.id))).toBe(true);
    expect(THEMES.filter((t) => !t.premium).length).toBeGreaterThanOrEqual(3);
  });
});
