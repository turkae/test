import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { AdminApp } from "./AdminApp";
import { ADMIN_MODULES } from "./modules";

describe("super admin", () => {
  it("kimlik doğrulama yokken her yolda kilit ekranı gösterilir", () => {
    for (const path of ["/", "/users", "/dashboard", "/rastgele"]) {
      const { unmount } = render(<MemoryRouter initialEntries={[path]}><AdminApp /></MemoryRouter>);
      expect(screen.getByRole("alert")).toBeInTheDocument();
      expect(screen.getByText("Erişim kapalı")).toBeInTheDocument();
      unmount();
    }
  });
  it("kilit ekranı yönetim verisi veya eylem düğmesi içermez", () => {
    render(<MemoryRouter><AdminApp /></MemoryRouter>);
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("link")).toBeNull();
  });
  it("12 modülün tamamı planlanmıştır", () => {
    expect(ADMIN_MODULES).toHaveLength(12);
    expect(new Set(ADMIN_MODULES.map((m) => m.path)).size).toBe(12);
  });
});
