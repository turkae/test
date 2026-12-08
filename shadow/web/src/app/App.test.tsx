import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { App } from "./App";
import { LocaleProvider } from "../shared/i18n/useLocale";

const renderAt = (path: string) => render(<LocaleProvider><MemoryRouter initialEntries={[path]}><App /></MemoryRouter></LocaleProvider>);

// Test ortamında Firebase yapılandırması YOKTUR: hiçbir Firebase çağrısı yapılmamalı, durum açıkça gösterilmeli.
describe("kullanıcı uygulaması (Firebase yapılandırılmamış)", () => {
  it("açılış ekranı marka, 'Başlat!' ve giriş bağlantısını gösterir; teknik yapılandırma notu YOKTUR", () => {
    renderAt("/");
    expect(screen.getByRole("heading", { level: 1, name: "SHADOW" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Başlat!" })).toHaveAttribute("href", "/app/register");
    expect(screen.getByRole("link", { name: "Zaten hesabım var" })).toHaveAttribute("href", "/app/login");
    expect(screen.queryByText(/Firebase yapılandırması bulundu/)).toBeNull();
  });
  it("giriş ve kayıt sayfaları form yerine 'yapılandırılmadı' bildirimi gösterir", () => {
    for (const path of ["/app/login", "/app/register"]) {
      const { unmount } = renderAt(path);
      expect(screen.getByRole("heading", { name: "Firebase yapılandırılmadı" })).toBeInTheDocument();
      expect(screen.queryByLabelText("Şifre")).toBeNull();
      unmount();
    }
  });
  it("genel profil yolu yapılandırma yokken bunu söyler ve mesaj gönderme sunmaz", () => {
    renderAt("/ornek");
    expect(screen.getByText("@ornek")).toBeInTheDocument();
    expect(screen.queryByRole("textbox")).toBeNull();
  });
  it("korumalı sayfalar oturum yokken profil verisi göstermez", () => {
    renderAt("/app/me");
    expect(screen.queryByTestId("profile-link")).toBeNull();
  });
  it("gizlilik bildirimi taslak olarak işaretli", () => {
    renderAt("/app/privacy");
    expect(screen.getByRole("heading", { name: /TASLAK/ })).toBeInTheDocument();
  });
  it("dil değiştirilebilir (TR → EN)", async () => {
    renderAt("/app/privacy");
    (await screen.findByRole("button", { name: "Dil" })).click();
    expect(await screen.findByText("YOUR SECRETS. YOUR WORLD.")).toBeInTheDocument();
    (await screen.findByRole("button", { name: "Language" })).click();
  });
});
