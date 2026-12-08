import { useEffect, useState, type ReactNode } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { changeUsername, deleteAccount, freezeAccount, logout, updateProfile, updateSettings } from "../../shared/auth/accountService";
import type { UserSettings } from "../../shared/domain/types";
import { getLocale, t, type MessageKey } from "../../shared/i18n";
import { useLocale } from "../../shared/i18n/useLocale";
import { listBlocked, unblockById, type BlockedView } from "../../shared/messages/messageService";
import { useAuth } from "../auth/AuthContext";
import { Alert, Button, Field, errorText } from "../components/ui";
import { adminUrl } from "../components/HomeTop";
import { getHiddenWords, getLinkFilter, getRecovery, setHiddenWords, setLinkFilter } from "../ngl/local";
import { ago } from "../ngl/time";

const L = (tr: string, en: string) => (getLocale() === "tr" ? tr : en);

/** Açılır satır (NGL ayar listesi). */
function Row({ id, title, open, onToggle, children, tone }: { id: string; title: string; open: string | null; onToggle: (id: string) => void; children?: ReactNode; tone?: "danger" }) {
  const on = open === id;
  return (
    <div className={`ngl-acc${on ? " open" : ""}${tone ? ` ${tone}` : ""}`}>
      <button type="button" className="ngl-opt-row" aria-expanded={on} data-testid={`row-${id}`} onClick={() => onToggle(id)}><span>{title}</span><i>{on ? "⌃" : "›"}</i></button>
      {on ? <div className="ngl-acc-body stack">{children}</div> : null}
    </div>
  );
}
const Switch = ({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: (v: boolean) => void; disabled?: boolean }) => (
  <button type="button" role="switch" aria-checked={on} aria-label={label} disabled={disabled} className={`ngl-switch${on ? " on" : ""}`} onClick={() => onChange(!on)}><i /></button>
);

