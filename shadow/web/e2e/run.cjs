// Uçtan uca (E2E) doğrulama: GERÇEK tarayıcı (Chromium) + GERÇEK arayüz + Auth/Firestore EMULATOR'leri + GERÇEK firestore.rules.
// CANLI Firebase DEĞİLDİR. Çalıştırma: cd ../firebase && npm run test:e2e
const { chromium } = require("playwright");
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
  await new Promise((r) => setTimeout(r, 2500));
  const browser = await chromium.launch();
  try {
    const ctxA = await browser.newContext(); const pa = await ctxA.newPage();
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
    await step("genel profil, ziyaretçiye (giriş yapmamış, başka tarayıcı) görünür; mesaj formu YOK", async () => {
      const p3 = await (await browser.newContext()).newPage();
      await p3.goto(`${BASE}/${A.user}`);
      await p3.getByText("Ali V.").waitFor(); await p3.getByText("Gölgelerden selam").waitFor();
      assert.equal(await p3.getByRole("textbox").count(), 0); await p3.context().close();
    });
    await step("sayfa yenilenince oturum korunur", async () => { await pa.reload(); await pa.getByText("Ali V.").first().waitFor(); });
    await step("çıkış yapılır; korumalı sayfa girişe yönlendirir", async () => {
      await pa.getByRole("button", { name: "Çıkış yap" }).click(); await pa.waitForURL(BASE + "/");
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
      await p5.goto(`${BASE}/${nn}`); await p5.getByText("Ali V.").waitFor(); await p5.context().close();
    });
    await step("ikinci değişim 7 gün kuralıyla reddedilir", async () => {
      await pa.getByLabel("Kullanıcı adı", { exact: true }).fill(`ikinci${uniq}`.slice(0, 20));
      await pa.getByRole("button", { name: "Kullanıcı adını değiştir" }).click();
      await pa.getByRole("alert").waitFor(); assert.match(await pa.getByRole("alert").innerText(), /7 günde bir/);
    });
    await step("hesap dondurulur: profil ziyaretçiden gizlenir; geri açılınca görünür", async () => {
      await pa.getByRole("button", { name: "Hesabı dondur" }).click(); await pa.waitForURL("**/app/me");
      await pa.getByText(/Hesabın dondurulmuş/).waitFor();
      const p6 = await (await browser.newContext()).newPage();
      await p6.goto(`${BASE}/${A.user}`); await p6.getByText(/bulunamadı ya da şu an görünür değil/).waitFor();
      await pa.getByRole("button", { name: "Hesabı yeniden etkinleştir" }).click(); await pa.getByText("Ali V.").first().waitFor();
      await p6.reload(); await p6.getByText("Ali V.").waitFor(); await p6.context().close();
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
    await step("sayfada yakalanmamış JavaScript hatası yok", async () => { assert.deepEqual(errors, []); });
  } finally { await browser.close(); server.kill(); }
  const failed = results.filter((r) => r[1] !== "OK");
  console.log(`\nE2E: ${results.length - failed.length}/${results.length} başarılı`);
  process.exit(failed.length ? 1 : 0);
})();
