// Uçtan uca (E2E) doğrulama: GERÇEK tarayıcı (Chromium) + GERÇEK arayüz + Auth/Firestore EMULATOR'leri + GERÇEK firestore.rules.
// CANLI Firebase DEĞİLDİR. Çalıştırma: cd ../firebase && npm run test:e2e
const { chromium } = require("playwright");
const fs = require("node:fs");
const { spawn } = require("node:child_process");
const assert = require("node:assert/strict");

const BASE = "http://127.0.0.1:4173";
const uniq = Date.now().toString(36);
const A = { email: `a${uniq}@test.dev`, pass: "Sifre12345", user: `ali${uniq}`.slice(0, 20), name: "Ali Veli" };
const B = { email: `b${uniq}@test.dev`, pass: "Sifre12345", user: `bob${uniq}`.slice(0, 20), name: "Bob" };
const results = [];
const step = async (name, fn) => { try { await fn(); results.push([name, "OK"]); console.log("  ✓", name); } catch (e) { results.push([name, "FAIL " + e.message.split("\n")[0]]); console.log("  ✗", name, "\n    ", e.message.split("\n")[0]); } };

async function fillRegister(page, u, consent = true) {
  await page.goto(BASE + "/app/register");
  await page.getByLabel("Kullanıcı adı").fill(u.user);
  await page.getByLabel("Görünen ad").fill(u.name);
  await page.getByLabel("E-posta").fill(u.email);
  await page.getByLabel("Şifre").fill(u.pass);
  if (consent) await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Kayıt ol" }).click();
}

