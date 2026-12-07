import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import type { Account } from "../../shared/domain/types";
import { AuthContext, type AuthState } from "../auth/AuthContext";
import { PremiumPage } from "./PremiumPage";

const ts = (ms = 0) => ({ toDate: () => new Date(ms), toMillis: () => ms }) as never;
const acc = (premium: boolean, premiumSource: Account["premiumSource"]): Account => ({
  uid: "u1", premium, premiumSource,
  user: { username: "A", usernameLower: "a", createdAt: ts(), lastActiveAt: ts(), status: "active", locale: "tr", usernameChangedAt: null, settings: { notifyMessages: true, notifyGames: true, notifySystem: true, showAsVisitor: false } },
  profile: null,
});
const mount = (a: Account) => render(
  <AuthContext.Provider value={{ phase: "ready", user: null, account: a, deps: {} as never, refresh: vi.fn(async () => {}) } as AuthState}>
    <MemoryRouter><PremiumPage /></MemoryRouter>
  </AuthContext.Provider>);

describe("Premium Özellikler ekranı", () => {
  it("Premium değilken altı özellik kilitli; ödeme düğmesi YOK; nasıl edinilir bilgisi var", () => {
    mount(acc(false, "none"));
    expect(screen.getByTestId("premium-status").textContent).toContain("Premium değil");
    for (const id of ["visitors", "senderHints", "themes", "inboxFilters", "premiumGames", "premiumPacks"]) expect(screen.getByTestId(`feature-${id}`).textContent).toContain("Premium gerekir");
    expect(screen.queryByRole("button")).toBeNull();                                  // satın alma/yükseltme düğmesi yok
    expect(screen.getByText(/ödeme ile alınamaz/)).toBeTruthy();
    expect(screen.getByText(/ödeme sistemi yoktur/)).toBeTruthy();
  });
  it("entitlement ile açık: özellikler 'Açık'; yönetici notu", () => {
    mount(acc(true, "entitlement"));
    expect(screen.getByTestId("feature-visitors").textContent).toContain("Açık");
    expect(screen.getByText(/yönetici tarafından tanımlandı/)).toBeTruthy();
  });
  it("geliştirme modu ile açıksa bunu açıkça söyler (üretimde yetki vermez)", () => {
    mount(acc(true, "dev_mode"));
    expect(screen.getByText(/GELİŞTİRME MODU/)).toBeTruthy();
    expect(screen.getByText(/üretimde bu mod yetki vermez/)).toBeTruthy();
  });
});
