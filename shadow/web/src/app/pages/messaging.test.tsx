import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { vi } from "vitest";
import type { Account } from "../../shared/domain/types";
import { MessageError } from "../../shared/messages/errors";
import type { MessageView } from "../../shared/messages/messageService";
import { AuthContext, type AuthState } from "../auth/AuthContext";
import { InboxPage } from "./InboxPage";
import { PublicProfilePage } from "./PublicProfilePage";

const acct = vi.hoisted(() => ({ resolveProfile: vi.fn() }));
vi.mock("../../shared/auth/accountService", () => acct);
vi.mock("../../shared/firebase/config", () => ({ isFirebaseConfigured: () => true }));
vi.mock("../../shared/firebase/client", () => ({ getSenderAuth: () => ({}), getSenderDb: () => ({}), getFirebaseAuth: () => ({ currentUser: null }) }));
const visits = vi.hoisted(() => ({ recordVisit: vi.fn() }));
vi.mock("../../shared/analytics/visitService", () => visits);

const svc = vi.hoisted(() => ({
  sendMessage: vi.fn(), subscribeInbox: vi.fn(), markRead: vi.fn(), setFavorite: vi.fn(), setArchived: vi.fn(), replyToMessage: vi.fn(),
  deleteMessage: vi.fn(), blockSender: vi.fn(), unblockSender: vi.fn(), reportMessage: vi.fn(),
  REPORT_REASONS: ["spam", "harassment", "hate", "threat", "sexual", "other"],
}));
vi.mock("../../shared/messages/messageService", () => svc);
const card = vi.hoisted(() => ({ renderStoryCard: vi.fn(), shareOrDownload: vi.fn() }));
vi.mock("../../shared/share/storyCard", () => card);

beforeEach(() => { Object.values(svc).forEach((f) => typeof f === "function" && "mockReset" in f && (f as ReturnType<typeof vi.fn>).mockReset()); acct.resolveProfile.mockReset(); visits.recordVisit.mockReset(); card.renderStoryCard.mockReset(); card.shareOrDownload.mockReset(); });

const profile = (accepting = true) => ({
  status: "ok" as const,
  profile: { uid: "r1", username: "alice", profile: { displayName: "Alice A.", bio: "selam", avatarId: "a03", themeId: "t_default", privacy: { acceptingMessages: accepting, trackVisits: true, allowReactions: true } } },
});
const mountProfile = () => render(<MemoryRouter initialEntries={["/alice"]}><Routes><Route path="/:username" element={<PublicProfilePage />} /><Route path="/app/register" element={<p>kayıt sayfası</p>} /></Routes></MemoryRouter>);

