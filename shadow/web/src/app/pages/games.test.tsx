import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { vi } from "vitest";
import type { Account } from "../../shared/domain/types";
import { mergeShowcase } from "../../shared/games/catalog";
import { GameError } from "../../shared/games/errors";
import { AuthContext, type AuthState } from "../auth/AuthContext";
import { GamesPage } from "./GamesPage";
import { GuestGamePage } from "./GuestGamePage";

vi.mock("../../shared/firebase/config", () => ({ isFirebaseConfigured: () => true }));
vi.mock("../../shared/firebase/client", () => ({ getSenderAuth: () => ({}), getSenderDb: () => ({}) }));
const svc = vi.hoisted(() => ({
  loadShowcase: vi.fn(), loadPackQuestions: vi.fn(), createSession: vi.fn(), subscribeMySessions: vi.fn(), subscribeAnswers: vi.fn(),
  closeSession: vi.fn(), deleteSession: vi.fn(), deleteAnswer: vi.fn(), lookupSession: vi.fn(), submitAnswer: vi.fn(), PROMPT_MAX: 200, ANSWER_MAX: 300,
}));
vi.mock("../../shared/games/gameService", () => svc);
const card = vi.hoisted(() => ({ renderStoryCard: vi.fn(), shareOrDownload: vi.fn() }));
vi.mock("../../shared/share/storyCard", () => card);

const ts = (ms = 0) => ({ toDate: () => new Date(ms), toMillis: () => ms }) as never;
const account = (premium: boolean): Account => ({
  uid: "u1", premium, premiumSource: premium ? "entitlement" : "none",
  user: { username: "Alice", usernameLower: "alice", createdAt: ts(), lastActiveAt: ts(), status: "active", locale: "tr", usernameChangedAt: null, settings: { notifyMessages: true, notifyGames: true, notifySystem: true, showAsVisitor: false } },
  profile: { displayName: "Alice A.", bio: "", avatarId: "a01", themeId: "t_default", createdAt: ts(), updatedAt: ts(), privacy: { acceptingMessages: true, trackVisits: true, allowReactions: true } },
});
const ctx = (a: Account): AuthState => ({ phase: "ready", user: null, account: a, deps: {} as never, refresh: vi.fn(async () => {}) });

beforeEach(() => { Object.values(svc).forEach((f) => typeof f === "function" && "mockReset" in f && (f as ReturnType<typeof vi.fn>).mockReset()); card.renderStoryCard.mockReset(); card.shareOrDownload.mockReset(); });

function mountHub(premium: boolean, sessions: unknown[] = [], answers: unknown[] = []) {
  svc.loadShowcase.mockImplementation(async (_d: unknown, p: boolean) => mergeShowcase([], p));
  svc.subscribeMySessions.mockImplementation((_d: unknown, _u: string, ok: (s: unknown[]) => void) => { ok(sessions); return () => {}; });
  svc.subscribeAnswers.mockImplementation((_d: unknown, _s: string, ok: (a: unknown[]) => void) => { ok(answers); return () => {}; });
  return render(<AuthContext.Provider value={ctx(account(premium))}><MemoryRouter><Routes><Route path="/" element={<GamesPage />} /><Route path="/app/premium" element={<p>PREMIUM-EKRANI</p>} /></Routes></MemoryRouter></AuthContext.Provider>);
}

