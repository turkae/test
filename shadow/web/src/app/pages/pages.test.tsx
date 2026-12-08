import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { vi } from "vitest";
import { AccountError } from "../../shared/auth/errors";
import type { Account } from "../../shared/domain/types";
import { AuthContext, type AuthState } from "../auth/AuthContext";
import { RegisterPage, LoginPage } from "./AuthPages";
import { MePage } from "./MePage";
import { ProfilePage } from "./ProfilePage";
import { SettingsPage } from "./SettingsPage";

vi.mock("../../shared/messages/messageService", () => ({ listBlocked: vi.fn(async () => []), unblockById: vi.fn() }));
const svc = vi.hoisted(() => ({
  quickRegister: vi.fn(), loginWithIdentifier: vi.fn(), isSynthEmail: vi.fn(() => false), deleteAccount: vi.fn(), unfreezeAccount: vi.fn(),
  completeRegistration: vi.fn(), requestPasswordReset: vi.fn(), changeUsername: vi.fn(), freezeAccount: vi.fn(), updateSettings: vi.fn(),
  isUsernameTaken: vi.fn(async () => false), isEmailTaken: vi.fn(async () => false), updateProfile: vi.fn(), resendVerification: vi.fn(), refreshEmailVerified: vi.fn(), logout: vi.fn(),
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

beforeEach(() => { Object.values(svc).forEach((f) => f.mockReset()); svc.isUsernameTaken.mockResolvedValue(false); svc.isEmailTaken.mockResolvedValue(false); svc.quickRegister.mockResolvedValue({ uid: "u1", verificationSent: false }); });

describe("kayıt sihirbazı (platform → kullanıcı adı → e-posta → avatar)", () => {
  const next = () => fireEvent.click(screen.getByRole("button", { name: /Devam etmek|Hesabı oluştur/ }));
  const ready = () => waitFor(() => expect(screen.getByRole("button", { name: /Devam etmek|Hesabı oluştur/ })).toBeEnabled());
  const toAvatar = async () => {
    next();                                                                                       // platform → kullanıcı adı
    fireEvent.change(screen.getByLabelText("Kullanıcı adı"), { target: { value: "alice" } }); await ready(); next();
    fireEvent.change(screen.getByLabelText("E-posta"), { target: { value: "alice@mail.com" } }); await ready(); next();   // e-posta adımı
  };
  it("ilk adım platform seçimidir; e-posta alanı hiçbir adımda YOKTUR", () => {
    mount(<RegisterPage />, ctx());
    expect(screen.getByRole("radiogroup", { name: /nerede kullanmak/ })).toBeInTheDocument();
    expect(screen.getAllByRole("radio").length).toBe(4);
    next();
    expect(screen.getByLabelText("Kullanıcı adı")).toBeInTheDocument();
    expect(screen.queryByLabelText("E-posta")).toBeNull();
  });
  it("geçersiz kullanıcı adında devam edilemez", () => {
    mount(<RegisterPage />, ctx()); next();
    fireEvent.change(screen.getByLabelText("Kullanıcı adı"), { target: { value: "a!" } });
    expect(screen.getByRole("button", { name: "Devam etmek" })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent("3–20 karakter");
  });
  it("şifre/onay kutusu yoktur; hesap e-posta adımında kurtarma koduyla oluşturulur, sonra avatar seçilir", async () => {
    mount(<RegisterPage />, ctx()); await toAvatar(); await screen.findAllByRole("radio", { name: /avatar/ });
    expect(screen.queryByLabelText("Şifre")).not.toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(svc.quickRegister).toHaveBeenCalledWith(expect.anything(), { username: "alice", email: "alice@mail.com", password: expect.stringMatching(/^[a-z2-9-]{23}$/), avatarId: "a01", locale: "tr" });
    expect(screen.queryByRole("button", { name: "Geri" })).toBeNull();     // hesap oluştu: geri dönülmez
  });
  it("avatar seçilince profil güncellenir", async () => {
    svc.updateProfile.mockResolvedValue(undefined);
    mount(<RegisterPage />, ctx()); await toAvatar(); await screen.findAllByRole("radio", { name: /avatar/ });
    fireEvent.click(screen.getByRole("radio", { name: /avatar a05/ }));
    next();
    await waitFor(() => expect(svc.updateProfile).toHaveBeenCalledWith(expect.anything(), "u1", { avatarId: "a05" }));
  });
  it("'geç' avatarı değiştirmeden bitirir", async () => {
    mount(<RegisterPage />, ctx()); await toAvatar();
    fireEvent.click(await screen.findByRole("button", { name: "geç" }));
    expect(svc.updateProfile).not.toHaveBeenCalled();
  });
  it("e-posta geçersizken devam edilemez; kayıtlıysa (Auth reddeder) e-posta adımında KALINIR ve avatara geçilmez", async () => {
    mount(<RegisterPage />, ctx()); next();
    fireEvent.change(screen.getByLabelText("Kullanıcı adı"), { target: { value: "alice" } }); await ready(); next();
    fireEvent.change(screen.getByLabelText("E-posta"), { target: { value: "gecersiz" } });
    expect(screen.getByRole("button", { name: "Devam etmek" })).toBeDisabled();
    svc.quickRegister.mockRejectedValue(new AccountError("email-in-use"));
    fireEvent.change(screen.getByLabelText("E-posta"), { target: { value: "a@b.co" } }); await ready(); next();
    expect(await screen.findByRole("alert")).toHaveTextContent("Bu e-posta zaten kayıtlı.");
    expect(screen.getByLabelText("E-posta")).toBeInTheDocument();
    expect(screen.queryByRole("radio", { name: /avatar/ })).toBeNull();
  });
  it("kullanıcı adı alınmışsa yazarken hemen uyarır ve ilerletmez", async () => {
    svc.isUsernameTaken.mockResolvedValue(true);
    mount(<RegisterPage />, ctx()); next();
    fireEvent.change(screen.getByLabelText("Kullanıcı adı"), { target: { value: "alice" } });
    expect(await screen.findByTestId("username-taken")).toHaveTextContent("zaten alınmış");
    expect(screen.getByRole("button", { name: "Devam etmek" })).toBeDisabled();
  });
  it("e-posta kayıtlıysa yazarken hemen uyarır ve ilerletmez", async () => {
    mount(<RegisterPage />, ctx()); next();
    fireEvent.change(screen.getByLabelText("Kullanıcı adı"), { target: { value: "alice" } }); await ready(); next();
    svc.isEmailTaken.mockResolvedValue(true);
    fireEvent.change(screen.getByLabelText("E-posta"), { target: { value: "var@mail.com" } });
    expect(await screen.findByTestId("email-taken")).toHaveTextContent("zaten kayıtlı");
    expect(screen.getByRole("button", { name: "Devam etmek" })).toBeDisabled();
  });
  it("kullanıcı adı çakışması anlaşılır mesajla gösterilir ve kullanıcı adı adımına dönülür", async () => {
    svc.quickRegister.mockRejectedValue(new AccountError("username-taken"));
    mount(<RegisterPage />, ctx()); await toAvatar();
    expect(await screen.findByRole("alert")).toHaveTextContent("Bu kullanıcı adı alınmış.");
    expect(screen.getByLabelText("Kullanıcı adı")).toBeInTheDocument();
  });
});

describe("giriş formu", () => {
  it("hatalı giriş genel mesaj gösterir (hesap varlığı sızmaz)", async () => {
    svc.loginWithIdentifier.mockRejectedValue(new AccountError("invalid-credentials"));
    mount(<LoginPage />, ctx());
    fireEvent.change(screen.getByLabelText("Kullanıcı adı veya e-posta"), { target: { value: "alice" } });
    fireEvent.change(screen.getByLabelText("Şifre / kurtarma kodu"), { target: { value: "x" } });
    fireEvent.click(screen.getByRole("button", { name: "Giriş yap" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Kullanıcı adı (e-posta) veya şifre hatalı.");
  });
});

describe("ayarlar: NGL gruplu liste", () => {
  it("gruplar ve satırlar görünür; bağlantıyı duraklatma profili günceller", async () => {
    svc.updateProfile.mockResolvedValue(undefined);
    mount(<SettingsPage />, ctx({ phase: "ready", account: account() }));
    for (const x of ["Tercihler", "Güvenlik kontrolleri", "Daha fazla", "Gizli kelimeler", "Engellenmiş kullanıcılar", "Gelişmiş mesaj filtreleme", "Yardıma ihtiyacım var", "Güvenlik kaynakları", "Açık kaynak lisansları"]) expect(screen.getByText(x)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("switch", { name: "Bağlantımı duraklat" }));
    await waitFor(() => expect(svc.updateProfile).toHaveBeenCalledWith(expect.anything(), "u1", { privacy: { acceptingMessages: false, trackVisits: true, allowReactions: true } }));
  });
  it("gizli kelime eklenir ve çıkarılır", () => {
    localStorage.clear();
    mount(<SettingsPage />, ctx({ phase: "ready", account: account() }));
    fireEvent.click(screen.getByTestId("row-words"));
    fireEvent.change(screen.getByLabelText("Gizlenecek kelime"), { target: { value: "reklam" } });
    fireEvent.click(screen.getByRole("button", { name: "Ekle" }));
    expect(screen.getByTestId("hidden-words")).toHaveTextContent("reklam");
    fireEvent.click(screen.getByRole("button", { name: "reklam ✕" }));
    expect(screen.getByTestId("hidden-words")).not.toHaveTextContent("reklam");
  });
  it("Komuta Merkezi kartı yalnızca admin hesabında görünür", () => {
    const { unmount } = mount(<SettingsPage />, ctx({ phase: "ready", account: account() }));
    expect(screen.queryByTestId("open-admin-settings")).toBeNull(); unmount();
    mount(<SettingsPage />, ctx({ phase: "ready", account: { ...account(), premiumSource: "admin" as const } }));
    expect(screen.getByTestId("open-admin-settings")).toBeInTheDocument();
  });
});

describe("süper admin kısayolu", () => {
  const openMenu = () => fireEvent.click(screen.getByRole("button", { name: /Daha fazla|More|Menü/i }));
  it("yalnızca admin_allowlist hesabında ayarlar menüsünde Komuta Merkezi bağlantısı görünür", () => {
    const adm = { ...account(), premiumSource: "admin" as const };
    const { unmount } = mount(<MePage />, ctx({ phase: "ready", account: adm }), "/app/me");
    openMenu();
    expect(screen.getByTestId("open-admin")).toHaveAttribute("href", expect.stringMatching(/^https:\/\/.+\.web\.app$|^https?:\/\//));
    unmount();
    mount(<MePage />, ctx({ phase: "ready", account: account() }), "/app/me");
    openMenu();
    expect(screen.queryByTestId("open-admin")).toBeNull();
  });
});

describe("paylaş ekranı (ana ekran)", () => {
  it("kartlar kaydırmalı listede; ilk kart kullanıcının sorusu, Premium kartlar Premium değilken kilitli", () => {
    mount(<MePage />, ctx({ phase: "ready", account: account() }), "/app/me");
    expect(screen.getAllByTestId("question-card")).toHaveLength(9);
    expect(screen.getAllByText("🔒 PRO")).toHaveLength(3);
    expect(screen.getAllByTestId("card-prompt")[0]).toHaveTextContent("bana anonim olarak mesajlar gönder!");
    expect(screen.getByTestId("profile-link")).toHaveTextContent(/\/U\/ALICE$/);
    expect(screen.getByRole("link", { name: "paylaş" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "mesajla" })).toBeInTheDocument();
  });
  it("Premium hesapta kartların kilidi yoktur", () => {
    mount(<MePage />, ctx({ phase: "ready", account: account({ premium: true }) }));
    expect(screen.queryByText("🔒 PRO")).toBeNull();
  });
  it("zar her dokunuşta sıradaki hazır soruyu karta yazar ve kaydeder", async () => {
    svc.updateProfile.mockResolvedValue(undefined);
    mount(<MePage />, ctx({ phase: "ready", account: account() }));
    fireEvent.click(screen.getByTestId("roll-prompt"));
    await waitFor(() => expect(svc.updateProfile).toHaveBeenCalledWith(expect.anything(), "u1", { prompt: expect.any(String) }));
    const first = (svc.updateProfile.mock.calls.at(-1)![2] as { prompt: string }).prompt;
    expect(first.length).toBeGreaterThan(5);
  });
  it("Aa kartın üzerinde yazmayı açar; hazır soru paneli YOKTUR; bitince kaydeder", async () => {
    svc.updateProfile.mockResolvedValue(undefined);
    mount(<MePage />, ctx({ phase: "ready", account: account() }));
    fireEvent.click(screen.getByTestId("edit-text"));
    expect(screen.queryByTestId("dice")).toBeNull();
    const ed = screen.getByTestId("card-prompt-edit");
    fireEvent.change(ed, { target: { value: "bana bir sır ver" } });
    fireEvent.click(screen.getByTestId("edit-text"));
    await waitFor(() => expect(svc.updateProfile).toHaveBeenCalledWith(expect.anything(), "u1", { prompt: "bana bir sır ver" }));
  });
  it("🎨 her dokunuşta sıradaki temayı uygular (Premium kilitliler atlanır)", async () => {
    svc.updateProfile.mockResolvedValue(undefined);
    mount(<MePage />, ctx({ phase: "ready", account: account() }));
    expect(document.documentElement.dataset["tint"]).toBeUndefined();   // varsayılan tema ekranı boyamaz
    expect(screen.queryByTestId("theme-reset")).toBeNull();            // varsayılan temada sıfırla yok
    fireEvent.click(screen.getByTestId("edit-card"));
    await waitFor(() => expect(svc.updateProfile).toHaveBeenCalledWith(expect.anything(), "u1", { themeId: "t_pub" }));
  });
  it("son ücretsiz temadan sonra başa döner; Premium hesapta p_ temalar da döngüdedir", async () => {
    svc.updateProfile.mockResolvedValue(undefined);
    const a = account(); a.profile!.themeId = "t_neon";
    const { unmount } = mount(<MePage />, ctx({ phase: "ready", account: a }));
    fireEvent.click(screen.getByTestId("edit-card"));
    await waitFor(() => expect(svc.updateProfile).toHaveBeenLastCalledWith(expect.anything(), "u1", { themeId: "t_default" }));
    unmount();
    const b = account({ premium: true }); b.profile!.themeId = "t_neon";
    mount(<MePage />, ctx({ phase: "ready", account: b }));
    fireEvent.click(screen.getByTestId("edit-card"));
    await waitFor(() => expect(svc.updateProfile).toHaveBeenLastCalledWith(expect.anything(), "u1", { themeId: "p_zilla" }));
  });
  it("varsayılan olmayan temada büyük başlık YOK ve sıfırla varsayılana döner", async () => {
    svc.updateProfile.mockResolvedValue(undefined);
    const a = account(); a.profile!.themeId = "t_pub";
    mount(<MePage />, ctx({ phase: "ready", account: a }));
    expect(screen.queryByTestId("theme-mark")).toBeNull();
    fireEvent.click(screen.getByTestId("theme-reset"));
    await waitFor(() => expect(svc.updateProfile).toHaveBeenCalledWith(expect.anything(), "u1", { themeId: "t_default" }));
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

describe("profil ekranı", () => {
  it("kullanıcı adı, kişisel bağlantı, istatistikler ve ilerleme gösterilir", () => {
    mount(<ProfilePage />, ctx({ phase: "ready", account: account() }), "/app/profile");
    expect(screen.getByTestId("profile-name")).toHaveTextContent("@Alice");
    expect(screen.getByTestId("profile-link")).toHaveTextContent(/\/u\/alice$/);
    expect(screen.getByTestId("stat-messages")).toHaveTextContent("0");
    expect(screen.getByTestId("progress-pct")).toHaveTextContent("0%");
    expect(screen.getByTestId("task-reply")).toBeDisabled();                  // ilk mesaj gelene kadar kilitli
  });
  it("Premium hesapta rozet görünür", () => {
    mount(<ProfilePage />, ctx({ phase: "ready", account: account({ premium: true }) }));
    expect(screen.getByText("Premium aktif")).toBeInTheDocument();
  });
  it("Premium olmayan kullanıcıda Premium temalar seçilemez", () => {
    mount(<ProfilePage />, ctx({ phase: "ready", account: account() }));
    fireEvent.click(screen.getByRole("button", { name: "Profili düzenle" }));
    expect(screen.getByRole("radio", { name: /Aurora/ })).toBeDisabled();
    expect(screen.getByRole("radio", { name: /Klasik/ })).toBeEnabled();
  });
  it("Premium kullanıcı Premium temayı seçebilir", () => {
    mount(<ProfilePage />, ctx({ phase: "ready", account: account({ premium: true }) }));
    fireEvent.click(screen.getByRole("button", { name: "Profili düzenle" }));
    expect(screen.getByRole("radio", { name: /Aurora/ })).toBeEnabled();
  });
});

describe("ayarlar ekranı", () => {
  it("hesap silme şifre girilmeden etkinleşmez ve yanlış şifre hatası gösterilir", async () => {
    svc.deleteAccount.mockRejectedValue(new AccountError("invalid-credentials"));
    mount(<SettingsPage />, ctx({ phase: "ready", account: account() }));
    fireEvent.click(screen.getByTestId("row-delete"));
    const del = screen.getByRole("button", { name: "Hesabımı kalıcı olarak sil" });
    expect(del).toBeDisabled();
    fireEvent.change(screen.getByLabelText("Onay için şifreni gir"), { target: { value: "yanlis" } });
    expect(del).toBeEnabled(); fireEvent.click(del);
    expect(await screen.findByRole("alert")).toHaveTextContent("Kullanıcı adı (e-posta) veya şifre hatalı.");
    expect(svc.deleteAccount).toHaveBeenCalledWith(expect.anything(), "u1", "yanlis");
  });
  it("askıdaki hesapta ayar değiştirme ve silme denemesi devre dışıdır", () => {
    mount(<SettingsPage />, ctx({ phase: "ready", account: account({ status: "suspended" }) }));
    fireEvent.click(screen.getByTestId("row-username"));
    expect(screen.getByRole("button", { name: "Kullanıcı adını değiştir" })).toBeDisabled();
    fireEvent.click(screen.getByTestId("row-freeze"));
    expect(screen.getByRole("button", { name: "Hesabı dondur" })).toBeDisabled();
    expect(screen.queryByTestId("row-delete")).toBeNull();
  });
  it("kullanıcı adı çakışması ve bekleme süresi mesajları gösterilir", async () => {
    svc.changeUsername.mockRejectedValueOnce(new AccountError("username-taken")).mockRejectedValueOnce(new AccountError("cooldown"));
    mount(<SettingsPage />, ctx({ phase: "ready", account: account() }));
    fireEvent.click(screen.getByTestId("row-username"));
    fireEvent.change(screen.getByLabelText("Kullanıcı adı"), { target: { value: "bob" } });
    fireEvent.click(screen.getByRole("button", { name: "Kullanıcı adını değiştir" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("alınmış");
    fireEvent.click(screen.getByRole("button", { name: "Kullanıcı adını değiştir" }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("7 günde bir"));
  });
});

