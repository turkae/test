// NGL eşitleme E2E: kayıt sihirbazı canlı kontrolleri, kullanıcıya özel bağlantıdan mesaj teslimi, tema, gelen kutusu, Seçenekler/Ayarlar.
// Çalıştırma: cd ../firebase && NODE_PATH=$(npm root -g) firebase emulators:exec --only auth,firestore --project demo-shadow "node ../web/e2e/ngl.cjs"
const { chromium } = require("playwright");
const { spawn } = require("node:child_process");
const assert = require("node:assert/strict");
const OUT = process.env.SHOTS || "";
const BASE = "http://127.0.0.1:4173";
const FS = "http://127.0.0.1:8080/v1/projects/demo-shadow/databases/(default)/documents";
const uniq = Date.now().toString(36).slice(-5);
const A = { user: `ali_${uniq}`, email: `ali${uniq}@test.dev` }, B = { user: `bob_${uniq}`, email: `bob${uniq}@test.dev` };
const results = [];
const step = async (n, fn) => { try { await fn(); results.push(1); console.log("  ✓", n); } catch (e) { console.log("  ✗", n, "\n    ", e.message.split("\n")[0]); } };
const shot = async (p, n) => { if (OUT) await p.screenshot({ path: `${OUT}/${n}.png` }); };

async function register(page, u, avatarIdx = 0) {
  await page.goto(BASE + "/");
  await page.getByTestId("start").click();
  await page.getByRole("button", { name: "Devam etmek" }).click();
  await page.getByLabel("Kullanıcı adı").fill(u.user);
  await page.getByTestId("username-free").waitFor();
  await page.getByRole("button", { name: "Devam etmek" }).click();
  await page.getByLabel("E-posta").fill(u.email);
  await page.getByRole("button", { name: "Devam etmek" }).click();
  await page.getByRole("radio").nth(avatarIdx).waitFor();
  await page.getByRole("radio").nth(avatarIdx).click();
  await page.getByRole("button", { name: "Hesabı oluştur" }).click();
  await page.waitForURL("**/app/me");
}