describe("Oyun Merkezi vitrini", () => {
  it("Premium olmayan: 5 ücretsiz oyun açık, 2 Premium paket kilit rozetiyle görünür ve tıklanınca Premium ekranına gider", async () => {
    mountHub(false);
    await screen.findByTestId("game-truth_or_dare");
    for (const id of ["truth_or_dare", "know_me", "confessions", "flags", "first_impression"]) expect(screen.queryByTestId(`lock-badge-${id}`)).toBeNull();
    for (const id of ["vip_deep", "vip_fun"]) expect(screen.getByTestId(`lock-badge-${id}`).textContent).toContain("Premium gerekir");
    expect(screen.getByTestId("game-vip_deep").textContent).toContain("VIP Derin Sorular");          // vitrin: başlık + açıklama görünür
    fireEvent.click(screen.getByTestId("game-vip_deep").querySelector("a")!);
    expect(await screen.findByText("PREMIUM-EKRANI")).toBeTruthy();
    expect(svc.loadPackQuestions).not.toHaveBeenCalled();                                              // kilitli içerik hiç istenmedi
  });
  it("Premium: kilit rozeti yok; paket seçilince sorular yüklenir ve oturum istemle başlar", async () => {
    svc.loadPackQuestions.mockResolvedValue(["Gizli soru bir", "Gizli soru iki"]);
    svc.createSession.mockResolvedValue({ id: "sess1", gameId: "vip_deep", prompt: "Gizli soru bir", status: "open", createdAt: new Date() });
    mountHub(true);
    await screen.findByTestId("game-vip_deep");
    expect(screen.queryByTestId("lock-badge-vip_deep")).toBeNull();
    fireEvent.click(screen.getByTestId("game-vip_deep").querySelector("button")!);
    await screen.findByTestId("starter");
    await waitFor(() => expect(svc.loadPackQuestions).toHaveBeenCalledWith(expect.anything(), "vip_deep", "tr"));
    fireEvent.change(screen.getByLabelText(/Kendi istemin/), { target: { value: "Gizli soru bir" } });
    fireEvent.click(screen.getByRole("button", { name: "Oyunu başlat" }));
    await waitFor(() => expect(svc.createSession).toHaveBeenCalledWith(expect.anything(), "u1", { gameId: "vip_deep", prompt: "Gizli soru bir" }));
  });
  it("ücretsiz oyunda zar yerleşik istemlerden seçer; paket kilitliyse (kural reddi) bilgi gösterilir, soru yoktur", async () => {
    svc.loadPackQuestions.mockRejectedValue(new GameError("locked"));
    mountHub(true);
    await screen.findByTestId("game-know_me");
    fireEvent.click(screen.getByTestId("game-know_me").querySelector("button")!);
    await screen.findByTestId("starter");
    fireEvent.click(screen.getByRole("button", { name: /Rastgele/ }));
    expect((screen.getByLabelText(/Kendi istemin/) as HTMLTextAreaElement).value.length).toBeGreaterThan(5);
    fireEvent.click(screen.getByTestId("game-vip_fun").querySelector("button")!);
    await screen.findByText("Bu paketin soruları Premium gerektirir.");
    expect(screen.getByRole("button", { name: /Rastgele/ })).toHaveProperty("disabled", true);
  });
});

describe("oturum paneli", () => {
  const sess = { id: "s1", gameId: "flags", prompt: "Bende gördüğün bayrak?", status: "open" as const, createdAt: new Date() };
  it("bağlantı, yanıtlar (seçim rozetiyle), kart oluşturma; yanıt/ oturum silme onay ister; konuk kimliği DOM'da yok", async () => {
    card.renderStoryCard.mockResolvedValue(new Blob(["x"])); card.shareOrDownload.mockResolvedValue("downloaded");
    svc.deleteAnswer.mockResolvedValue(undefined);
    mountHub(false, [sess], [{ id: "GUEST-UID-SECRET", text: "Çok dürüst", choice: "green", createdAt: new Date() }]);
    fireEvent.click(await screen.findByTestId("session-item"));
    expect((await screen.findByTestId("game-link")).textContent).toMatch(/\/g\/s1$/);
    expect(screen.getByTestId("answer-item").textContent).toContain("Green flag");
    expect(document.body.innerHTML).not.toContain("GUEST-UID-SECRET");
    fireEvent.click(screen.getByRole("button", { name: "Hikâye kartı oluştur" }));
    await waitFor(() => expect(card.renderStoryCard).toHaveBeenCalled());
    expect(card.renderStoryCard.mock.calls[0]![0]).toMatchObject({ message: "Çok dürüst", reply: expect.stringContaining("Green flag"), question: expect.stringContaining("Bende gördüğün bayrak?") });
    fireEvent.click(screen.getByRole("button", { name: "Yanıtı sil" }));
    expect(svc.deleteAnswer).not.toHaveBeenCalled();                          // onay gerekir
    fireEvent.click(screen.getByRole("button", { name: "Emin misin? Bu işlem geri alınamaz." }));
    await waitFor(() => expect(svc.deleteAnswer).toHaveBeenCalledWith(expect.anything(), "s1", "GUEST-UID-SECRET"));
  });
});

