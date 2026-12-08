import { useState } from "react";
import { createPublicSettings, clearAllLogs, deleteBroadcast, listBroadcasts, sendBroadcast, clearOldLogs, getPublicSettings, importGames, listGames, parseSeed, saveGame, setGameEnabled, updatePublicSettings, type GameInput, type GameRow } from "../adminService";
import { ActionStatus, ConfirmButton, Field, fmt, Notice, Panel, Trust, useAction, useAdmin, useLoad } from "../ui";

const EMPTY: GameInput = { slug: "", kind: "pack", titleTr: "", titleEn: "", descTr: "", descEn: "", tier: "premium", enabled: true, order: 20, questions: [] };

export function GamesAdmin() {
  const { deps, guard } = useAdmin();
  const list = useLoad(() => listGames(deps), [deps]);
  const a = useAction();
  const [form, setForm] = useState<GameInput | null>(null);
  const [qText, setQText] = useState("");
  const edit = (g: GameRow | null) => {
    const f: GameInput = g ? { slug: g.slug, kind: g.kind, titleTr: g.titleTr, titleEn: g.titleEn, descTr: g.descTr, descEn: g.descEn, tier: g.tier, enabled: g.enabled, order: g.order, questions: g.questions } : EMPTY;
    setForm(f); setQText(f.questions.join("\n"));
  };
  const set = <K extends keyof GameInput>(k: K, v: GameInput[K]) => setForm((f) => (f ? { ...f, [k]: v } : f));
  const onFile = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    await a.run(async () => { const games = parseSeed(text); await guard(() => importGames(deps, games)); list.reload(); }, "Tohum dosyası içe aktarıldı.");
  };
  return (
    <Panel title="Oyun Yönetimi" testId="games-admin">
      <Notice>Yerleşik 5 ücretsiz mod burada yönetilmez (kural düzeyinde sabittir). Premium paket içeriği yalnızca Premium'a açıktır; vitrin (`game_catalog`) herkese açıktır ve soru içermez. Soru biçimi: <code>Türkçe ‖ English</code>, satır başına bir soru.</Notice>
      <ActionStatus a={a} />
      {list.error ? <Notice kind="error">{list.error}</Notice> : null}
      <div className="hud-row">
        <button className="hud-btn" onClick={() => edit(null)}>Yeni paket</button>
        <label className="hud-btn ghost">Tohum JSON içe aktar<input type="file" accept="application/json,.json" aria-label="Tohum JSON dosyası" className="hud-file" onChange={(e) => { void onFile(e.target.files?.[0]); e.target.value = ""; }} /></label>
      </div>
      <ul className="hud-list" data-testid="game-rows">
        {(list.data ?? []).map((g) => (
          <li key={g.slug}>
            <b>{g.titleTr || g.slug}</b> <span className="hud-badge">{g.tier}</span> <span className={`hud-badge ${g.enabled ? "ok" : ""}`}>{g.enabled ? "etkin" : "kapalı"}</span>
            <div className="hud-muted hud-wrap">{g.slug} · {g.questions.length} soru · içerik {g.hasContent ? "var" : "yok"} · vitrin {g.hasShowcase ? "var" : "yok"}</div>
            <div className="hud-row">
              <button className="hud-btn ghost" onClick={() => edit(g)}>Düzenle</button>
              <ConfirmButton label={g.enabled ? "Kapat" : "Etkinleştir"} confirmLabel="Onayla" disabled={a.busy} onConfirm={async () => { if (await a.run(() => guard(() => setGameEnabled(deps, g, !g.enabled)), "Güncellendi.")) list.reload(); }} />
            </div>
          </li>
        ))}
        {!list.loading && (list.data ?? []).length === 0 ? <li className="hud-muted">Henüz Firestore'da paket yok. Tohum JSON içe aktarabilirsiniz.</li> : null}
      </ul>
      {form ? (
        <form className="hud-form" data-testid="game-form" onSubmit={(e) => { e.preventDefault(); void a.run(async () => { await guard(() => saveGame(deps, { ...form, questions: qText.split("\n").map((s) => s.trim()).filter(Boolean) })); list.reload(); setForm(null); }, "Kaydedildi."); }}>
          <Field label="Kısa ad (slug)"><input aria-label="slug" value={form.slug} onChange={(e) => set("slug", e.target.value)} /></Field>
          <Field label="Başlık (TR)"><input aria-label="Başlık TR" value={form.titleTr} onChange={(e) => set("titleTr", e.target.value)} /></Field>
          <Field label="Başlık (EN)"><input aria-label="Başlık EN" value={form.titleEn} onChange={(e) => set("titleEn", e.target.value)} /></Field>
          <Field label="Tanıtım (TR)"><input aria-label="Tanıtım TR" value={form.descTr} onChange={(e) => set("descTr", e.target.value)} /></Field>
          <Field label="Tanıtım (EN)"><input aria-label="Tanıtım EN" value={form.descEn} onChange={(e) => set("descEn", e.target.value)} /></Field>
          <Field label="Kademe"><select aria-label="Kademe" value={form.tier} onChange={(e) => set("tier", e.target.value as GameInput["tier"])}><option value="premium">Premium</option><option value="free">Ücretsiz</option></select></Field>
          <Field label="Sıra"><input aria-label="Sıra" inputMode="numeric" value={form.order} onChange={(e) => set("order", Number(e.target.value.replace(/\D/g, "")) || 0)} /></Field>
          <label className="hud-check"><input type="checkbox" checked={form.enabled} onChange={(e) => set("enabled", e.target.checked)} /> Etkin</label>
          <Field label={`Sorular (${qText.split("\n").filter((s) => s.trim()).length}/50)`}><textarea aria-label="Sorular" rows={8} value={qText} onChange={(e) => setQText(e.target.value)} /></Field>
          <div className="hud-row"><button className="hud-btn" type="submit" disabled={a.busy}>Kaydet</button><button className="hud-btn ghost" type="button" onClick={() => setForm(null)}>Vazgeç</button></div>
        </form>
      ) : null}
    </Panel>
  );
}

