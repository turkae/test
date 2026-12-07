import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import { AccountError } from "../../shared/auth/errors";
import type { Account } from "../../shared/domain/types";
import { AuthContext, type AuthState } from "../auth/AuthContext";
import { RegisterPage, LoginPage } from "./AuthPages";
import { MePage } from "./MePage";
import { SettingsPage } from "./SettingsPage";

const svc = vi.hoisted(() => ({
  registerWithEmail: vi.fn(), loginWithEmail: vi.fn(), deleteAccount: vi.fn(), unfreezeAccount: vi.fn(),
  completeRegistration: vi.fn(), requestPasswordReset: vi.fn(), changeUsername: vi.fn(), freezeAccount: vi.fn(), updateSettings: vi.fn(),
  updateProfile: vi.fn(), resendVerification: vi.fn(), refreshEmailVerified: vi.fn(), logout: vi.fn(),
}));
vi.mock("../../shared/auth/accountService", () => svc);

const ts = (ms = 0) => ({ toDate: () => new Date(ms), toMillis: () => ms }) as never;
const account = (o: { status?: string; premium?: boolean } = {}): Account => ({
  uid: "u1", premium: o.premium ?? false, premiumSource: o.premium ? "entitlement" : "none",
  user: { username: "Alice", usernameLower: "alice", createdAt: ts(), lastActiveAt: ts(), status: (o.status ?? "active") as never, locale: "tr", usernameChangedAt: null,
    settings: { notifyMessages: true, notifyGames: true, notifySystem: true, showAsVisitor: false } },
  profile: { displayName: "Alice A.", bio: "selam", avatarId: "a03", themeId: "t_default", createdAt: ts(), updatedAt: ts(),
    privacy: { acceptingMessages: true, trackVisits: true, allowReactions: true } },
});
const ctx = (over: Partial<AuthState> = {}): AuthState => ({ phase: "signedOut", user: null, account: null, deps: {} as never, refresh: vi.fn(async () => {}), ...over });
const mount = (ui: React.ReactNode, state: AuthState, path = "/") =>
  render(<AuthContext.Provider value={state}><MemoryRouter initialEntries={[path]}>{ui}</MemoryRouter></AuthContext.Provider>);

beforeEach(() => { Object.values(svc).forEach((f) => f.mockReset()); });