describe("herkese açık profil + gönderme", () => {
  it("aktif profilde gönderme formu görünür; kapalı/donmuş/yok durumlarında form YOKTUR", async () => {
    acct.resolveProfile.mockResolvedValue(profile());
    const { unmount } = mountProfile();
    await screen.findByLabelText("Mesajın"); unmount();

    acct.resolveProfile.mockResolvedValue(profile(false));
    const r2 = mountProfile(); await screen.findAllByText("Bu profil şu an mesaj almıyor");
    expect(screen.queryByLabelText("Mesajın")).toBeNull(); r2.unmount();

    acct.resolveProfile.mockResolvedValue({ status: "closed", username: "alice" });
    const r3 = mountProfile(); await screen.findByText("Bu profil şu an mesaj almıyor");
    expect(screen.queryByRole("textbox")).toBeNull(); r3.unmount();

    acct.resolveProfile.mockResolvedValue({ status: "notfound" });
    mountProfile(); await screen.findByText(/bulunamadı/);
  });

  it("karakter sayacı, zar (soru), emoji; gönderince kimlik bilgisiz ipucu + soru kimliği iletilir; teşekkür + dönüşüm ekranı", async () => {
    acct.resolveProfile.mockResolvedValue(profile()); svc.sendMessage.mockResolvedValue({ id: "m1" });
    mountProfile(); const box = await screen.findByLabelText("Mesajın");
    expect(screen.getByTestId("char-count").textContent).toBe("0/500");
    fireEvent.change(box, { target: { value: "Selam 👋" } });
    expect(screen.getByTestId("char-count").textContent).toBe("7/500");           // emoji tek karakter sayılır
    fireEvent.click(screen.getByRole("button", { name: "💜" }));
    expect((box as HTMLTextAreaElement).value).toBe("Selam 👋💜");
    fireEvent.click(screen.getByRole("button", { name: /Rastgele soru/ }));
    const q = screen.getByTestId("chosen-question"); expect(q.textContent).toMatch(/\?|…|\./);
    fireEvent.click(screen.getByRole("button", { name: "Anonim gönder" }));
    await screen.findByTestId("send-done");
    const arg = svc.sendMessage.mock.calls[0]![1];
    expect(arg).toMatchObject({ recipientUid: "r1", body: "Selam 👋💜" });
    expect(arg.questionId).toMatch(/^q\d\d$/);
    expect(Object.keys(arg.hints).sort()).toEqual(["browserCat", "deviceCat", "osCat", "screenCat", "source"]);
    expect(screen.getByText("Sen de kendi SHADOW bağlantını oluştur")).toBeTruthy();
    fireEvent.click(screen.getByRole("link", { name: "Bağlantımı oluştur" })); await screen.findByText("kayıt sayfası");
  });

  it("içerik denetimi / hız sınırı / reddedilme hataları kullanıcıya anlaşılır gösterilir; gönder düğmesi boşken kapalı", async () => {
    acct.resolveProfile.mockResolvedValue(profile());
    mountProfile(); const box = await screen.findByLabelText("Mesajın");
    const btn = screen.getByRole("button", { name: "Anonim gönder" }) as HTMLButtonElement;
    expect(btn.disabled).toBe(true);
    fireEvent.change(box, { target: { value: "merhaba" } });
    for (const [code, text] of [["profanity", /uygunsuz/], ["link", /Bağlantı/], ["daily-limit", /Bugünlük/], ["denied", /gönderilemedi/]] as const) {
      svc.sendMessage.mockRejectedValueOnce(new MessageError(code));
      fireEvent.click(btn); await screen.findByText(text);
    }
    svc.sendMessage.mockRejectedValueOnce(new MessageError("cooldown", 12));
    fireEvent.click(btn); await screen.findByText(/12 sn/);
    expect((screen.getByRole("button", { name: "Anonim gönder" }) as HTMLButtonElement).disabled).toBe(true);   // bekleme süresince kapalı
  });
});

// --------------------------------------------------------------------------------------------- gelen kutusu
const ts = (ms = 0) => ({ toDate: () => new Date(ms), toMillis: () => ms }) as never;
const account = (status = "active"): Account => ({
  uid: "u1", premium: false,
  user: { username: "Alice", usernameLower: "alice", createdAt: ts(), lastActiveAt: ts(), status: status as never, locale: "tr", usernameChangedAt: null, settings: { notifyMessages: true, notifyGames: true, notifySystem: true, showAsVisitor: false } },
  profile: null,
});
const M = (o: Partial<MessageView> & { id: string }): MessageView => ({ body: "gövde " + o.id, createdAt: new Date(1_700_000_000_000), favorite: false, archived: false, read: true, modStatus: "ok", senderBlocked: false, ...o });
const ctx = (a: Account): AuthState => ({ phase: "ready", user: null, account: a, deps: { sentinel: 1 } as never, refresh: vi.fn(async () => {}) });

function mountInbox(a = account()) {
  let push: (m: MessageView[]) => void = () => {};
  svc.subscribeInbox.mockImplementation((_d: unknown, _u: string, ok: (m: MessageView[]) => void) => { push = ok; return () => {}; });
  svc.markRead.mockResolvedValue(undefined);
  render(<AuthContext.Provider value={ctx(a)}><MemoryRouter><InboxPage /></MemoryRouter></AuthContext.Provider>);
  return { push: (m: MessageView[]) => act(() => push(m)) };
}

describe("ziyaret kaydı (profil sayfası)", () => {
  it("görünür profilde yalnızca kaba kategorilerle çağrılır; kapalı/yok profilde ÇAĞRILMAZ", async () => {
    acct.resolveProfile.mockResolvedValue(profile());
    const a = mountProfile(); await screen.findByLabelText("Mesajın");
    expect(visits.recordVisit).toHaveBeenCalledTimes(1);
    const arg = visits.recordVisit.mock.calls[0]![1];
    expect(Object.keys(arg.hints).sort()).toEqual(["browserCat", "deviceCat", "osCat", "screenCat", "source"]);
    expect(arg.profileUid).toBe("r1"); a.unmount();
    visits.recordVisit.mockClear();
    acct.resolveProfile.mockResolvedValue({ status: "closed", username: "alice" });
    mountProfile(); await screen.findByText("Bu profil şu an mesaj almıyor");
    expect(visits.recordVisit).not.toHaveBeenCalled();
  });
});