/** "SHADOW YÖNETİM" toplu duyurusu: tüm kayıtlı kullanıcıların gelen kutusunun en üstünde özel yönetici rozetiyle görünür. */
function BroadcastPanel() {
  const { deps, guard } = useAdmin();
  const list = useLoad(() => listBroadcasts(deps), [deps]);
  const a = useAction();
  const [title, setTitle] = useState("SHADOW YÖNETİM"); const [body, setBody] = useState("");
  return (
    <Panel title="Tüm kullanıcılara duyuru" testId="broadcast">
      <p className="hud-muted">Gönderilen mesaj her kullanıcının gelen kutusunda "SHADOW YÖNETİM" rozetiyle görünür ve okunmamış sayacına eklenir. Tek kullanıcıya mesaj için Kullanıcılar sayfasını kullan.</p>
      <ActionStatus a={a} />
      <Field label="Başlık (en çok 80)"><input aria-label="Duyuru başlığı" value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} /></Field>
      <Field label={`Mesaj (${body.length}/300)`}><textarea aria-label="Duyuru mesajı" rows={3} value={body} maxLength={300} onChange={(e) => setBody(e.target.value)} /></Field>
      <ConfirmButton label="Herkese gönder" confirmLabel="Onayla: tüm kullanıcılara gönder" disabled={a.busy || !title.trim() || !body.trim()} testId="send-broadcast"
        onConfirm={async () => { if (await a.run(() => guard(() => sendBroadcast(deps, title, body)), "Duyuru gönderildi.")) { setBody(""); list.reload(); } }} />
      <ul className="hud-list" data-testid="broadcast-list">
        {(list.data ?? []).map((b) => (
          <li key={b.id}><b>{b.title}</b> <span className="hud-muted">{fmt(b.createdAt)}</span><div className="hud-wrap">{b.body}</div>
            <ConfirmButton label="Sil" danger disabled={a.busy} onConfirm={async () => { if (await a.run(() => guard(() => deleteBroadcast(deps, b.id)), "Duyuru silindi.")) list.reload(); }} /></li>
        ))}
        {!list.loading && (list.data ?? []).length === 0 ? <li className="hud-muted">Henüz duyuru yok.</li> : null}
      </ul>
    </Panel>
  );
}

