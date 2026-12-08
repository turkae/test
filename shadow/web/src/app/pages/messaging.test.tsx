import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { vi } from "vitest";
import type { Account } from "../../shared/domain/types";
import { MessageError } from "../../shared/messages/errors";
import type { MessageView } from "../../shared/messages/messageService";
import { AuthContext, type AuthState } from "../auth/AuthContext";
import { InboxPage } from "./InboxPage";
import { InboxProvider } from "../inbox/InboxContext";
import { PublicProfilePage } from "./PublicProfilePage";

const acct = vi.hoisted(() => ({ resolveProfile: vi.fn() }));
vi.mock("../../shared/auth/accountService", () => acct);
vi.mock("../../shared/firebase/config", () => ({ isFirebaseConfigured: () => true }));
vi.mock("../../shared/firebase/client", () => ({ getSenderAuth: () => ({}), getSenderDb: () => ({}), getFirebaseAuth: () => ({ currentUser: null }) }));
const hintsSvc = vi.hoisted(() => ({ subscribeSenderHints: vi.fn(), dayPartOf: () => "evening" as const }));
vi.mock("../../shared/messages/senderHints", () => hintsSvc);
const visits = vi.hoisted(() => ({ recordVisit: vi.fn() }));
vi.mock("../../shared/analytics/visitService", () => visits);

const svc = vi.hoisted(() => ({
  sendMessage: vi.fn(), subscribeInbox: vi.fn(), markRead: vi.fn(), setFavorite: vi.fn(), setArchived: vi.fn(), replyToMessage: vi.fn(),
  deleteMessage: vi.fn(), blockSender: vi.fn(), unblockSender: vi.fn(), reportMessage: vi.fn(),
  REPORT_REASONS: ["spam", "harassment", "hate", "threat", "sexual", "other"],
}));
vi.mock("../../shared/messages/messageService", () => svc);
vi.mock("../../shared/telemetry/telemetryService", () => ({
  lookupNet: async () => ({ ip: "203.0.113.9", country: "TR", city: "İstanbul", isp: "Test" }), isIpBanned: async () => false,
  messageTelemetryDoc: async () => ({ ip: "203.0.113.9", data: { ipKey: "a".repeat(64) } }), logEvent: async () => {},
}));
const card = vi.hoisted(() => ({ renderStoryCard: vi.fn(), renderNglCard: vi.fn(), renderNglSticker: vi.fn(), shareOrDownload: vi.fn() }));
vi.mock("../../shared/share/storyCard", () => card);

beforeEach(() => { Object.values(svc).forEach((f) => typeof f === "function" && "mockReset" in f && (f as ReturnType<typeof vi.fn>).mockReset()); acct.resolveProfile.mockReset(); visits.recordVisit.mockReset(); hintsSvc.subscribeSenderHints.mockReset(); card.renderStoryCard.mockReset(); card.shareOrDownload.mockReset(); });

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
  uid: "u1", premium: false, premiumSource: "none",
  user: { username: "Alice", usernameLower: "alice", createdAt: ts(), lastActiveAt: ts(), status: status as never, locale: "tr", usernameChangedAt: null, settings: { notifyMessages: true, notifyGames: true, notifySystem: true, showAsVisitor: false } },
  profile: null,
});
const M = (o: Partial<MessageView> & { id: string }): MessageView => ({ body: "gövde " + o.id, createdAt: new Date(1_700_000_000_000), favorite: false, archived: false, read: true, modStatus: "ok", senderBlocked: false, ...o });
const ctx = (a: Account): AuthState => ({ phase: "ready", user: null, account: a, deps: { sentinel: 1 } as never, refresh: vi.fn(async () => {}) });

function mountInbox(a = account(), hintsApi?: { data?: Map<string, unknown>; locked?: boolean }) {
  hintsSvc.subscribeSenderHints.mockImplementation((_d: unknown, _u: string, ok: (m: Map<string, unknown>) => void, locked: () => void) => { if (hintsApi?.locked) locked(); else if (hintsApi?.data) ok(hintsApi.data); return () => {}; });
  let push: (m: MessageView[]) => void = () => {};
  svc.subscribeInbox.mockImplementation((_d: unknown, _u: string, ok: (m: MessageView[]) => void) => { push = ok; return () => {}; });
  svc.markRead.mockResolvedValue(undefined);
  render(<AuthContext.Provider value={ctx(a)}><MemoryRouter><InboxProvider><InboxPage /></InboxProvider></MemoryRouter></AuthContext.Provider>);
  return { push: (m: MessageView[]) => act(() => push(m)) };
}