function mountGuest(lookup: unknown) {
  svc.lookupSession.mockResolvedValue(lookup);
  return render(<MemoryRouter initialEntries={["/g/s1"]}><Routes><Route path="/g/:sessionId" element={<GuestGamePage />} /></Routes></MemoryRouter>);
}
const view = (gameId: string, prompt: string | null = "Soru?") => ({ status: "ok", view: { ownerName: "Alice A.", session: { id: "s1", gameId, prompt, status: "open", createdAt: null } } });

describe("konuk sayfası (/g/{id})", () => {
  it("Red/Green: seçim olmadan gönderilmez servis ÇAĞRILMAZ hata gösterilir; seçimle gönderir; teşekkür + dönüşüm", async () => {
    svc.submitAnswer.mockImplementation(async (_d: unknown, _s: string, _g: string, i: { choice?: string }) => { if (!i.choice) throw new GameError("need-choice"); });
    mountGuest(view("flags"));
    await screen.findByTestId("guest-game");
    expect(screen.getByTestId("guest-prompt").textContent).toBe("Soru?");
    fireEvent.change(screen.getByLabelText("Yanıtın"), { target: { value: "Çok dürüst" } });
    fireEvent.click(screen.getByRole("button", { name: "Anonim gönder" }));
    await screen.findByText("Önce bir seçim yap.");
    fireEvent.click(screen.getByRole("radio", { name: /Green flag/ }));
    fireEvent.click(screen.getByRole("button", { name: "Anonim gönder" }));
    await screen.findByTestId("guest-done");
    expect(svc.submitAnswer).toHaveBeenLastCalledWith(expect.anything(), "s1", "flags", { text: "Çok dürüst", choice: "green" });
    expect(screen.getByText("Sen de kendi SHADOW bağlantını oluştur")).toBeTruthy();
  });
  it("Doğruluk/Cesaret iki seçenek sunar; Confessions seçim sunmaz", async () => {
    const a = mountGuest(view("truth_or_dare")); await screen.findByTestId("guest-game");
    expect(screen.getAllByRole("radio")).toHaveLength(2); a.unmount();
    mountGuest(view("confessions")); await screen.findByTestId("guest-game");
    expect(screen.queryAllByRole("radio")).toHaveLength(0);
  });
  it("3 kelime oyununda ipucu görünür; zaten yanıtlandıysa hata mesajı gösterilir", async () => {
    svc.submitAnswer.mockRejectedValue(new GameError("already-answered"));
    mountGuest(view("first_impression"));
    await screen.findByTestId("guest-game");
    expect(screen.getByTestId("guest-count").textContent).toContain("Tam üç kelime");
    fireEvent.change(screen.getByLabelText("Yanıtın"), { target: { value: "komik sıcak yaratıcı" } });
    fireEvent.click(screen.getByRole("button", { name: "Anonim gönder" }));
    await screen.findByText("Bu oyuna zaten yanıt verdin.");
  });
  it("geçersiz/kapalı bağlantı: form YOK, bilgi var", async () => {
    mountGuest({ status: "unavailable" });
    await screen.findByTestId("game-unavailable");
    expect(screen.queryByRole("textbox")).toBeNull();
  });
});