export function SettingsPage() {
  const { phase, account, deps, refresh } = useAuth();
  const nav = useNavigate();
  const { locale, setLocale } = useLocale();
  const [open, setOpen] = useState<string | null>(null);
  const toggle = (id: string) => setOpen((o) => (o === id ? null : id));
  const [newName, setNewName] = useState(""); const [nameMsg, setNameMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null); const [setMsg, setSetMsg] = useState<string | null>(null);
  const [pw, setPw] = useState(""); const [delErr, setDelErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [words, setWords] = useState<string[]>(getHiddenWords()); const [word, setWord] = useState("");
  const [links, setLinks] = useState(getLinkFilter());
  const [blocked, setBlocked] = useState<BlockedView[] | null>(null); const [blockErr, setBlockErr] = useState<string | null>(null);
  const [pauseErr, setPauseErr] = useState<string | null>(null);
  const uid = account?.uid;
  useEffect(() => {
    if (open !== "blocked" || !deps || !uid) return;
    let alive = true;
    listBlocked(deps, uid).then((b) => { if (alive) { setBlocked(b); setBlockErr(null); } }).catch((e) => { if (alive) setBlockErr(errorText(e)); });
    return () => { alive = false; };
  }, [open, deps, uid]);
  // Silme alanı: bu cihazda kayıtlı kurtarma kodu varsa şifre olarak önceden doldurulur.
  useEffect(() => { if (open === "delete" && pw === "") setPw(getRecovery()); }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  if (phase === "signedOut") return <Navigate to="/app/login" replace />;
  if (phase !== "ready" || !account || !deps) return <p className="sh-muted ngl-pad">{t("common.loading")}</p>;
  const active = account.user.status === "active";
  const cur = settings ?? account.user.settings;
  const accepting = account.profile?.privacy.acceptingMessages ?? true;
  const addWord = () => { const w = word.trim().slice(0, 30); if (!w || words.some((x) => x.toLowerCase() === w.toLowerCase()) || words.length >= 50) { setWord(""); return; } const n = [...words, w]; setWords(n); setHiddenWords(n); setWord(""); };
  const dropWord = (w: string) => { const n = words.filter((x) => x !== w); setWords(n); setHiddenWords(n); };

  return (
    <div className="ngl-set">
      <header className="ngl-set-top">
        <Link to="/app/me" className="ngl-round" aria-label={L("Geri", "Back")}>‹</Link>
        <h1>{t("settings.title")}</h1>
        <span className="ngl-round ghost" aria-hidden="true" />
      </header>
      {!active ? <div className="ngl-set-pad"><Alert kind="info">{t(`account.notice.${account.user.status === "frozen" ? "frozen" : account.user.status}` as MessageKey)}</Alert></div> : null}

      {account.premiumSource === "admin" ? (
        <a className="ngl-cmd ngl-set-cmd" href={adminUrl()} data-testid="open-admin-settings">
          <span className="ngl-cmd-ic" aria-hidden="true">🛰️</span>
          <span><strong>{L("Komuta Merkezi", "Command Center")}</strong><small>{L("Süper Admin arayüzüne geç", "Switch to the Super Admin interface")}</small></span>
          <span className="ngl-cmd-go" aria-hidden="true">›</span>
        </a>
      ) : null}

      <h3 className="ngl-set-h">{L("Tercihler", "Preferences")}</h3>
      <div className="ngl-opt-group">
        <Row id="notify" title={t("settings.notifications")} open={open} onToggle={toggle}>
          {(["notifyMessages", "notifyGames", "notifySystem", "showAsVisitor"] as const).map((k) => (
            <label key={k} className="ngl-chk-row"><span>{t(`settings.${k}` as MessageKey)}</span><Switch on={cur[k]} label={t(`settings.${k}` as MessageKey)} disabled={!active} onChange={(v) => setSettings({ ...cur, [k]: v })} /></label>
          ))}
          {setMsg ? <Alert kind="ok">{setMsg}</Alert> : null}
          <Button disabled={!active || !settings} onClick={async () => { try { await updateSettings(deps, account.uid, { settings: cur }); setSetMsg(t("common.saved")); setSettings(null); await refresh(); } catch (e) { setSetMsg(errorText(e)); } }}>{t("common.save")}</Button>
        </Row>
        <Row id="look" title={L("Görünüm", "Appearance")} open={open} onToggle={toggle}>
          <div className="ngl-chk-row"><span>{L("Dil", "Language")}</span>
            <button type="button" className="ngl-pill-btn" onClick={() => setLocale(locale === "tr" ? "en" : "tr")}>{locale === "tr" ? "English" : "Türkçe"}</button></div>
          <p className="sh-muted">{L("Kart tasarımını ana ekranda 🎨 simgesinden değiştirirsin; tüm arayüz seçtiğin kartın renklerine boyanır.", "Change your card style from the 🎨 icon on the home screen; the whole interface follows your card's colors.")}</p>
          <Link to="/app/me" className="ngl-pill-btn">{L("Kartı düzenle", "Edit card")}</Link>
        </Row>
        <Row id="username" title={t("settings.username.title")} open={open} onToggle={toggle}>
          <div className="sh-muted">@{account.user.username}</div>
          <Field label={t("auth.username")} hint={t("auth.usernameHint")} value={newName} onChange={(e) => setNewName(e.target.value)} disabled={!active} />
          <small className="sh-muted">{t("settings.username.hint")}</small>
          {nameMsg ? <Alert kind={nameMsg.ok ? "ok" : "error"}>{nameMsg.text}</Alert> : null}
          <Button disabled={!active || !newName} onClick={async () => {
            setNameMsg(null);
            try { await changeUsername(deps, account.uid, newName, account.user); setNameMsg({ ok: true, text: t("common.saved") }); setNewName(""); await refresh(); } catch (e) { setNameMsg({ ok: false, text: errorText(e) }); }
          }}>{t("settings.username.submit")}</Button>
        </Row>
      </div>

      <h3 className="ngl-set-h">{L("Güvenlik kontrolleri", "Safety controls")}</h3>
      <div className="ngl-opt-group">
        <Row id="words" title={L("Gizli kelimeler", "Hidden words")} open={open} onToggle={toggle}>
          <p className="sh-muted">{L("Bu kelimeleri içeren mesajlar gelen kutunda gizlenir. Liste yalnızca bu cihazda saklanır.", "Messages containing these words are hidden in your inbox. The list is stored on this device only.")}</p>
          <div className="row"><input className="ngl-input" aria-label={L("Gizlenecek kelime", "Word to hide")} maxLength={30} value={word} onChange={(e) => setWord(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addWord(); } }} />
            <Button type="button" disabled={word.trim() === ""} onClick={addWord}>{L("Ekle", "Add")}</Button></div>
          <div className="chip-row" data-testid="hidden-words">{words.map((w) => <button key={w} type="button" className="chip on" aria-label={`${w} ✕`} onClick={() => dropWord(w)}>{w} ✕</button>)}</div>
        </Row>
        <Row id="blocked" title={L("Engellenmiş kullanıcılar", "Blocked users")} open={open} onToggle={toggle}>
          {blockErr ? <Alert>{blockErr}</Alert> : null}
          {blocked === null && !blockErr ? <p className="sh-muted">{t("common.loading")}</p> : null}
          {blocked !== null && blocked.length === 0 ? <p className="sh-muted" data-testid="no-blocked">{L("Engellediğin kimse yok.", "You have not blocked anyone.")}</p> : null}
          {blocked?.map((b, i) => (
            <div key={b.id} className="ngl-chk-row" data-testid="blocked-item"><span>{L("Anonim", "Anonymous")} #{blocked.length - i} <small className="sh-muted">· {ago(b.at, getLocale())}</small></span>
              <Button variant="ghost" type="button" onClick={async () => { try { await unblockById(deps, b.id); setBlocked((x) => (x ?? []).filter((y) => y.id !== b.id)); } catch (e) { setBlockErr(errorText(e)); } }}>{t("inbox.unblock")}</Button></div>
          ))}
        </Row>
        <div className="ngl-opt-row static"><span>{L("Bağlantımı duraklat", "Pause my link")}<small className="ngl-sub-s">{accepting ? L("Mesaj alıyorsun", "Receiving messages") : L("Duraklatıldı — kimse mesaj gönderemez", "Paused — nobody can send messages")}</small></span>
          <Switch on={!accepting} label={L("Bağlantımı duraklat", "Pause my link")} disabled={!active || !account.profile}
            onChange={async (v) => { setPauseErr(null); try { await updateProfile(deps, account.uid, { privacy: { ...account.profile!.privacy, acceptingMessages: !v } }); await refresh(); } catch (e) { setPauseErr(errorText(e)); } }} /></div>
        {pauseErr ? <div className="ngl-set-pad"><Alert>{pauseErr}</Alert></div> : null}
        <Row id="filter" title={L("Gelişmiş mesaj filtreleme", "Advanced message filtering")} open={open} onToggle={toggle}>
          <label className="ngl-chk-row"><span>{L("Bağlantı içeren mesajları gizle", "Hide messages containing links")}</span><Switch on={links} label={L("Bağlantı içeren mesajları gizle", "Hide messages containing links")} onChange={(v) => { setLinks(v); setLinkFilter(v); }} /></label>
          <p className="sh-muted">{L("Spam ve reklam bağlantıları gelen kutunda görünmez. Tercih bu cihaza özeldir.", "Spam and ad links stay out of your inbox. This preference is per device.")}</p>
        </Row>
      </div>

      <h3 className="ngl-set-h">{L("Daha fazla", "More")}</h3>
      <div className="ngl-opt-group">
        <Row id="help" title={L("Yardıma ihtiyacım var", "I need help")} open={open} onToggle={toggle}>
          <p><strong>{L("Mesaj gelmiyor?", "No messages?")}</strong><br />{L("Bağlantını paylaştığından ve “Bağlantımı duraklat”ın kapalı olduğundan emin ol; ardından “mesajla” sekmesini yenile.", "Make sure you shared your link and “Pause my link” is off, then refresh the inbox tab.")}</p>
          <p><strong>{L("Şifremi unuttum", "Forgot my password")}</strong><br />{L("Profilindeki kurtarma kodunu kullan ya da giriş ekranındaki “Şifremi unuttum”dan e-postana sıfırlama bağlantısı al.", "Use the recovery code on your profile or request a reset email from “Forgot password”.")}</p>
          <p><strong>{L("Kim gönderdi?", "Who sent it?")}</strong><br />{L("Mesajlar anonimdir. Premium ile yalnızca kaba ipuçları (cihaz türü, kaynak) görürsün.", "Messages are anonymous. Premium only shows coarse hints (device type, source).")}</p>
        </Row>
        <Row id="safety" title={L("Güvenlik kaynakları", "Safety resources")} open={open} onToggle={toggle}>
          <p className="sh-muted">{L("Taciz, tehdit ya da kendine zarar verme düşüncesiyle karşılaşırsan yalnız değilsin:", "If you face harassment, threats or thoughts of self-harm, you are not alone:")}</p>
          <ul className="ngl-list">
            <li><a href="tel:112">112 — {L("Acil Çağrı Merkezi", "Emergency")}</a></li>
            <li><a href="tel:183">183 — {L("Sosyal Destek Hattı", "Social Support Line")}</a></li>
            <li><a href="https://www.ihbarweb.org.tr" target="_blank" rel="noopener noreferrer">ihbarweb.org.tr — {L("Zararlı içerik bildirimi", "Report harmful content")}</a></li>
          </ul>
        </Row>
        <Link className="ngl-opt-row" to="/app/privacy"><span>{L("Kullanım şartları", "Terms of use")}</span><i>›</i></Link>
        <Link className="ngl-opt-row" to="/app/privacy"><span>{L("Gizlilik politikası", "Privacy policy")}</span><i>›</i></Link>
        <Row id="oss" title={L("Açık kaynak lisansları", "Open-source licenses")} open={open} onToggle={toggle}>
          <ul className="ngl-list"><li>React — MIT</li><li>React Router — MIT</li><li>Firebase JS SDK — Apache-2.0</li><li>Vite — MIT</li></ul>
        </Row>
        <Row id="freeze" title={L("Hesabımı dondurmak istiyorum", "I want to freeze my account")} open={open} onToggle={toggle}>
          <p className="sh-muted">{t("settings.freeze.desc")}</p>
          <Button variant="ghost" disabled={!active} onClick={async () => { await freezeAccount(deps, account.uid); await refresh(); nav("/app/me"); }}>{t("settings.freeze.submit")}</Button>
        </Row>
        {account.user.status === "active" || account.user.status === "frozen" ? (
          <Row id="delete" title={L("Hesabı sil", "Delete account")} open={open} onToggle={toggle} tone="danger">
            <p className="sh-muted">{t("settings.delete.desc")}</p>
            <Field label={t("settings.delete.confirm")} type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
            {delErr ? <Alert>{delErr}</Alert> : null}
            <Button variant="danger" disabled={busy || pw.length === 0} onClick={async () => {
              setBusy(true); setDelErr(null);
              try { await deleteAccount(deps, account.uid, pw); nav("/"); } catch (e) { setDelErr(errorText(e)); } finally { setBusy(false); }
            }}>{t("settings.delete.submit")}</Button>
          </Row>
        ) : null}
        <button type="button" className="ngl-opt-row out" onClick={async () => { await logout(deps); nav("/"); }}><span>{t("common.logout")}</span></button>
      </div>
      <p className="ngl-ver">SHADOW</p>
    </div>
  );
}