describe("kayıt formu", () => {
  const fill = () => {
    fireEvent.change(screen.getByLabelText("Kullanıcı adı"), { target: { value: "alice" } });
    fireEvent.change(screen.getByLabelText("Görünen ad"), { target: { value: "Alice" } });
    fireEvent.change(screen.getByLabelText("E-posta"), { target: { value: "a@b.co" } });
    fireEvent.change(screen.getByLabelText("Şifre"), { target: { value: "Sifre12345" } });
  };
  it("gizlilik rızası olmadan servis ÇAĞRILMAZ", async () => {
    mount(<RegisterPage />, ctx()); fill();
    fireEvent.click(screen.getByRole("button", { name: "Kayıt ol" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("gizlilik bildirimini kabul");
    expect(svc.registerWithEmail).not.toHaveBeenCalled();
  });
  it("rıza ile doğru verileri servise iletir", async () => {
    svc.registerWithEmail.mockResolvedValue({ uid: "u1", verificationSent: true });
    mount(<RegisterPage />, ctx()); fill();
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Kayıt ol" }));
    await waitFor(() => expect(svc.registerWithEmail).toHaveBeenCalledWith(expect.anything(), { email: "a@b.co", password: "Sifre12345", username: "alice", displayName: "Alice", locale: "tr", avatarId: "a01" }));
  });
  it("kullanıcı adı çakışması anlaşılır mesajla gösterilir", async () => {
    svc.registerWithEmail.mockRejectedValue(new AccountError("username-taken"));
    mount(<RegisterPage />, ctx()); fill();
    fireEvent.click(screen.getByRole("checkbox")); fireEvent.click(screen.getByRole("button", { name: "Kayıt ol" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Bu kullanıcı adı alınmış.");
  });
});

describe("giriş formu", () => {
  it("hatalı giriş genel mesaj gösterir (hesap varlığı sızmaz)", async () => {
    svc.loginWithEmail.mockRejectedValue(new AccountError("invalid-credentials"));
    mount(<LoginPage />, ctx());
    fireEvent.change(screen.getByLabelText("E-posta"), { target: { value: "a@b.co" } });
    fireEvent.change(screen.getByLabelText("Şifre"), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Giriş yap" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("E-posta veya şifre hatalı.");
  });
});

describe("profil ekranı", () => {
  it("kişisel bağlantı, görünen ad ve Premium durumu (salt okunur) gösterilir", () => {
    mount(<MePage />, ctx({ phase: "ready", account: account() }), "/app/me");
    expect(screen.getByText("Alice A.")).toBeInTheDocument();
    expect(screen.getByTestId("profile-link")).toHaveTextContent(/\/alice$/);
    expect(screen.getByText("Premium değil")).toBeInTheDocument();
    expect(screen.getByText(/yalnızca yönetici tarafından değiştirilebilir/)).toBeInTheDocument();
  });
  it("Premium hesapta rozet görünür", () => {
    mount(<MePage />, ctx({ phase: "ready", account: account({ premium: true }) }));
    expect(screen.getByText("Premium aktif")).toBeInTheDocument();
  });
  it("Premium olmayan kullanıcıda Premium temalar seçilemez", () => {
    mount(<MePage />, ctx({ phase: "ready", account: account() }));
    fireEvent.click(screen.getByRole("button", { name: "Profili düzenle" }));
    expect(screen.getByRole("radio", { name: /Aurora/ })).toBeDisabled();
    expect(screen.getByRole("radio", { name: /Gölge/ })).toBeEnabled();
  });
  it("Premium kullanıcı Premium temayı seçebilir", () => {
    mount(<MePage />, ctx({ phase: "ready", account: account({ premium: true }) }));
    fireEvent.click(screen.getByRole("button", { name: "Profili düzenle" }));
    expect(screen.getByRole("radio", { name: /Aurora/ })).toBeEnabled();
  });
  it("dondurulmuş hesapta yeniden etkinleştirme sunulur", async () => {
    svc.unfreezeAccount.mockResolvedValue(undefined);
    mount(<MePage />, ctx({ phase: "ready", account: account({ status: "frozen" }) }));
    fireEvent.click(screen.getByRole("button", { name: "Hesabı yeniden etkinleştir" }));
    await waitFor(() => expect(svc.unfreezeAccount).toHaveBeenCalled());
  });
  it("askıdaki/engelli hesapta kullanıcı kendini aktifleştirme düğmesi GÖRMEZ", () => {
    for (const status of ["suspended", "banned", "deleted"]) {
      const { unmount } = mount(<MePage />, ctx({ phase: "ready", account: account({ status }) }));
      expect(screen.queryByRole("button", { name: "Hesabı yeniden etkinleştir" })).toBeNull();
      expect(screen.queryByTestId("profile-link")).toBeNull();
      unmount();
    }
  });
  it("oturum yokken profil verisi gösterilmez", () => {
    mount(<MePage />, ctx({ phase: "signedOut" }));
    expect(screen.queryByTestId("profile-link")).toBeNull();
  });
});

describe("ayarlar ekranı", () => {
  it("hesap silme şifre girilmeden etkinleşmez ve yanlış şifre hatası gösterilir", async () => {
    svc.deleteAccount.mockRejectedValue(new AccountError("invalid-credentials"));
    mount(<SettingsPage />, ctx({ phase: "ready", account: account() }));
    const del = screen.getByRole("button", { name: "Hesabımı kalıcı olarak sil" });
    expect(del).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Onay için şifreni gir"), { target: { value: "yanlis" } });
    expect(del).toBeEnabled(); fireEvent.click(del);
    expect(await screen.findByRole("alert")).toHaveTextContent("E-posta veya şifre hatalı.");
    expect(svc.deleteAccount).toHaveBeenCalledWith(expect.anything(), "u1", "yanlis");
  });
  it("askıdaki hesapta ayar değiştirme ve silme denemesi devre dışıdır", () => {
    mount(<SettingsPage />, ctx({ phase: "ready", account: account({ status: "suspended" }) }));
    expect(screen.getByRole("button", { name: "Kullanıcı adını değiştir" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Hesabı dondur" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Hesabımı kalıcı olarak sil" })).toBeNull();
  });
  it("kullanıcı adı çakışması ve bekleme süresi mesajları gösterilir", async () => {
    svc.changeUsername.mockRejectedValueOnce(new AccountError("username-taken")).mockRejectedValueOnce(new AccountError("cooldown"));
    mount(<SettingsPage />, ctx({ phase: "ready", account: account() }));
    fireEvent.change(screen.getByLabelText("Kullanıcı adı"), { target: { value: "bob" } });
    fireEvent.click(screen.getByRole("button", { name: "Kullanıcı adını değiştir" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("alınmış");
    fireEvent.click(screen.getByRole("button", { name: "Kullanıcı adını değiştir" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("7 günde bir"));
  });
});