export function SettingsPage() {
  const { deps, guard } = useAdmin();
  const s = useLoad(() => getPublicSettings(deps), [deps]);
  const a = useAction();
  const [draft, setDraft] = useState<{ dev: boolean; maint: boolean; text: string; reg: boolean } | null>(null);
  const [days, setDays] = useState("30");
  const cur = s.data;
  const d = draft ?? (cur ? { dev: cur.premiumDevMode, maint: cur.maintenance, text: cur.announcement, reg: cur.registrationsOpen } : null);
  return (<>
    <Panel title="Sistem Ayarları" testId="settings">
      {s.error ? <Notice kind="error">{s.error}</Notice> : null}
      {!s.loading && !cur && !s.error ? (
        <div className="hud-form" data-testid="settings-setup">
          <b>Sistem ayarları henüz oluşturulmamış</b>
          <p className="hud-muted">Bakım modu, duyuru ve yeni kayıt anahtarı için tek seferlik kurulum gerekir. Güvenli varsayılanlarla (ortam: production, bakım kapalı, kayıt açık) oluşturulur.</p>
          <ActionStatus a={a} />
          <ConfirmButton label="Ayarları oluştur" confirmLabel="Onayla ve oluştur" disabled={a.busy} testId="create-settings" onConfirm={async () => { if (await a.run(() => guard(() => createPublicSettings(deps)), "Ayarlar oluşturuldu.")) s.reload(); }} />
        </div>
      ) : null}
      {cur && d ? (
        <>
          <dl className="hud-dl">
            <div className="hud-kv"><dt>Ortam</dt><dd data-testid="env">{cur.environment} <Trust kind="server" /></dd></div>
            <div className="hud-kv"><dt>Son güncelleme</dt><dd>{fmt(cur.updatedAt)}</dd></div>
          </dl>
          <Notice>"Ortam" panelden değiştirilemez (kural). Geliştirme Premium modu yalnızca <b>development</b> ortamında açılabilir; üretimde açık olsa bile yetki vermez.</Notice>
          <ActionStatus a={a} />
          <label className="hud-check"><input type="checkbox" aria-label="Geliştirme Premium modu" checked={d.dev} disabled={cur.environment !== "development"} onChange={(e) => setDraft({ ...d, dev: e.target.checked })} /> Geliştirme Premium modu (premiumDevMode)</label>
          <label className="hud-check"><input type="checkbox" aria-label="Bakım modu" checked={d.maint} onChange={(e) => setDraft({ ...d, maint: e.target.checked })} /> Bakım modu (açıkken kullanıcı sitesi ve Android uygulaması tam ekran "Bakımdayız" ekranı gösterir)</label>
          <label className="hud-check"><input type="checkbox" aria-label="Yeni kayıtlar açık" checked={d.reg} onChange={(e) => setDraft({ ...d, reg: e.target.checked })} /> Yeni kayıtlar açık (kapalıyken kurallar yeni hesap oluşturmayı reddeder)</label>
          <Field label="Duyuru (en çok 200 karakter; boş = yok)"><input aria-label="Duyuru" value={d.text} maxLength={200} onChange={(e) => setDraft({ ...d, text: e.target.value })} /></Field>
          <ConfirmButton label="Ayarları kaydet" confirmLabel="Onayla ve kaydet" disabled={a.busy || !draft} testId="save-settings"
            onConfirm={async () => { if (await a.run(() => guard(() => updatePublicSettings(deps, { premiumDevMode: d.dev, maintenance: d.maint, announcement: d.text, registrationsOpen: d.reg })), "Ayarlar kaydedildi.")) { setDraft(null); s.reload(); } }} />
          <h3>Telemetri kayıtlarını temizle</h3>
          <div className="hud-row">
            <Field label="Şu kadar günden eski (0 = hepsi)"><input aria-label="Temizleme günü" value={days} inputMode="numeric" onChange={(e) => setDays(e.target.value.replace(/\D/g, ""))} /></Field>
            <ConfirmButton label="Eski logları temizle" danger disabled={a.busy || days === ""} testId="clear-logs"
              onConfirm={async () => { await a.run(() => guard(async () => { const r = await clearOldLogs(deps, Number(days)); setDays(days); return r; }), "Temizleme tamamlandı (tek seferde en çok ~450 kayıt; gerekirse tekrar çalıştırın)."); }} />
          </div>
          <div className="hud-row">
            <ConfirmButton label="TÜM logları temizle" danger disabled={a.busy} testId="clear-all-logs" prompt="Tamamı silinecek, emin misiniz?" confirmLabel="Evet, hepsini sil"
              onConfirm={async () => { await a.run(() => guard(async () => { await clearAllLogs(deps); }), "Tüm telemetri kayıtları silindi."); }} />
          </div>
          <p className="hud-muted">Oturum, olay ve gönderen telemetrisi silinir. Denetim (audit) ve güvenlik olayı kayıtları silinemez (kurallar).</p>
        </>
      ) : null}
    </Panel>
    <BroadcastPanel />
  </>);
}