(async () => {
  const server = spawn("npx", ["vite", "preview", "--outDir", "dist/e2e", "--host", "127.0.0.1", "--port", "4173", "--strictPort"], { cwd: __dirname + "/..", stdio: "ignore" });
  fs.copyFileSync(__dirname + "/../dist/e2e-admin/admin.html", __dirname + "/../dist/e2e-admin/index.html");
  const adminServer = spawn("npx", ["vite", "preview", "--outDir", "dist/e2e-admin", "--host", "127.0.0.1", "--port", "4174", "--strictPort"], { cwd: __dirname + "/..", stdio: "ignore", env: { ...process.env, SHADOW_E2E_CSP: "admin" } });
  await new Promise((r) => setTimeout(r, 3000));
  const browser = await chromium.launch();
  // CSP doğrulaması: firebase.json'daki GERÇEK Content-Security-Policy her belge yanıtına eklenir (yalnızca emulator uçları connect-src'ye ilave).
  const cspViolations = [];
  {
    const origNew = browser.newContext.bind(browser);
    browser.newContext = async (...a) => {
      const c = await origNew(...a);
      c.on("page", (pg) => pg.on("console", (m) => { if (/Content Security Policy|Refused to (load|connect|execute|apply)/i.test(m.text())) { cspViolations.push(m.text().slice(0, 200)); console.log("CSP>", m.text().slice(0, 300)); } }));
      return c;
    };
  }
  try {
    const ctxA = await browser.newContext();
    // Paylaşım API'sini kapat: kart "indir" yoluna düşsün (headless'ta deterministik).
    await ctxA.addInitScript(() => { try { Object.defineProperty(Navigator.prototype, "canShare", { value: undefined }); Object.defineProperty(Navigator.prototype, "share", { value: undefined }); } catch { /* yoksay */ } });
    const pa = await ctxA.newPage();
    const errors = []; pa.on("pageerror", (e) => errors.push(e.message));

    await step("rıza olmadan kayıt engellenir", async () => {
      await fillRegister(pa, A, false);
      await pa.getByRole("alert").waitFor(); assert.match(await pa.getByRole("alert").innerText(), /gizlilik bildirimini kabul/);
    });
    await step("kayıt olur ve profil sayfasına düşer; bağlantı kullanıcı adını içerir", async () => {
      await pa.getByRole("checkbox").check(); await pa.getByRole("button", { name: "Kayıt ol" }).click();
      await pa.waitForURL("**/app/me"); await pa.getByText(A.name).first().waitFor();
      assert.match(await pa.getByTestId("profile-link").innerText(), new RegExp(`/${A.user}$`));
      await pa.getByText("Premium değil").waitFor();
      await pa.getByText("E-posta adresin henüz doğrulanmadı.").waitFor();
    });
    await step("aynı kullanıcı adı (büyük harfle) ikinci kişi tarafından alınamaz", async () => {
      const p2 = await (await browser.newContext()).newPage();
      await fillRegister(p2, { ...B, user: A.user.toUpperCase() });
      await p2.getByRole("alert").waitFor(); assert.match(await p2.getByRole("alert").innerText(), /alınmış/);
      assert.ok(p2.url().includes("/app/register")); await p2.context().close();
    });
    await step("profil düzenlenir: ad, biyografi, avatar, ücretsiz tema, gizlilik", async () => {
      await pa.getByRole("button", { name: "Profili düzenle" }).click();
      await pa.getByLabel("Görünen ad").fill("Ali V.");
      await pa.getByLabel(/Biyografi/).fill("Gölgelerden selam");
      await pa.getByRole("radio", { name: "avatar a07" }).click();
      await pa.getByRole("radio", { name: /Pembe Sis/ }).click();
      await pa.getByRole("checkbox", { name: /Profil ziyaretlerini kaydet/ }).uncheck();
      assert.equal(await pa.getByRole("radio", { name: /Aurora/ }).isDisabled(), true, "Premium tema kilitli olmalı");
      await pa.getByRole("button", { name: "Kaydet" }).click();
      await pa.getByText("Gölgelerden selam").waitFor(); await pa.getByText("Ali V.").first().waitFor();
    });
    await step("genel profil, ziyaretçiye (giriş yapmamış, başka tarayıcı) görünür; gönderme formu VAR, gelen kutusu YOK", async () => {
      const p3 = await (await browser.newContext()).newPage();
      await p3.goto(`${BASE}/${A.user}`);
      await p3.getByRole("heading", { name: "Ali V.", level: 2 }).waitFor(); await p3.getByText("Gölgelerden selam").waitFor();
      await p3.getByLabel("Mesajın").waitFor(); assert.equal(await p3.getByText("Gelen kutusu").count(), 0); await p3.context().close();
    });
    await step("sayfa yenilenince oturum korunur", async () => { await pa.reload(); await pa.getByText("Ali V.").first().waitFor(); });
    await step("çıkış yapılır; korumalı sayfa girişe yönlendirir", async () => {
      await pa.getByRole("button", { name: "Menü" }).click(); await pa.getByRole("button", { name: "Çıkış yap" }).click(); await pa.waitForURL(BASE + "/");
      await pa.goto(BASE + "/app/me"); await pa.waitForURL("**/app/login");
    });
    await step("yanlış şifreyle giriş genel hata verir; doğru şifreyle girer", async () => {
      await pa.getByLabel("E-posta").fill(A.email); await pa.getByLabel("Şifre").fill("yanlisSifre1");
      await pa.getByRole("button", { name: "Giriş yap" }).click();
      await pa.getByRole("alert").waitFor(); assert.match(await pa.getByRole("alert").innerText(), /E-posta veya şifre hatalı/);
      await pa.getByLabel("Şifre").fill(A.pass); await pa.getByRole("button", { name: "Giriş yap" }).click();
      await pa.waitForURL("**/app/me"); await pa.getByText("Ali V.").first().waitFor();
    });
    await step("şifre sıfırlama nötr mesaj verir (hesap varlığı sızmaz)", async () => {
      const p4 = await (await browser.newContext()).newPage();
      for (const mail of [A.email, "olmayan@yok.dev"]) {
        await p4.goto(BASE + "/app/forgot"); await p4.getByLabel("E-posta").fill(mail);
        await p4.getByRole("button", { name: "Sıfırlama bağlantısı gönder" }).click();
        await p4.getByText(/bir hesap varsa sıfırlama bağlantısı gönderildi/).waitFor();
      }
      await p4.context().close();
    });
    await step("kullanıcı adı değiştirilir; eski bağlantı çalışmaz, yenisi çalışır", async () => {
      await pa.goto(BASE + "/app/settings");
      const nn = `yeni${uniq}`.slice(0, 20);
      await pa.getByLabel("Kullanıcı adı", { exact: true }).fill(nn);
      await pa.getByRole("button", { name: "Kullanıcı adını değiştir" }).click(); await pa.getByText("Kaydedildi.").first().waitFor();
      A.user = nn;
      const p5 = await (await browser.newContext()).newPage();
      await p5.goto(`${BASE}/${nn}`); await p5.getByRole("heading", { name: "Ali V.", level: 2 }).waitFor(); await p5.context().close();
    });
    await step("ikinci değişim 7 gün kuralıyla reddedilir", async () => {
      await pa.getByLabel("Kullanıcı adı", { exact: true }).fill(`ikinci${uniq}`.slice(0, 20));
      await pa.getByRole("button", { name: "Kullanıcı adını değiştir" }).click();
      await pa.getByRole("alert").waitFor(); assert.match(await pa.getByRole("alert").innerText(), /7 günde bir/);
    });

    // ----------------------------------------------------------------------------------- Aşama 4: mesajlaşma
    const UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Mobile Safari/537.36";
    const v1 = await (await browser.newContext({ userAgent: UA, viewport: { width: 390, height: 800 } })).newPage();
    const v2 = await (await browser.newContext()).newPage();
    v1.on("pageerror", (e) => errors.push("v1:" + e.message)); v2.on("pageerror", (e) => errors.push("v2:" + e.message));
    const MSG1 = "Selam, seni çok merak ediyorum";
    let t2 = 0;
    const items = () => pa.getByTestId("inbox-item");

    await step("gelen kutusu boş açılır ve bağlantı paylaşımı önerir", async () => {
      await pa.goto(BASE + "/app/inbox"); await pa.getByText(/henüz mesaj yok/).waitFor(); assert.equal(await items().count(), 0);
    });
    await step("kayıtsız ziyaretçi (mobil) zar + emoji + sayaçla anonim mesaj gönderir; teşekkür ve dönüşüm ekranı çıkar", async () => {
      await v1.goto(`${BASE}/${A.user}?utm_source=instagram`);
      await v1.getByLabel("Mesajın").waitFor();
      await v1.getByRole("button", { name: /Rastgele soru/ }).click(); await v1.getByTestId("chosen-question").waitFor();
      await v1.getByLabel("Mesajın").fill(MSG1); await v1.getByRole("button", { name: "💜" }).click();
      assert.equal(await v1.getByTestId("char-count").innerText(), `${[...(MSG1 + "💜")].length}/500`);
      await v1.getByRole("button", { name: "Anonim gönder" }).click();
      await v1.getByTestId("send-done").waitFor(); await v1.getByText("Sen de kendi SHADOW bağlantını oluştur").waitFor();
      assert.ok(await v1.getByRole("link", { name: "Bağlantımı oluştur" }).isVisible());
    });
    await step("alıcı mesajı SAYFAYI YENİLEMEDEN (gerçek zamanlı) görür; açınca okundu olur; gönderen kimliği görünmez", async () => {
      await items().first().waitFor(); assert.equal(await items().count(), 1);
      await pa.getByTestId("unread-count").waitFor();
      await items().first().click();
      assert.equal(await pa.getByTestId("msg-body").innerText(), MSG1 + "💜");
      await pa.locator(".question-box").waitFor();
      await pa.getByTestId("unread-count").waitFor({ state: "detached" });
      assert.doesNotMatch(await pa.locator("body").innerText(), /senderSession|[A-Za-z0-9]{28}/);
    });
    await step("yanıt yazılır; hikâye kartı 1080×1920 PNG olarak indirilir", async () => {
      await pa.getByLabel("Yanıtın").fill("Merak ettiğin için sağ ol 💜");
      await pa.getByRole("button", { name: "Yanıtla" }).click(); await pa.getByText("Kaydedildi.").first().waitFor();
      const [dl] = await Promise.all([pa.waitForEvent("download"), pa.getByRole("button", { name: "Hikâye kartı oluştur" }).click()]);
      const path = await dl.path(); const buf = fs.readFileSync(path);
      assert.equal(buf.subarray(1, 4).toString(), "PNG");
      assert.equal(buf.readUInt32BE(16), 1080); assert.equal(buf.readUInt32BE(20), 1920);
      assert.ok(buf.length > 20000, "kart boş görünüyor: " + buf.length);
      assert.match(dl.suggestedFilename(), /^shadow-.*\.png$/);
      await pa.getByText("Kart indirildi.").waitFor();
    });
    await step("ikinci ziyaretçi gönderince kutu anında 2 mesaj olur", async () => {
      await v2.goto(`${BASE}/${A.user}`); await v2.getByLabel("Mesajın").fill("İkinci kişiden mesaj");
      await v2.getByRole("button", { name: "Anonim gönder" }).click(); await v2.getByTestId("send-done").waitFor(); t2 = Date.now();
      await pa.waitForFunction(() => document.querySelectorAll('[data-testid="inbox-item"]').length === 2);
    });
    await step("aynı ziyaretçi hemen tekrar yazarsa hız sınırı uyarısı alır", async () => {
      await v1.getByRole("button", { name: "Başka bir mesaj gönder" }).click();
      await v1.getByLabel("Mesajın").fill("hemen bir tane daha"); await v1.getByRole("button", { name: "Anonim gönder" }).click();
      await v1.getByRole("alert").waitFor(); assert.match(await v1.getByRole("alert").innerText(), /Çok hızlısın/);
    });
    await step("favori, arşiv ve sekmeler çalışır", async () => {
      await items().first().click(); await pa.getByText("İkinci kişiden mesaj").first().waitFor();
      await pa.getByRole("button", { name: /Favorilere ekle/ }).click(); await pa.getByRole("button", { name: /Favoriden çıkar/ }).waitFor();
      await pa.getByRole("tab", { name: "Favoriler" }).click(); assert.equal(await items().count(), 1);
      await pa.getByRole("tab", { name: "Gelen" }).click(); await items().first().click();
      await pa.getByRole("button", { name: "Arşivle" }).click();
      await pa.waitForFunction(() => document.querySelectorAll('[data-testid="inbox-item"]').length === 1);
      await pa.getByRole("tab", { name: "Arşiv" }).click(); assert.equal(await items().count(), 1);
      await items().first().click(); await pa.getByRole("button", { name: "Arşivden çıkar" }).click();
      await pa.getByRole("tab", { name: "Gelen" }).click(); await pa.waitForFunction(() => document.querySelectorAll('[data-testid="inbox-item"]').length === 2);
    });
    await step("gönderen engellenir ve raporlanır; engellenen kişi tekrar yazamaz (nedeni öğrenmez)", async () => {
      await items().first().click(); await pa.getByText("İkinci kişiden mesaj").first().waitFor();
      await pa.getByRole("button", { name: "Raporla" }).click(); await pa.getByLabel("Neden").selectOption("spam");
      await pa.getByRole("button", { name: "Raporu gönder" }).click(); await pa.getByText("Raporun alındı. Teşekkürler.").waitFor();
      await pa.getByRole("button", { name: "Göndereni engelle" }).click(); await pa.getByRole("button", { name: "Engeli kaldır" }).waitFor();
      assert.match(await items().first().innerText(), /engelli/);
      await v2.waitForTimeout(Math.max(0, 21000 - (Date.now() - t2)));                    // 20 sn istemci bekleme süresi dolsun
      await v2.getByRole("button", { name: "Başka bir mesaj gönder" }).click();
      await v2.getByLabel("Mesajın").fill("engele rağmen yazıyorum"); await v2.getByRole("button", { name: "Anonim gönder" }).click();
      await v2.getByRole("alert").waitFor(); assert.match(await v2.getByRole("alert").innerText(), /gönderilemedi/);
      assert.equal(await v2.getByTestId("send-done").count(), 0);
      assert.doesNotMatch(await v2.getByRole("alert").innerText(), /engel/i);
    });
    await step("mesaj onayla silinir", async () => {
      await pa.getByRole("button", { name: "Sil" }).click(); await pa.getByRole("alertdialog").waitFor();
      await pa.getByRole("button", { name: "Evet, sil" }).click();
      await pa.waitForFunction(() => document.querySelectorAll('[data-testid="inbox-item"]').length === 1);
    });
    await step("Kim baktı?: Premium değilken kilitli; yönetici (geliştirme modu) açınca kaba, doğrulanmamış istatistikler görünür; kimlik yok", async () => {
      await pa.goto(BASE + "/app/visitors");
      await pa.getByTestId("visitors-locked").waitFor();
      assert.equal(await pa.getByTestId("v-total").count(), 0);
      // Yönetici işlemi simülasyonu: emulator'e "owner" yetkisiyle yazılır (kuralları atlar). Üretimde yalnızca Console/admin yapabilir.
      const r = await fetch("http://127.0.0.1:8080/v1/projects/demo-shadow/databases/(default)/documents/admin_settings/public", {
        method: "PATCH", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
        body: JSON.stringify({ fields: { premiumDevMode: { booleanValue: true }, environment: { stringValue: "development" } } }),
      });
      assert.equal(r.status, 200);
      await pa.reload(); await pa.getByTestId("v-total").waitFor();
      // Ziyaret kaydı bu hesapta (profil adımında) KAPATILMIŞTI: önceki ziyaretler kaydedilmemiş olmalı ve uyarı görünmeli.
      assert.equal(await pa.getByTestId("v-total").innerText(), "0");
      await pa.getByText("Ziyaret kaydı kapalı").waitFor();
      // Aç; yeni bir ziyaretçi (mobil UA, Instagram kaynağı) ziyaret etsin.
      await pa.goto(BASE + "/app/me"); await pa.getByRole("button", { name: "Profili düzenle" }).click();
      await pa.getByRole("checkbox", { name: /Profil ziyaretlerini kaydet/ }).check(); await pa.getByRole("button", { name: "Kaydet" }).click();
      await pa.getByRole("button", { name: "Profili düzenle" }).waitFor();
      const vm = await (await browser.newContext({ userAgent: "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Version/17.0 Mobile/15E148 Safari/604.1", viewport: { width: 390, height: 800 } })).newPage();
      await vm.goto(`${BASE}/${A.user}?utm_source=instagram`); await vm.getByLabel("Mesajın").waitFor();
      await new Promise((r) => setTimeout(r, 1200)); await vm.context().close();
      await pa.goto(BASE + "/app/visitors"); await pa.getByTestId("v-total").waitFor();
      assert.equal(await pa.getByTestId("v-total").innerText(), "1");
      assert.match(await pa.getByTestId("v-source").innerText(), /Instagram/);
      assert.match(await pa.getByTestId("v-os").innerText(), /iOS/);
      assert.match(await pa.getByTestId("visitors").innerText(), /DOĞRULANMAMIŞ/);
      assert.match(await pa.getByTestId("v-device").innerText(), /Mobil/);
      assert.doesNotMatch(await pa.getByTestId("visitors").innerText(), /Bob|kişi baktı/i);
      await pa.getByRole("button", { name: "Ziyaret kayıtlarımı sil" }).click();
      await pa.getByTestId("visitors-empty").waitFor();
    });
    await step("Premium (geliştirme modu açıkken): Premium ekranı, Premium tema seçilir ve ziyaretçiye görünür, gönderen ipuçları + filtre; mod kapanınca hepsi kilitlenir", async () => {
      await pa.goto(BASE + "/app/premium");
      await pa.getByText(/GELİŞTİRME MODU/).waitFor();
      assert.match(await pa.getByTestId("feature-senderHints").innerText(), /Açık/);
      assert.equal(await pa.getByRole("button").count() >= 0, true);
      // Premium tema
      await pa.goto(BASE + "/app/me"); await pa.getByRole("button", { name: "Profili düzenle" }).click();
      const aur = pa.getByRole("radio", { name: /Aurora/ }); assert.equal(await aur.isDisabled(), false, "geliştirme modunda Premium tema seçilebilir olmalı");
      await aur.click(); await pa.getByRole("button", { name: "Kaydet" }).click(); await pa.getByRole("button", { name: "Profili düzenle" }).waitFor();
      const pv = await (await browser.newContext()).newPage();
      await pv.goto(`${BASE}/${A.user}`); await pv.getByTestId("profile-head").waitFor();
      assert.equal(await pv.getByTestId("profile-head").getAttribute("data-theme"), "p_aurora"); await pv.context().close();
      // Yeni ziyaretçi (WhatsApp kaynağı) mesaj gönderir → alıcı ipuçlarını görür
      const MSGH = "İpucu denemesi mesajı";
      const vh = await (await browser.newContext({ userAgent: UA, viewport: { width: 390, height: 800 } })).newPage();
      await vh.goto(`${BASE}/${A.user}?utm_source=whatsapp`); await vh.getByLabel("Mesajın").fill(MSGH);
      await vh.getByRole("button", { name: "Anonim gönder" }).click(); await vh.getByTestId("send-done").waitFor(); await vh.context().close();
      await pa.goto(BASE + "/app/inbox");
      await pa.getByTestId("premium-badge").waitFor();
      await pa.getByTestId("inbox-item").filter({ hasText: MSGH }).click();
      const hl = await pa.getByTestId("hints-list").innerText();
      assert.match(hl, /WhatsApp/); assert.match(hl, /iOS|Android|macOS/); assert.match(hl, /Mobil/);
      assert.match(await pa.getByTestId("hints").innerText(), /DOĞRULANMAMIŞ/);
      await pa.getByLabel(/^Kaynak/).selectOption("whatsapp"); assert.equal(await items().count(), 1);
      await pa.getByLabel(/^Kaynak/).selectOption("instagram"); assert.equal(await items().filter({ hasText: MSGH }).count(), 0);
      // Yönetici geliştirme modunu kapatır → kilitler geri gelir (kural düzeyinde)
      const r = await fetch("http://127.0.0.1:8080/v1/projects/demo-shadow/databases/(default)/documents/admin_settings/public", {
        method: "PATCH", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
        body: JSON.stringify({ fields: { premiumDevMode: { booleanValue: false }, environment: { stringValue: "development" } } }),
      });
      assert.equal(r.status, 200);
      await pa.goto(BASE + "/app/inbox"); await pa.getByTestId("filters-locked").waitFor();
      assert.equal(await pa.getByTestId("premium-badge").count(), 0);
      await pa.goto(BASE + "/app/visitors"); await pa.getByTestId("lock-visitors").waitFor();
      await pa.goto(BASE + "/app/premium"); assert.match(await pa.getByTestId("feature-themes").innerText(), /Premium gerekir/);
    });
    const FS = "http://127.0.0.1:8080/v1/projects/demo-shadow/databases/(default)/documents";
    const toFs = (v) => typeof v === "string" ? { stringValue: v } : typeof v === "boolean" ? { booleanValue: v } : Number.isInteger(v) ? { integerValue: String(v) }
      : Array.isArray(v) ? { arrayValue: { values: v.map(toFs) } } : { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, toFs(x)])) } };
    const putDoc = async (path, obj) => {   // emulator "owner" yetkisi (kuralları atlar) = yönetici içe aktarması simülasyonu
      const fields = Object.fromEntries(Object.entries({ ...obj, updatedAt: null, auditId: "e2e" }).filter(([k]) => k !== "updatedAt").map(([k, v]) => [k, toFs(v)]));
      fields.updatedAt = { timestampValue: new Date().toISOString() };
      const r = await fetch(`${FS}/${path}`, { method: "PATCH", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" }, body: JSON.stringify({ fields }) });
      assert.equal(r.status, 200, path);
    };
    const setDev = async (on) => {
      const r = await fetch(`${FS}/admin_settings/public`, { method: "PATCH", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" },
        body: JSON.stringify({ fields: { premiumDevMode: { booleanValue: on }, environment: { stringValue: "development" } } }) });
      assert.equal(r.status, 200);
    };
    const packSeed = JSON.parse(fs.readFileSync(__dirname + "/../../firebase/seed/games.premium.json", "utf8"));
    let flagsLink = "";
    await step("Oyun Merkezi (ücretsiz): vitrinde Premium paketler kilitli ve Premium ekranına gider; Red/Green oyunu başlatılır, konuk anonim yanıtlar, sahip görür ve kart indirir", async () => {
      await pa.goto(BASE + "/app/games"); await pa.getByTestId("game-flags").waitFor();
      assert.equal(await pa.getByTestId("lock-badge-vip_deep").count(), 1); assert.equal(await pa.getByTestId("lock-badge-flags").count(), 0);
      assert.match(await pa.getByTestId("game-vip_deep").innerText(), /VIP Derin Sorular/);
      await pa.getByTestId("game-vip_deep").locator("a").click(); await pa.waitForURL("**/app/premium"); await pa.getByTestId("premium-page").waitFor();
      await pa.goto(BASE + "/app/games"); await pa.getByTestId("game-flags").locator("button").click();
      await pa.getByLabel(/Kendi istemin/).fill("Bende gördüğün bayrak ne?"); await pa.getByRole("button", { name: "Oyunu başlat" }).click();
      flagsLink = (await pa.getByTestId("game-link").innerText()).trim(); assert.match(flagsLink, /\/g\/[a-z0-9]{10,}$/);
      const gp = await (await browser.newContext({ userAgent: UA, viewport: { width: 390, height: 800 } })).newPage();
      await gp.goto(flagsLink); await gp.getByTestId("guest-game").waitFor();
      assert.equal(await gp.getByTestId("guest-prompt").innerText(), "Bende gördüğün bayrak ne?");
      await gp.getByRole("button", { name: "Anonim gönder" }).click(); await gp.getByText("Önce bir seçim yap.").waitFor();
      await gp.getByRole("radio", { name: /Green flag/ }).click(); await gp.getByLabel("Yanıtın").fill("Çok dürüstsün");
      await gp.getByRole("button", { name: "Anonim gönder" }).click(); await gp.getByTestId("guest-done").waitFor();
      await gp.reload(); await gp.getByLabel("Yanıtın").fill("İkinci"); await gp.getByRole("radio", { name: /Red flag/ }).click();
      await gp.getByRole("button", { name: "Anonim gönder" }).click(); await gp.getByText("Bu oyuna zaten yanıt verdin.").waitFor(); await gp.context().close();
      await pa.getByTestId("answer-item").waitFor(); const at = await pa.getByTestId("answer-item").innerText();
      assert.match(at, /Çok dürüstsün/); assert.match(at, /Green flag/);
      const [dl] = await Promise.all([pa.waitForEvent("download"), pa.getByRole("button", { name: "Hikâye kartı oluştur" }).click()]);
      const buf = fs.readFileSync(await dl.path()); assert.equal(buf.subarray(1, 4).toString(), "PNG");
      assert.equal(buf.readUInt32BE(16), 1080); assert.equal(buf.readUInt32BE(20), 1920); assert.ok(buf.length > 20000);
    });
    await step("Oyun Merkezi (Premium paket): yönetici içe aktarır ve dev modu açar → paket sorusu seçilir, oturum açılır; dev mod kapanınca vitrin kilitlenir", async () => {
      for (const [slug, d] of Object.entries(packSeed.games)) await putDoc(`games/${slug}`, d);
      for (const [slug, d] of Object.entries(packSeed.game_catalog)) await putDoc(`game_catalog/${slug}`, d);
      await setDev(true);
      await pa.goto(BASE + "/app/games"); await pa.getByTestId("game-vip_deep").waitFor();
      assert.equal(await pa.getByTestId("lock-badge-vip_deep").count(), 0, "dev modda kilit olmamalı");
      await pa.getByTestId("game-vip_deep").locator("button").click(); await pa.getByTestId("starter").waitFor();
      await pa.getByRole("button", { name: /Rastgele/ }).waitFor(); await pa.waitForFunction(() => !document.querySelector('[data-testid="starter"] button[disabled]'));
      await pa.getByRole("button", { name: /Rastgele/ }).click();
      const q = await pa.getByLabel(/Kendi istemin/).inputValue(); assert.ok(q.length > 10, "paket sorusu seçilmedi"); assert.doesNotMatch(q, /‖/);
      await pa.getByRole("button", { name: "Oyunu başlat" }).click(); await pa.getByTestId("game-link").first().waitFor();
      await setDev(false);
      await pa.goto(BASE + "/app/games"); await pa.getByTestId("lock-badge-vip_deep").waitFor();
      assert.equal(await pa.getByTestId("lock-badge-vip_fun").count(), 1);
    });
    // ---- Aşama 8: Super Admin paneli (ayrı site, ayrı port) ----
    const ADM = "http://127.0.0.1:4174";
    const adminMail = `adm${uniq}@test.dev`;
    let adminPage;
    const signUp = async (email, password) => {
      const r = await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=fake-key", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password, returnSecureToken: true }) });
      assert.equal(r.status, 200); return (await r.json()).localId;
    };
    const noOverflow = async (p) => assert.equal(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), true, "yatay taşma var");
    await step("Super Admin: kullanıcı uygulamasında admin bağlantısı yok; allowlist dışı hesap panele giremez", async () => {
      assert.equal(await pa.locator('a[href*="admin"]').count(), 0);
      for (const path of ["/app/me", "/app/games", "/app/premium", "/app/inbox"]) { await pa.goto(BASE + path); assert.equal(await pa.locator('a[href*="admin"]').count(), 0, path); }
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }); const p = await ctx.newPage();
      await p.goto(ADM + "/users"); await p.getByRole("form", { name: "Yönetici girişi" }).waitFor();
      assert.equal(await p.getByRole("navigation").count(), 0);
      await p.getByLabel("E-posta").fill(A.email); await p.getByLabel("Şifre").fill(A.pass); await p.getByRole("button", { name: "Giriş" }).click();
      await p.getByText(/yönetici listesinde değil/).waitFor(); assert.equal(await p.getByRole("navigation").count(), 0); assert.equal(await p.getByTestId("users").count(), 0);
      await ctx.close();
    });
    await step("Super Admin: yönetici girer; 13 modül, genel bakış sayımları; mobilde taşma yok", async () => {
      const uid = await signUp(adminMail, "AdminSifre123");
      const r = await fetch(`${FS}/admin_allowlist/${uid}`, { method: "PATCH", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" }, body: JSON.stringify({ fields: { addedAt: { timestampValue: new Date().toISOString() } } }) });
      assert.equal(r.status, 200);
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } }); adminPage = await ctx.newPage();
      await adminPage.goto(ADM + "/"); await adminPage.getByLabel("E-posta").fill(adminMail); await adminPage.getByLabel("Şifre").fill("AdminSifre123"); await adminPage.getByRole("button", { name: "Giriş" }).click();
      await adminPage.getByTestId("dashboard").waitFor(); assert.equal(await adminPage.getByRole("navigation", { name: "Yönetim modülleri" }).locator("a").count(), 13);
      await adminPage.getByTestId("stat-Kullanıcı").waitFor(); await adminPage.waitForFunction(() => document.querySelector('[data-testid="stat-Kullanıcı"]').textContent !== "—");
      assert.ok(Number(await adminPage.getByTestId("stat-Kullanıcı").innerText()) >= 1);
      await adminPage.setViewportSize({ width: 390, height: 800 });
      for (const m of ["dashboard", "users", "messages", "reports", "games", "settings", "audit", "message-stats"]) { await adminPage.goto(`${ADM}/${m}`); await adminPage.locator(".hud-panel").first().waitFor(); await adminPage.waitForTimeout(250); await noOverflow(adminPage); }
      await adminPage.setViewportSize({ width: 1280, height: 800 });
    });
    await step("Super Admin: mesaj listesi/arama/ayrıntı (sunucu verisi ≠ istemci beyanı rozetleri) ve içerik kaldırma", async () => {
      await adminPage.goto(ADM + "/messages"); await adminPage.getByTestId("message-list").locator("li button").first().waitFor();
      const n = await adminPage.getByTestId("message-list").locator("li").count(); assert.ok(n >= 1);
      await adminPage.getByLabel("Mesaj ara").fill("kesinlikle-olmayan-metin-xyz"); await adminPage.getByText("Mesaj yok").waitFor(); await adminPage.getByLabel("Mesaj ara").fill("");
      await adminPage.getByTestId("message-list").locator("li button").first().click(); await adminPage.getByTestId("message-detail").waitFor();
      assert.ok((await adminPage.getByTestId("sender-session").innerText()).length > 10);
      assert.ok(await adminPage.getByText("SUNUCU VERİSİ").count() >= 1); assert.ok(await adminPage.getByText("İSTEMCİ BEYANI").count() >= 1);
      await adminPage.getByTestId("remove-message").click(); await adminPage.getByTestId("remove-message-yes").click();
      await adminPage.getByText("İçerik kaldırıldı.").waitFor();
      await adminPage.getByTestId("message-body").filter({ hasText: "[removed]" }).waitFor(); await adminPage.getByTestId("mod-status").filter({ hasText: "kaldırıldı" }).waitFor();
    });
    await step("Super Admin: şikâyet delili görünür; reddedilir; kullanıcı askıya alınır/aktifleştirilir ve Premium verilip kaldırılır", async () => {
      await adminPage.goto(ADM + "/reports");
      await adminPage.getByTestId("report-list").locator("li button").first().waitFor({ timeout: 8000 }).catch(async (e) => { console.log("DEBUG reports:", (await adminPage.getByTestId("reports").innerText()).slice(0, 600)); throw e; });
      await adminPage.getByTestId("report-list").locator("li button").first().click(); await adminPage.getByTestId("report-snapshot").waitFor();
      await adminPage.getByTestId("dismiss").click(); await adminPage.getByTestId("dismiss-yes").click(); await adminPage.getByText("Rapor reddedildi.").waitFor();
      await adminPage.goto(ADM + "/users"); await adminPage.getByLabel("Kullanıcı ara").fill(A.user.slice(0, 8)); await adminPage.getByRole("button", { name: "Ara" }).click();
      await adminPage.getByTestId("user-results").locator("button").first().click(); await adminPage.getByTestId("user-detail").waitFor();
      await adminPage.getByLabel("Gerekçe").fill("e2e deneme");
      await adminPage.getByTestId("suspend").click(); await adminPage.getByTestId("suspend-yes").click(); await adminPage.getByText("Hesap askıya alındı.").waitFor();
      await adminPage.getByTestId("reactivate").waitFor(); assert.match(await adminPage.getByTestId("user-status").innerText(), /Askıda/);
      await adminPage.getByTestId("reactivate").click(); await adminPage.getByTestId("reactivate-yes").click(); await adminPage.getByText("Hesap aktifleştirildi.").waitFor();
      await adminPage.getByTestId("grant").click(); await adminPage.getByTestId("grant-yes").click(); await adminPage.getByText("Premium verildi.").waitFor();
      await adminPage.getByTestId("revoke").click(); await adminPage.getByTestId("revoke-yes").click(); await adminPage.getByText("Premium kaldırıldı.").waitFor();
      await adminPage.getByLabel("Bildirim başlığı").fill("Merhaba"); await adminPage.getByLabel("Bildirim metni").fill("Test bildirimi");
      await adminPage.getByTestId("send-note").click(); await adminPage.getByTestId("send-note-yes").click(); await adminPage.getByText("Bildirim gönderildi.").waitFor();
    });
    await step("Super Admin: IP & Cihaz İzleme: ziyaretçi/üye oturumları ve gönderen telemetrisi görünür", async () => {
      await adminPage.goto(ADM + "/telemetry"); await adminPage.getByTestId("telemetry").waitFor();
      await adminPage.getByTestId("live-table").locator("tbody tr").first().waitFor({ timeout: 10000 });
      assert.match(await adminPage.getByTestId("live-table").innerText(), /bilinmiyor|\d+\.\d+/);          // IP servisi çevrimdışı olabilir
      assert.match(await adminPage.getByTestId("telemetry").innerText(), /İSTEMCİ BEYANI/);
      await adminPage.getByRole("tab", { name: /Mesaj gönderenler/ }).click();
      await adminPage.getByTestId("sender-table").locator("tbody tr").first().waitFor({ timeout: 10000 });
    });
    await step("Super Admin: oyun tohumu içe aktarılır; ayarlar (geliştirme modu) kaydedilir; denetim kayıtları tüm kritik işlemleri içerir", async () => {
      await adminPage.goto(ADM + "/games");
      await adminPage.getByLabel("Tohum JSON dosyası").setInputFiles(__dirname + "/../../firebase/seed/games.premium.json");
      await adminPage.getByText("Tohum dosyası içe aktarıldı.").waitFor(); await adminPage.getByTestId("game-rows").getByText("VIP Derin Sorular").waitFor();
      await adminPage.goto(ADM + "/settings"); await adminPage.getByTestId("env").waitFor(); assert.match(await adminPage.getByTestId("env").innerText(), /development/);
      await adminPage.getByLabel("Geliştirme Premium modu").check(); await adminPage.getByTestId("save-settings").click(); await adminPage.getByTestId("save-settings-yes").click();
      await adminPage.getByText("Ayarlar kaydedildi.").waitFor();
      await adminPage.getByLabel("Geliştirme Premium modu").uncheck(); await adminPage.getByTestId("save-settings").click(); await adminPage.getByTestId("save-settings-yes").click();
      await adminPage.getByText("Ayarlar kaydedildi.").waitFor();
      await adminPage.goto(ADM + "/audit"); await adminPage.getByTestId("audit-list").locator("li b").first().waitFor();
      const txt = await adminPage.getByTestId("audit-list").innerText();
      for (const a of ["admin_login", "message_moderate", "report_update", "user_status_change", "premium_grant", "premium_revoke", "notification_send", "game_upsert", "premium_dev_mode"]) assert.match(txt, new RegExp(a), a);
    });
    await step("Super Admin: çıkış yapılınca panel kapanır; yenilemede oturum yoksa giriş formu", async () => {
      await adminPage.getByRole("button", { name: "Çıkış" }).click(); await adminPage.getByRole("form", { name: "Yönetici girişi" }).waitFor();
      await adminPage.reload(); await adminPage.getByRole("form", { name: "Yönetici girişi" }).waitFor(); assert.equal(await adminPage.getByRole("navigation").count(), 0);
      await adminPage.context().close();
    });
    await step("bağlantı geçici kapatılınca form kapanır ve bilgi gösterilir; açılınca geri gelir", async () => {
      await pa.goto(BASE + "/app/me"); await pa.getByRole("button", { name: "Profili düzenle" }).click();
      await pa.getByRole("checkbox", { name: /Anonim mesaj kabul et/ }).uncheck(); await pa.getByRole("button", { name: "Kaydet" }).click();
      await pa.getByRole("button", { name: "Profili düzenle" }).waitFor();
      const v3 = await (await browser.newContext()).newPage();
      await v3.goto(`${BASE}/${A.user}`); await v3.getByText("Bu profil şu an mesaj almıyor").first().waitFor();
      assert.equal(await v3.getByLabel("Mesajın").count(), 0);
      await pa.getByRole("button", { name: "Profili düzenle" }).click();
      await pa.getByRole("checkbox", { name: /Anonim mesaj kabul et/ }).check(); await pa.getByRole("button", { name: "Kaydet" }).click();
      await pa.getByRole("button", { name: "Profili düzenle" }).waitFor();
      await v3.reload(); await v3.getByLabel("Mesajın").waitFor(); await v3.context().close();
    });
    await step("hesap dondurulur: profil ziyaretçiden gizlenir; geri açılınca görünür", async () => {
      await pa.goto(BASE + "/app/settings");
      await pa.getByRole("button", { name: "Hesabı dondur" }).click(); await pa.waitForURL("**/app/me");
      await pa.getByText(/Hesabın dondurulmuş/).waitFor();
      const p6 = await (await browser.newContext()).newPage();
      await p6.goto(`${BASE}/${A.user}`); await p6.getByText("Bu profil şu an mesaj almıyor").first().waitFor(); assert.equal(await p6.getByRole("textbox").count(), 0);
      await pa.getByRole("button", { name: "Hesabı yeniden etkinleştir" }).click(); await pa.getByText("Ali V.").first().waitFor();
      await p6.reload(); await p6.getByRole("heading", { name: "Ali V.", level: 2 }).waitFor(); await p6.context().close();
    });
    await step("hesap silme: yanlış şifre reddedilir, doğru şifreyle hesap silinir ve giriş artık mümkün olmaz", async () => {
      await pa.goto(BASE + "/app/settings");
      await pa.getByLabel("Onay için şifreni gir").fill("yanlisSifre1");
      await pa.getByRole("button", { name: "Hesabımı kalıcı olarak sil" }).click();
      await pa.getByRole("alert").waitFor(); assert.match(await pa.getByRole("alert").innerText(), /hatalı/);
      await pa.getByLabel("Onay için şifreni gir").fill(A.pass);
      await pa.getByRole("button", { name: "Hesabımı kalıcı olarak sil" }).click(); await pa.waitForURL(BASE + "/");
      await pa.goto(BASE + "/app/login"); await pa.getByLabel("E-posta").fill(A.email); await pa.getByLabel("Şifre").fill(A.pass);
      await pa.getByRole("button", { name: "Giriş yap" }).click(); await pa.getByRole("alert").waitFor();
      assert.match(await pa.getByRole("alert").innerText(), /hatalı/);
      const p7 = await (await browser.newContext()).newPage(); await p7.goto(`${BASE}/${A.user}`);
      await p7.getByText(/bulunamadı/).waitFor(); await p7.context().close();
    });
    await step("Hosting CSP altında ihlal yok (kullanıcı + admin siteleri)", async () => { assert.deepEqual(cspViolations, []); });
    await step("sayfada yakalanmamış JavaScript hatası yok", async () => { assert.deepEqual(errors, []); });
  } finally { await browser.close(); server.kill(); adminServer.kill(); }
  const failed = results.filter((r) => r[1] !== "OK");
  console.log(`\nE2E: ${results.length - failed.length}/${results.length} başarılı`);
  process.exit(failed.length ? 1 : 0);
})();
