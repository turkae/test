import { describe, expect, it } from "vitest";
import { fold } from "./Palette";

describe("palet arama katlaması", () => {
  it("Türkçe ı/İ/ş farkını yok sayar", () => {
    expect(fold("IP & Cihaz İzleme")).toBe("ip & cihaz izleme");
    expect(fold("Şikâyet")).toContain("sikayet");
    expect(fold("Kullanıcı")).toBe("kullanici");
  });
});