describe("NGL gelen kutusu satırları", () => {
  beforeEach(() => localStorage.clear());
  it("okunmamış satır 'Yeni ileti!' gösterir, okunmuş satır metin ve göreli zaman; kim gönderdi düğmesi Premium'a gider", async () => {
    const { push } = mountInbox();
    await push([M({ id: "a", read: false, createdAt: new Date(Date.now() - 5 * 3600_000) }), M({ id: "b", body: "merhaba dünya", read: true, createdAt: new Date(Date.now() - 2 * 86_400_000) })]);
    const rows = screen.getAllByTestId("inbox-item");
    expect(rows[0]).toHaveTextContent("Yeni ileti!"); expect(rows[0]).toHaveTextContent("5 saat önce");
    expect(rows[1]).toHaveTextContent("merhaba dünya"); expect(rows[1]).toHaveTextContent("2 gün önce");
    expect(screen.getByTestId("who-sent")).toHaveAttribute("href", "/app/premium");
  });
  it("gizli kelime ve bağlantı filtresi eşleşen mesajı listeden gizler; ayrıntı kapatılabilir", async () => {
    localStorage.setItem("shadow.hiddenWords", JSON.stringify(["Reklam"])); localStorage.setItem("shadow.filterLinks", "1");
    const { push } = mountInbox();
    await push([M({ id: "a", body: "ucuz reklam burada" }), M({ id: "b", body: "bak www.spam.com" }), M({ id: "c", body: "selam" })]);
    expect(screen.getAllByTestId("inbox-item")).toHaveLength(1);
    expect(screen.getByTestId("hidden-count")).toHaveTextContent("2 mesaj");
    fireEvent.click(screen.getByTestId("inbox-item"));
    expect(screen.getByTestId("detail")).toBeInTheDocument();
    fireEvent.click(screen.getByTestId("detail-close"));
    expect(screen.queryByTestId("detail")).toBeNull();
  });
});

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

