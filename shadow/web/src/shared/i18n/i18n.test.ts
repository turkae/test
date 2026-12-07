import { catalogsForTest, getLocale, setLocale, t } from "./index";

describe("i18n", () => {
  it("TR ve EN katalogları aynı anahtarlara sahip", () => {
    expect(Object.keys(catalogsForTest.en).sort()).toEqual(Object.keys(catalogsForTest.tr).sort());
  });
  it("hiçbir çeviri boş değil", () => {
    for (const locale of ["tr", "en"] as const)
      for (const [k, v] of Object.entries(catalogsForTest[locale])) expect(v.trim(), `${locale}:${k}`).not.toBe("");
  });
  it("varsayılan dil Türkçe ve dil değişebiliyor", () => {
    expect(getLocale()).toBe("tr");
    expect(t("brand.slogan")).toBe("SIRLARIN. DÜNYAN.");
    setLocale("en");
    expect(t("brand.slogan")).toBe("YOUR SECRETS. YOUR WORLD.");
    setLocale("tr");
  });
});