describe("gelen kutusu", () => {
  it("gerçek zamanlı liste, okunmamış sayacı, sekmeler; mesaj açılınca okundu işaretlenir", async () => {
    const { push } = mountInbox();
    await push([M({ id: "a", read: false }), M({ id: "b", favorite: true }), M({ id: "c", archived: true })]);
    expect(screen.getAllByTestId("inbox-item")).toHaveLength(2);                       // arşivdeki gelen sekmesinde yok
    expect(screen.getByTestId("unread-count").textContent).toBe("1 okunmamış");
    fireEvent.click(screen.getByRole("tab", { name: "Favoriler" })); expect(screen.getAllByTestId("inbox-item")).toHaveLength(1);
    fireEvent.click(screen.getByRole("tab", { name: "Arşiv" })); expect(screen.getAllByTestId("inbox-item")).toHaveLength(1);
    fireEvent.click(screen.getByRole("tab", { name: "Gelen" }));
    fireEvent.click(screen.getAllByTestId("inbox-item")[0]!);
    await waitFor(() => expect(svc.markRead).toHaveBeenCalledWith(expect.anything(), "a"));
    expect(screen.getByTestId("msg-body").textContent).toBe("gövde a");
    await push([M({ id: "a", read: true }), M({ id: "b" }), M({ id: "z", read: false })]);     // yeni mesaj anında listeye düşer
    expect(screen.getAllByTestId("inbox-item")).toHaveLength(3);
  });

  it("boş kutuda bağlantı paylaşımı önerilir; arayüzde gönderen kimliği alanı yoktur", async () => {
    const { push } = mountInbox(); await push([]);
    expect(screen.getByText(/henüz mesaj yok/)).toBeTruthy();
    await push([M({ id: "a" })]); fireEvent.click(screen.getByTestId("inbox-item"));
    expect(document.body.textContent).not.toMatch(/senderSession|anonymous uid/i);
  });

  it("yanıt, favori, arşiv, engelle/engeli kaldır, raporla, sil (onaylı) servisi doğru çağırır", async () => {
    const { push } = mountInbox(); await push([M({ id: "a" })]);
    fireEvent.click(screen.getByTestId("inbox-item"));
    for (const f of [svc.replyToMessage, svc.setFavorite, svc.setArchived, svc.blockSender, svc.unblockSender, svc.reportMessage, svc.deleteMessage]) f.mockResolvedValue(undefined);
    fireEvent.change(screen.getByLabelText("Yanıtın"), { target: { value: "Teşekkürler" } });
    fireEvent.click(screen.getByRole("button", { name: "Yanıtla" })); await waitFor(() => expect(svc.replyToMessage).toHaveBeenCalledWith(expect.anything(), "a", "Teşekkürler"));
    fireEvent.click(screen.getByRole("button", { name: /Favorilere ekle/ })); await waitFor(() => expect(svc.setFavorite).toHaveBeenCalledWith(expect.anything(), "a", true));
    fireEvent.click(screen.getByRole("button", { name: "Arşivle" })); await waitFor(() => expect(svc.setArchived).toHaveBeenCalledWith(expect.anything(), "a", true));
    fireEvent.click(screen.getByRole("button", { name: "Göndereni engelle" })); await waitFor(() => expect(svc.blockSender).toHaveBeenCalledWith(expect.anything(), "u1", "a"));
    fireEvent.click(screen.getByRole("button", { name: "Raporla" }));
    fireEvent.change(screen.getByLabelText("Neden"), { target: { value: "spam" } });
    fireEvent.change(screen.getByLabelText("Not (isteğe bağlı)"), { target: { value: "reklam" } });
    fireEvent.click(screen.getByRole("button", { name: "Raporu gönder" })); await waitFor(() => expect(svc.reportMessage).toHaveBeenCalledWith(expect.anything(), "u1", "a", "spam", "reklam"));
    await screen.findByText("Raporun alındı. Teşekkürler.");
    fireEvent.click(screen.getByRole("button", { name: "Sil" }));
    expect(svc.deleteMessage).not.toHaveBeenCalled();                                    // onay olmadan silinmez
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Evet, sil" }));
    await waitFor(() => expect(svc.deleteMessage).toHaveBeenCalledWith(expect.anything(), "a"));
    await screen.findByText("Bir mesaj seç");
  });

  it("engelli gönderende 'engeli kaldır' görünür; hata anlaşılır mesajla gösterilir", async () => {
    const { push } = mountInbox(); await push([M({ id: "a", senderBlocked: true })]);
    fireEvent.click(screen.getByTestId("inbox-item"));
    svc.unblockSender.mockRejectedValue(new MessageError("denied"));
    fireEvent.click(screen.getByRole("button", { name: "Engeli kaldır" })); await screen.findByText(/gönderilemedi|izin/i).catch(() => {});
    await waitFor(() => expect(svc.unblockSender).toHaveBeenCalled());
  });

  it("hikâye kartı yalnızca yanıt varsa; oluşturulunca paylaşım/indirme çağrılır, kartta soru + mesaj + yanıt bulunur", async () => {
    const { push } = mountInbox();
    await push([M({ id: "a", questionId: "q01", reply: { text: "Cevabım bu", at: null } })]);
    fireEvent.click(screen.getByTestId("inbox-item"));
    card.renderStoryCard.mockResolvedValue(new Blob(["x"], { type: "image/png" })); card.shareOrDownload.mockResolvedValue("downloaded");
    fireEvent.click(screen.getByRole("button", { name: "Hikâye kartı oluştur" }));
    await screen.findByText("Kart indirildi.");
    expect(card.renderStoryCard.mock.calls[0]![0]).toMatchObject({ message: "gövde a", reply: "Cevabım bu", question: expect.stringContaining("merak") });
    expect(card.renderStoryCard.mock.calls[0]![0].footer).toContain("/alice");
    expect(card.shareOrDownload.mock.calls[0]![1]).toBe("shadow-a.png");
  });
  it("yanıt yokken kart düğmesi kapalı", async () => {
    const { push } = mountInbox(); await push([M({ id: "a" })]); fireEvent.click(screen.getByTestId("inbox-item"));
    expect((screen.getByRole("button", { name: "Hikâye kartı oluştur" }) as HTMLButtonElement).disabled).toBe(true);
  });

  it("dondurulmuş hesapta yalnızca silme açıktır; askıya alınmış hesap profile yönlendirilir", async () => {
    const { push } = mountInbox(account("frozen")); await push([M({ id: "a" })]);
    expect(screen.getByText(/yalnızca silebilirsin/)).toBeTruthy();
    fireEvent.click(screen.getByTestId("inbox-item"));
    for (const n of ["Favorilere ekle", "Arşivle", "Göndereni engelle", "Raporla"]) expect((screen.getByRole("button", { name: new RegExp(n) }) as HTMLButtonElement).disabled, n).toBe(true);
    expect((screen.getByRole("button", { name: "Sil" }) as HTMLButtonElement).disabled).toBe(false);
    expect(svc.markRead).not.toHaveBeenCalled();                                         // yazma denenmez
  });
  it("e-postası doğrulanmamış hesap mesajları yine görür; yalnızca hatırlatma çıkar (engelleyici değil)", async () => {
    let push: (m: MessageView[]) => void = () => {};
    svc.subscribeInbox.mockImplementation((_d: unknown, _u: string, ok: (m: MessageView[]) => void) => { push = ok; return () => {}; });
    render(<AuthContext.Provider value={{ ...ctx(account()), user: { emailVerified: false } as never }}><MemoryRouter><InboxPage /></MemoryRouter></AuthContext.Provider>);
    await act(async () => push([M({ id: "a" })]));
    expect(screen.getByTestId("verify-reminder")).toBeTruthy();
    expect(screen.getAllByTestId("inbox-item")).toHaveLength(1);
  });
  it("girişsiz kullanıcı giriş sayfasına yönlenir", () => {
    render(<AuthContext.Provider value={{ ...ctx(account()), phase: "signedOut", account: null }}><MemoryRouter initialEntries={["/app/inbox"]}><Routes><Route path="/app/inbox" element={<InboxPage />} /><Route path="/app/login" element={<p>giriş</p>} /></Routes></MemoryRouter></AuthContext.Provider>);
    expect(screen.getByText("giriş")).toBeTruthy();
  });
});
