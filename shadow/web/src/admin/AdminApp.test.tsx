import { act, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { resolve } from "node:path";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

let authCb: ((u: { uid: string } | null) => void) | null = null;
vi.mock("firebase/auth", async (orig) => ({ ...(await orig<typeof import("firebase/auth")>()), onAuthStateChanged: (_a: unknown, cb: (u: { uid: string } | null) => void) => { authCb = cb; return () => undefined; } }));
const svc = vi.hoisted(() => ({
  isAdminUid: vi.fn(), adminLogin: vi.fn(), adminLogout: vi.fn(async () => undefined), reauthenticate: vi.fn(),
  dashboardCounts: vi.fn(async () => ({ users: 7, messages: 3, flagged: 1, openReports: 2, unreviewedEvents: 0, premiumActive: 1 })),
  subscribeLiveFeed: vi.fn(() => () => undefined), getPublicSettings: vi.fn(async () => null),
  listMessages: vi.fn(async () => []), listReports: vi.fn(async () => []), moderateMessage: vi.fn(),
}));
vi.mock("./adminService", async (orig) => ({ ...(await orig<typeof import("./adminService")>()), ...svc }));

import { AdminApp } from "./AdminApp";
import { AdminError } from "./adminService";
import { ADMIN_MODULES } from "./modules";
import { useAdmin } from "./ui";

const deps = { auth: {} as never, db: {} as never };
const renderApp = (path = "/") => render(<MemoryRouter initialEntries={[path]}><AdminApp depsOverride={deps} /></MemoryRouter>);
const emit = async (u: { uid: string } | null) => { await act(async () => { authCb?.(u); }); };

beforeEach(() => { authCb = null; Object.values(svc).forEach((f) => f.mockClear()); svc.isAdminUid.mockReset(); });

describe("erişim kapısı", () => {
  it("Firebase yapılandırılmamışsa her yolda kilit ekranı: düğme/bağlantı/veri yok", () => {
    for (const path of ["/", "/users", "/dashboard", "/rastgele"]) {
      const { unmount } = render(<MemoryRouter initialEntries={[path]}><AdminApp /></MemoryRouter>);
      expect(screen.getByRole("alert")).toBeInTheDocument(); expect(screen.getByText("Erişim kapalı")).toBeInTheDocument();
      expect(screen.queryByRole("button")).toBeNull(); expect(screen.queryByRole("link")).toBeNull();
      unmount();
    }
  });
  it("oturum yokken yalnızca giriş formu görünür; menü ve modüller yok", async () => {
    renderApp("/users"); await emit(null);
    expect(screen.getByRole("form", { name: "Yönetici girişi" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation")).toBeNull(); expect(screen.queryByTestId("users")).toBeNull();
  });
  it("allowlist dışındaki hesap için panel HİÇ render edilmez ve oturum kapatılır", async () => {
    svc.isAdminUid.mockResolvedValue(false);
    renderApp("/users"); await emit({ uid: "x" });
    await waitFor(() => expect(screen.getByText(/yönetici listesinde değil/)).toBeInTheDocument());
    expect(svc.adminLogout).toHaveBeenCalled(); expect(screen.queryByRole("navigation")).toBeNull(); expect(screen.queryByTestId("users")).toBeNull();
  });
  it("admin için 5 bölüm menüde (14 modül alt sekmelerde); genel bakış sayımları gösterilir", async () => {
    svc.isAdminUid.mockResolvedValue(true);
    renderApp("/dashboard"); await emit({ uid: "a1" });
    await waitFor(() => expect(screen.getByTestId("dashboard")).toBeInTheDocument());
    expect(screen.getByRole("navigation", { name: "Yönetim bölümleri" }).querySelectorAll("a")).toHaveLength(5);
    await waitFor(() => expect(screen.getByTestId("stat-Kullanıcı")).toHaveTextContent("7"));
  });
  it("giriş hatası genel mesajla gösterilir", async () => {
    svc.adminLogin.mockRejectedValue(new AdminError("not-admin"));
    renderApp(); await emit(null);
    fireEvent.change(screen.getByLabelText("E-posta"), { target: { value: "a@b.dev" } }); fireEvent.change(screen.getByLabelText("Şifre"), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Giriş" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/yönetici listesinde değil/));
  });
});

describe("yeniden kimlik doğrulama koruyucusu", () => {
  it("need-reauth gelince şifre sorulur, doğrulanınca işlem BİR kez yeniden denenir", async () => {
    svc.isAdminUid.mockResolvedValue(true);
    let calls = 0;
    function Probe() { const { guard } = useAdmin(); return <button onClick={() => void guard(async () => { calls++; if (calls === 1) throw new AdminError("need-reauth"); return 1; })}>dene</button>; }
    const m = ADMIN_MODULES.find((x) => x.path === "dashboard")!; const orig = m.component;
    (m as { component: unknown }).component = Probe;
    try {
      renderApp("/dashboard"); await emit({ uid: "a1" });
      fireEvent.click(await screen.findByRole("button", { name: "dene" }));
      const pw = await screen.findByLabelText("Yeniden doğrulama şifresi");
      svc.reauthenticate.mockResolvedValue(undefined);
      fireEvent.change(pw, { target: { value: "Sifre12345" } }); fireEvent.click(screen.getByRole("button", { name: "Doğrula" }));
      await waitFor(() => expect(calls).toBe(2)); expect(svc.reauthenticate).toHaveBeenCalledWith(deps, "Sifre12345");
    } finally { (m as { component: unknown }).component = orig; }
  });
});

describe("modül kaydı ve ayrım", () => {
  it("14 modülün hepsi gerçek bileşene bağlıdır, yollar benzersizdir", () => {
    expect(ADMIN_MODULES).toHaveLength(14); expect(new Set(ADMIN_MODULES.map((m) => m.path)).size).toBe(14);
    ADMIN_MODULES.forEach((m) => expect(typeof m.component).toBe("function"));
  });
  it("kullanıcı uygulamasının kaynağında admin paneline bağlantı/içe aktarma YOKTUR", () => {
    const root = resolve(process.cwd(), "src/app");
    const files: string[] = [];
    const walk = (d: string) => readdirSync(d).forEach((n) => { const p = resolve(d, n); statSync(p).isDirectory() ? walk(p) : /\.(tsx?|css)$/.test(n) && !/\.test\./.test(n) && files.push(p); });
    walk(root);
    for (const f of files) { const s = readFileSync(f, "utf8"); expect(s, f).not.toMatch(/admin\.html|\.\.\/admin\/|["'`]\/admin["'`/]/i); }
  });
});