(async () => {
  require("node:fs").copyFileSync(__dirname + "/../dist/e2e-admin/admin.html", __dirname + "/../dist/e2e-admin/index.html");
  const adminServer = spawn("npx", ["vite", "preview", "--outDir", "dist/e2e-admin", "--host", "127.0.0.1", "--port", "4174", "--strictPort"], { cwd: __dirname + "/..", stdio: "ignore" });
  const server = spawn("npx", ["vite", "preview", "--outDir", "dist/e2e", "--host", "127.0.0.1", "--port", "4173", "--strictPort"], { cwd: __dirname + "/..", stdio: "ignore" });
  await new Promise((r) => setTimeout(r, 3000));
  const browser = await chromium.launch();
  const mk = () => browser.newContext({ viewport: { width: 400, height: 860 }, isMobile: true, hasTouch: true }).then((c) => c.newPage());
  const pa = await mk(), pb = await mk(), guest = await mk();

  await step("avatar adımı: 12 küçük avatar", async () => {
    await pa.goto(BASE + "/app/register");
    await pa.getByRole("button", { name: "Devam etmek" }).click();
    await pa.getByLabel("Kullanıcı adı").fill(A.user); await pa.getByTestId("username-free").waitFor();
    await pa.getByRole("button", { name: "Devam etmek" }).click();
    await pa.getByLabel("E-posta").fill(A.email);
    await pa.getByRole("button", { name: "Devam etmek" }).click();
    await pa.getByRole("radio").first().waitFor();
    assert.equal(await pa.getByRole("radio").count(), 12);
    const box = await pa.getByRole("radio").first().boundingBox(); assert.ok(box.width <= 48);
    await shot(pa, "E1-avatar");
  });
  await step("A avatar seçip bitirir", async () => { await pa.getByRole("radio").nth(2).click(); await pa.getByRole("button", { name: "Hesabı oluştur" }).click(); await pa.waitForURL("**/app/me"); await shot(pa, "E2-home"); });
  await step("aynı kullanıcı adı yazılırken HEMEN 'alınmış' uyarısı, devam engelli", async () => {
    await pb.goto(BASE + "/app/register");
    await pb.getByRole("button", { name: "Devam etmek" }).click();
    await pb.getByLabel("Kullanıcı adı").fill(A.user);
    await pb.getByTestId("username-taken").waitFor();
    assert.ok(await pb.getByRole("button", { name: "Devam etmek" }).isDisabled());
    await shot(pb, "E3-taken");
  });
  await step("aynı e-posta yazılırken HEMEN 'kayıtlı' uyarısı, devam engelli", async () => {
    await pb.getByLabel("Kullanıcı adı").fill(B.user); await pb.getByTestId("username-free").waitFor();
    await pb.getByRole("button", { name: "Devam etmek" }).click();
    await pb.getByLabel("E-posta").fill(A.email);
    await pb.getByTestId("email-taken").waitFor({ timeout: 8000 });
    assert.ok(await pb.getByRole("button", { name: "Devam etmek" }).isDisabled());
    await shot(pb, "E4-email-taken");
  });
  await step("e-posta kayıtlı (indekste OLMASA bile): Auth reddeder, avatara geçilmez", async () => {
    // Dizin kaydını sil: canlı kontrol "boşta" sanır; yine de Auth reddetmeli (eski hesap senaryosu).
    const h = require("node:crypto").createHash("sha256").update(A.email.toLowerCase()).digest("hex");
    const del = await fetch(`${FS}/email_index/${h}`, { method: "DELETE", headers: { Authorization: "Bearer owner" } }); assert.ok(del.ok);
    const pc = await mk();
    await pc.goto(BASE + "/app/register");
    await pc.getByRole("button", { name: "Devam etmek" }).click();
    await pc.getByLabel("Kullanıcı adı").fill("zz" + B.user.slice(2)); await pc.getByTestId("username-free").waitFor();
    await pc.getByRole("button", { name: "Devam etmek" }).click();
    await pc.getByLabel("E-posta").fill(A.email);
    await pc.getByRole("button", { name: "Devam etmek" }).click();
    await pc.getByText("zaten kayıtlı").first().waitFor();
    assert.equal(await pc.getByRole("radio").count(), 0);
    await shot(pc, "E4b-email-auth-reject");
  });
  await step("B farklı bilgilerle kaydolur", async () => { await register(pb, B, 3); });

  await step("Paylaş!: platform hapı + 4 adımlı Instagram rehberi + son adımda paylaş düğmesi", async () => {
    await pa.goto(pa.url().replace(/\/app\/.*/, "/app/me")); await pa.waitForTimeout(800);
    await shot(pa, "E4c-share-home");
    assert.equal(await pa.locator(".ngl-pf").count(), 0, "platform seçici Paylaş'tan önce görünmemeli");
    await pa.getByTestId("share-btn").click();
    await pa.getByTestId("share-guide").waitFor(); await shot(pa, "E4d-guide1");
    assert.equal(await pa.locator(".sg-box .ngl-pf").count(), 1, "platform seçici rehberin içinde olmalı");
    for (let i = 0; i < 3; i++) { await pa.getByTestId("guide-next").click(); if (i === 1) await shot(pa, "E4e-guide3"); }
    await shot(pa, "E4f-guide4");
    if (!(await pa.getByTestId("guide-go").isVisible())) throw new Error("son adımda paylaş düğmesi yok");
    await pa.keyboard.press("Escape"); await pa.mouse.click(5, 5);
  });
  await step("kart: Aa ile metin kartın üzerinde yazılır; avatar → Profil Resmini Düzenle penceresi; profil istatistikleri gelen kutusuna gider", async () => {
    await pa.goto(pa.url().replace(/\/app\/.*/, "/app/me")); await pa.waitForTimeout(800);
    await pa.getByTestId("edit-text").click();
    const ed = pa.getByTestId("card-prompt-edit"); await ed.waitFor();
    await ed.fill("bana bir sır ver"); await ed.press("Enter"); await pa.waitForTimeout(900);
    await shot(pa, "E4g-inline-edit");
    await pa.getByRole("button", { name: "avatar" }).first().click();
    await pa.getByTestId("photo-dialog").waitFor(); await shot(pa, "E4h-photo-dialog");
    await pa.getByRole("button", { name: "İptal et" }).click();
    await pa.goto(pa.url().replace(/\/app\/.*/, "/app/profile")); await pa.waitForTimeout(600);
    await pa.getByTestId("stat-replies").click(); await pa.waitForURL("**/app/inbox?tab=replied");
  });
  await step("misafir A'nın kart bağlantısından yazar; mesaj YALNIZCA A'ya düşer", async () => {
    await guest.goto(`${BASE}/u/${A.user}?c=tbh`);
    await guest.getByLabel("Mesajın").fill("selam ali, bu bir test mesajıdır");
    await shot(guest, "E5-public");
    await guest.getByRole("button", { name: "Anonim gönder" }).click();
    await guest.waitForTimeout(2500); await shot(guest, "E5b-after-send");
    await guest.getByText("Gönderildi!").waitFor({ timeout: 8000 });
    await pa.goto(BASE + "/app/inbox");
    await pa.getByTestId("inbox-item").first().waitFor();
    assert.equal(await pa.getByTestId("inbox-item").count(), 1);
    assert.match(await pa.getByTestId("inbox-item").first().innerText(), /Yeni ileti!/);
    assert.ok(await pa.getByTestId("tab-unread").isVisible());
    await shot(pa, "E6-inbox");
    await pb.goto(BASE + "/app/inbox"); await pb.waitForTimeout(1500);
    assert.equal(await pb.getByTestId("inbox-item").count(), 0);
    assert.ok(await pb.getByTestId("inbox-empty").isVisible());
  });
  await step("mesaj açılınca alt sayfa, okundu olur", async () => {
    await pa.getByTestId("inbox-item").first().click();
    await pa.getByTestId("msg-body").waitFor();
    assert.match(await pa.getByTestId("msg-body").innerText(), /selam ali/);
    await pa.waitForTimeout(600); await shot(pa, "E7-detail");
    await pa.getByTestId("msg-options").click(); await pa.waitForTimeout(300); await shot(pa, "E7b-options"); await pa.keyboard.press("Escape");
    await pa.mouse.click(200, 60);
    await pa.getByTestId("detail-close").click();
    await pa.waitForTimeout(800);
    assert.doesNotMatch(await pa.getByTestId("inbox-item").first().innerText(), /Yeni ileti!/);
  });
  await step("SHADOW YÖNETİM duyurusu gelen kutusunda rozetle görünür, dokununca okundu olur; zar hazır soru yazar", async () => {
    const r = await fetch(`${FS}/broadcasts/bc1`, { method: "PATCH", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" }, body: JSON.stringify({ fields: { title: { stringValue: "Bakım duyurusu" }, body: { stringValue: "Bu gece kısa bir bakım var." }, createdAt: { timestampValue: new Date().toISOString() }, auditId: { stringValue: "x" } } }) });
    assert.ok(r.ok);
    await pa.goto(pa.url().replace(/\/app\/.*/, "/app/inbox")); await pa.waitForTimeout(1500);
    const note = pa.getByTestId("admin-note").first(); await note.waitFor();
    assert.match(await note.innerText(), /SHADOW YÖNETİM[\s\S]*Bakım duyurusu/);
    await shot(pa, "E7c-admin-note");
    assert.ok(await pa.getByTestId("tab-unread").count() > 0);
    await note.click(); await pa.waitForTimeout(600);
    assert.equal(await pa.getByTestId("tab-unread").count(), 0);
    await pa.goto(pa.url().replace(/\/app\/.*/, "/app/me")); await pa.waitForTimeout(800);
    const before = await pa.getByTestId("card-prompt").first().innerText();
    await pa.getByTestId("roll-prompt").click(); await pa.waitForTimeout(1200);
    assert.notEqual(await pa.getByTestId("card-prompt").first().innerText(), before);
    await shot(pa, "E7d-dice");
  });
  await step("tema seçilir: tüm arayüz tonu + ziyaretçi sayfası (kartta büyük başlık YOK)", async () => {
    await pa.goto(BASE + "/app/me");
    await pa.getByTestId("edit-card").click();
    await pa.waitForFunction(() => document.documentElement.dataset.tint === "1");
    assert.equal(await pa.getByTestId("theme-mark").count(), 0, "kartta büyük başlık olmamalı");
    assert.equal(await pa.evaluate(() => document.documentElement.dataset.tint), "1");
    await shot(pa, "E8-theme");
    await guest.goto(`${BASE}/u/${A.user}`);
    assert.equal(await guest.getByTestId("theme-mark").count(), 0);
    await shot(guest, "E9-public-theme");
  });
  await step("Seçenekler sayfası: admin olmayan hesapta Komuta Merkezi YOK", async () => {
    await pa.goto(BASE + "/app/me");
    await pa.getByRole("button", { name: "Menü" }).click();
    await pa.getByTestId("options-sheet").waitFor();
    assert.equal(await pa.getByTestId("open-admin").count(), 0);
    await shot(pa, "E10-options");
  });
  await step("Ayarlar: gruplar, duraklat, engel listesi", async () => {
    await pa.goto(BASE + "/app/settings");
    await pa.getByText("Güvenlik kontrolleri").waitFor();
    await pa.getByTestId("row-blocked").click();
    await pa.getByTestId("no-blocked").waitFor();
    await shot(pa, "E11-settings");
    await pa.getByRole("switch", { name: "Bağlantımı duraklat" }).click();
    await pa.waitForTimeout(1200);
    await guest.goto(`${BASE}/u/${A.user}`);
    await guest.getByText(/şu an mesaj almıyor/i).waitFor();
    await pa.getByRole("switch", { name: "Bağlantımı duraklat" }).click();
  });
  await step("Süper admin hesabında Seçenekler'de Komuta Merkezi kartı görünür", async () => {
    const code = await pb.evaluate(() => localStorage.getItem("shadow.recovery"));
    const su = await (await fetch("http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=fake-key", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: B.email, password: code, returnSecureToken: true }) })).json();
    const uidB = su.localId; assert.ok(uidB);
    const r = await fetch(`${FS}/admin_allowlist/${uidB}`, { method: "PATCH", headers: { Authorization: "Bearer owner", "Content-Type": "application/json" }, body: JSON.stringify({ fields: { addedAt: { timestampValue: new Date().toISOString() } } }) });
    assert.ok(r.ok);
    await pb.goto(BASE + "/app/me");
    await pb.getByRole("button", { name: "Menü" }).click();
    await pb.getByTestId("open-admin").waitFor();
    await shot(pb, "E12-admin-options");
    // Tek dokunuşla geçiş: kayıtlı şifre ile Komuta Merkezi AÇILIR (giriş formu görünmez)
    await pb.getByTestId("open-admin").click();
    await pb.waitForURL("http://127.0.0.1:4174/**", { timeout: 15000 });
    await pb.getByTestId("back-to-app").waitFor({ timeout: 15000 });
    assert.equal(await pb.getByLabel("Şifre").count(), 0, "giriş formu görünmemeli");
    assert.equal(pb.url().includes("sso"), false, "şifre adres çubuğunda kalmamalı");
    await shot(pb, "E13-admin-sso");
    // Uygulamaya dön butonu çalışır
    await pb.getByTestId("back-to-app").click(); await pb.waitForURL("http://127.0.0.1:4173/**", { timeout: 15000 });
    // Bu cihazda kayıtlı şifre yoksa bir kez sorulur, sonra geçer
    await pb.evaluate(() => localStorage.removeItem("shadow.recovery"));
    await pb.goto(BASE + "/app/me"); await pb.getByRole("button", { name: "Menü" }).click();
    await pb.getByTestId("open-admin").click();
    await pb.getByTestId("sso-ask").waitFor();
    await pb.getByPlaceholder("Şifre / kurtarma kodu").fill("yanlis-sifre"); await pb.getByRole("button", { name: "Aç", exact: true }).click();
    await pb.getByText("Şifre eşleşmedi").waitFor();
    await pb.getByPlaceholder("Şifre / kurtarma kodu").fill(code); await pb.getByRole("button", { name: "Aç", exact: true }).click();
    await pb.waitForURL("http://127.0.0.1:4174/**", { timeout: 15000 });
    await pb.getByTestId("back-to-app").waitFor({ timeout: 15000 });
  });

  await browser.close(); server.kill(); adminServer.kill();
  console.log(`\nNGL E2E: ${results.length}/15 başarılı`);
  process.exit(results.length === 15 ? 0 : 1);
})();