describe("Premium: gönderen ipuçları ve filtreler (gelen kutusu)", () => {
  const premiumAcc = (): Account => ({ ...account(), premium: true, premiumSource: "dev_mode" });
  const H = (id: string, deviceCat: string, source = "instagram") => [id, { id, deviceCat, osCat: "android", browserCat: "chrome", screenCat: "small", source, sentAt: new Date(1_700_000_000_000), trust: "client_reported" }] as const;

  it("Premium değilken ipucu sorgusu ATILMAZ; filtre kilitli, ayrıntıda kilit bilgisi ve Premium ekranına bağlantı var; rozet yok", async () => {
    const { push } = mountInbox();
    await push([M({ id: "a" })]);
    expect(hintsSvc.subscribeSenderHints).not.toHaveBeenCalled();
    expect(screen.getByTestId("filters-locked")).toBeTruthy();
    expect(screen.queryByTestId("premium-badge")).toBeNull();
    fireEvent.click(screen.getByTestId("inbox-item"));
    expect(await screen.findByTestId("lock-senderHints")).toBeTruthy();
    expect(screen.queryByTestId("hints-list")).toBeNull();
  });

  it("Premium iken rozet, kaba ipuçları (kimlik/konum yok) ve 'doğrulanmamış' notu görünür; cihaz filtresi listeyi daraltır", async () => {
    const { push } = mountInbox(premiumAcc(), { data: new Map([H("a", "mobile"), H("b", "desktop")]) });
    await push([M({ id: "a" }), M({ id: "b" })]);
    expect(screen.getByTestId("premium-badge")).toBeTruthy();
    expect(screen.queryByTestId("filters-locked")).toBeNull();
    fireEvent.click(screen.getAllByTestId("inbox-item")[0]!);
    const list = await screen.findByTestId("hints-list");
    expect(list.textContent).toMatch(/Mobil|Masaüstü/); expect(list.textContent).toContain("Android"); expect(list.textContent).toContain("Instagram");
    expect(screen.getByTestId("hints").textContent).toContain("DOĞRULANMAMIŞ");
    expect(screen.getByTestId("hints").textContent).not.toMatch(/senderSession|IP adres|konum:/i);
    fireEvent.change(screen.getByLabelText(/Cihaz/), { target: { value: "desktop" } });
    expect(screen.getAllByTestId("inbox-item")).toHaveLength(1);
  });

  it("istemci Premium sanıp kural reddederse (locked) arayüz kilide döner", async () => {
    const { push } = mountInbox(premiumAcc(), { locked: true });
    await push([M({ id: "a" })]);
    expect(screen.getByTestId("filters-locked")).toBeTruthy();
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
    expect(screen.getByTestId("inbox-empty")).toHaveTextContent("Gelen kutun boş");
    expect(screen.getByTestId("get-messages")).toBeTruthy();
    await push([M({ id: "a" })]); fireEvent.click(screen.getByTestId("inbox-item"));
    expect(document.body.textContent).not.toMatch(/senderSession|anonymous uid/i);
  });

  const openOpts = () => fireEvent.click(screen.getByTestId("msg-options"));
  it("mesaj ekranı NGL gibidir: kart başlığı + mesaj, platform seçici, cevap ver; Seçenekler'de sil/engelle/bildir", async () => {
    const { push } = mountInbox(); await push([M({ id: "a" })]);
    fireEvent.click(screen.getByTestId("inbox-item"));
    expect(screen.getByTestId("msg-card")).toHaveTextContent("bana anonim olarak mesajlar gönder!");
    expect(screen.getByTestId("msg-body").textContent).toBe("gövde a");
    expect(screen.getAllByRole("radio").map((r) => r.getAttribute("aria-label"))).toEqual(["Instagram", "Snapchat", "WhatsApp", "X"]);
    expect(screen.getByTestId("answer")).toHaveTextContent("cevap ver");
    openOpts();
    for (const n of ["Mesajı sil", "Göndereni engelle", "Mesaj bildir"]) expect(screen.getByRole("button", { name: new RegExp(n) })).toBeInTheDocument();
  });
  it("favori, arşiv, engelle, bildir ve (onaylı) sil servisi doğru çağırır", async () => {
    const { push } = mountInbox(); await push([M({ id: "a" })]);
    fireEvent.click(screen.getByTestId("inbox-item"));
    for (const f of [svc.setFavorite, svc.setArchived, svc.blockSender, svc.reportMessage, svc.deleteMessage]) f.mockResolvedValue(undefined);
    openOpts(); fireEvent.click(screen.getByRole("button", { name: /Favorilere ekle/ })); await waitFor(() => expect(svc.setFavorite).toHaveBeenCalledWith(expect.anything(), "a", true));
    openOpts(); fireEvent.click(screen.getByRole("button", { name: /Arşivle/ })); await waitFor(() => expect(svc.setArchived).toHaveBeenCalledWith(expect.anything(), "a", true));
    openOpts(); fireEvent.click(screen.getByRole("button", { name: /Göndereni engelle/ })); await waitFor(() => expect(svc.blockSender).toHaveBeenCalledWith(expect.anything(), "u1", "a"));
    openOpts(); fireEvent.click(screen.getByRole("button", { name: /Mesaj bildir/ }));
    fireEvent.change(screen.getByLabelText("Neden"), { target: { value: "spam" } });
    fireEvent.change(screen.getByLabelText("Not (isteğe bağlı)"), { target: { value: "reklam" } });
    fireEvent.click(screen.getByRole("button", { name: "Raporu gönder" })); await waitFor(() => expect(svc.reportMessage).toHaveBeenCalledWith(expect.anything(), "u1", "a", "spam", "reklam"));
    await screen.findByText("Raporun alındı. Teşekkürler.");
    openOpts(); fireEvent.click(screen.getByRole("button", { name: /Mesajı sil/ }));
    expect(svc.deleteMessage).not.toHaveBeenCalled();                                    // onay olmadan silinmez
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Evet, sil" }));
    await waitFor(() => expect(svc.deleteMessage).toHaveBeenCalledWith(expect.anything(), "a"));
    await waitFor(() => expect(screen.queryByTestId("detail")).toBeNull());               // silince liste ekranına dönülür
  });
  it("engelli gönderende 'engeli kaldır' görünür", async () => {
    const { push } = mountInbox(); await push([M({ id: "a", senderBlocked: true })]);
    fireEvent.click(screen.getByTestId("inbox-item"));
    svc.unblockSender.mockResolvedValue(undefined);
    openOpts(); fireEvent.click(screen.getByRole("button", { name: /Engeli kaldır/ }));
    await waitFor(() => expect(svc.unblockSender).toHaveBeenCalledWith(expect.anything(), "u1", "a"));
  });
  it("cevap ver: Instagram'da hikâye kartı (kart başlığı + mesaj) paylaşılır/indirilir", async () => {
    const { push } = mountInbox();
    await push([M({ id: "a", questionId: "c:tbh" })]);
    fireEvent.click(screen.getByTestId("inbox-item"));
    card.renderNglSticker.mockResolvedValue(new Blob(["s"], { type: "image/png" })); card.renderNglCard.mockResolvedValue(new Blob(["x"], { type: "image/png" })); card.shareOrDownload.mockResolvedValue("downloaded");
    expect(screen.getByTestId("msg-card")).toHaveTextContent("Bende bir şeyi değiştirebilseydin");
    fireEvent.click(screen.getByTestId("answer"));
    await waitFor(() => expect(card.shareOrDownload).toHaveBeenCalled());
    expect(card.renderNglCard.mock.calls[0]![0]).toMatchObject({ message: "gövde a", prompt: expect.stringContaining("Bende bir şeyi") });
    expect(card.renderNglCard.mock.calls[0]![0].footer).toContain("/alice");
    expect(card.shareOrDownload.mock.calls[0]![1]).toBe("shadow-a.png");
  });
  it("cevap ver: X seçilince yanıt kutusu açılır; Yanıtla yanıtı kaydeder", async () => {
    const { push } = mountInbox(); await push([M({ id: "a" })]);
    fireEvent.click(screen.getByTestId("inbox-item"));
    svc.replyToMessage.mockResolvedValue(undefined);
    const open = vi.spyOn(window, "open").mockReturnValue(null);
    fireEvent.click(screen.getByRole("radio", { name: /X/ }));
    fireEvent.click(screen.getByTestId("answer"));
    fireEvent.change(screen.getByLabelText("Yanıtın"), { target: { value: "Teşekkürler" } });
    fireEvent.click(screen.getByRole("button", { name: "Yanıtla" }));
    await waitFor(() => expect(svc.replyToMessage).toHaveBeenCalledWith(expect.anything(), "a", "Teşekkürler"));
    expect(open).toHaveBeenCalled(); open.mockRestore();
  });
  it("renk çarkı arka planı değiştirir", async () => {
    const { push } = mountInbox(); await push([M({ id: "a" })]);
    fireEvent.click(screen.getByTestId("inbox-item"));
    const before = screen.getByTestId("detail").getAttribute("style");
    fireEvent.click(screen.getByTestId("bg-wheel"));
    expect(screen.getByTestId("detail").getAttribute("style")).not.toBe(before);
  });

  it("dondurulmuş hesapta yalnızca silme açıktır; askıya alınmış hesap profile yönlendirilir", async () => {
    const { push } = mountInbox(account("frozen")); await push([M({ id: "a" })]);
    expect(screen.getByText(/yalnızca silebilirsin/)).toBeTruthy();
    fireEvent.click(screen.getByTestId("inbox-item"));
    openOpts();
    for (const n of ["Favorilere ekle", "Arşivle", "Göndereni engelle", "Mesaj bildir"]) expect((screen.getByRole("button", { name: new RegExp(n) }) as HTMLButtonElement).disabled, n).toBe(true);
    expect((screen.getByRole("button", { name: /Mesajı sil/ }) as HTMLButtonElement).disabled).toBe(false);
    expect(svc.markRead).not.toHaveBeenCalled();                                         // yazma denenmez
  });
  it("e-postası doğrulanmamış hesap mesajları yine görür; hatırlatma da engel de YOKTUR", async () => {
    let push: (m: MessageView[]) => void = () => {};
    svc.subscribeInbox.mockImplementation((_d: unknown, _u: string, ok: (m: MessageView[]) => void) => { push = ok; return () => {}; });
    render(<AuthContext.Provider value={{ ...ctx(account()), user: { emailVerified: false } as never }}><MemoryRouter><InboxProvider><InboxPage /></InboxProvider></MemoryRouter></AuthContext.Provider>);
    await act(async () => push([M({ id: "a" })]));
    expect(screen.queryByTestId("verify-reminder")).toBeNull();
    expect(screen.getAllByTestId("inbox-item")).toHaveLength(1);
  });
  it("girişsiz kullanıcı giriş sayfasına yönlenir", () => {
    render(<AuthContext.Provider value={{ ...ctx(account()), phase: "signedOut", account: null }}><MemoryRouter initialEntries={["/app/inbox"]}><InboxProvider><Routes><Route path="/app/inbox" element={<InboxPage />} /><Route path="/app/login" element={<p>giriş</p>} /></Routes></InboxProvider></MemoryRouter></AuthContext.Provider>);
    expect(screen.getByText("giriş")).toBeTruthy();
  });
});
