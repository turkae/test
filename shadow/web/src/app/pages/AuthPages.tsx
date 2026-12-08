import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { completeRegistration, isEmailTaken, isUsernameTaken, loginWithIdentifier, quickRegister, requestPasswordReset, updateProfile } from "../../shared/auth/accountService";
import { AccountError } from "../../shared/auth/errors";
import { validateEmail, validateUsername } from "../../shared/domain/validators";
import { PlatformIcon } from "../components/PlatformIcon";
import { getPlatform, newRecoveryCode, setFlag, setPlatform, setRecovery } from "../ngl/local";
import { ngl, PLATFORMS, type Platform } from "../ngl/strings";
import { t, type MessageKey } from "../../shared/i18n";
import { useLocale } from "../../shared/i18n/useLocale";
import { useAuth } from "../auth/AuthContext";
import { Alert, Avatar, AvatarPicker, Button, Field, errorText } from "../components/ui";
import { logEvent } from "../../shared/telemetry/telemetryService";

function Unconfigured() {
  return <section className="sh-card"><h2>{t("unconfigured.title")}</h2><Alert kind="info">{t("unconfigured.body")}</Alert></section>;
}

const BackBtn = ({ onClick }: { onClick: () => void }) => <button type="button" className="ngl-back dark" aria-label={ngl("back")} onClick={onClick}>‹</button>;

export function LoginPage() {
  const { phase, deps, refresh } = useAuth();
  const nav = useNavigate();
  const [id, setId] = useState(""); const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  if (phase === "unconfigured") return <Unconfigured />;
  if (phase === "ready" || phase === "needsProfile") return <Navigate to="/app/me" replace />;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!deps) return;
    setBusy(true); setErr(null);
    try { await loginWithIdentifier(deps, id, password); setRecovery(password); void logEvent(deps, "user", "login", "/app/login"); await refresh(); nav("/app/me"); } catch (x) { setErr(errorText(x)); } finally { setBusy(false); }
  };
  return (
    <form className="ngl-dark ngl-auth" onSubmit={submit} noValidate>
      <BackBtn onClick={() => nav("/")} />
      <div className="auth-brand" aria-hidden="true">SHADOW</div>
      <h2 className="ngl-h auth-title">{t("auth.login.title")}</h2>
      <p className="auth-lead">Hesabına kullanıcı adın veya e-postanla gir.</p>
      <div className="ngl-fields">
        <Field label={t("login.identifier")} autoComplete="username" autoCapitalize="none" autoCorrect="off" placeholder="@kullanici veya e-posta" value={id} onChange={(e) => setId(e.target.value)} required />
        <Field label="Şifre / kurtarma kodu" type="password" autoCapitalize="none" autoCorrect="off" spellCheck={false} autoComplete="current-password" placeholder="••••••••" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {err ? <Alert>{err}</Alert> : null}
        <p className="auth-links"><Link to="/app/forgot">Şifremi unuttum</Link></p>
      </div>
      <button type="submit" className="ngl-cta grad" disabled={busy || id.trim() === "" || password === ""}>{busy ? t("common.loading") : t("auth.login.submit")}</button>
      <p className="auth-foot">{t("auth.login.noAccount")} <Link to="/app/register">{t("nav.register")}</Link></p>
    </form>
  );
}

type Step = "platform" | "username" | "email" | "avatar";
const STEPS: Step[] = ["platform", "username", "email", "avatar"];

type Avail = "idle" | "checking" | "taken" | "free";
/** Yazarken (debounce) kullanıcı adı/e-posta kullanımda mı diye bakar; eski yanıtlar yok sayılır. */
function useAvailability(value: string, valid: boolean, check: ((v: string) => Promise<boolean | null>) | null): Avail {
  const [state, setState] = useState<Avail>("idle");
  useEffect(() => {
    if (!valid || !check) { setState("idle"); return; }
    let live = true; setState("checking");
    const h = window.setTimeout(() => { void check(value).then((taken) => { if (live) setState(taken ? "taken" : taken === false ? "free" : "idle"); }); }, 350);
    return () => { live = false; window.clearTimeout(h); };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value, valid]);
  return state;
}

/** KAYIT SİHİRBAZI (tek hesapta e-posta yok): platform → kullanıcı adı → şifre → avatar. Hesap son adımda oluşturulur. */
export function RegisterPage() {
  const { phase, deps, refresh } = useAuth();
  const { locale } = useLocale();
  const nav = useNavigate();
  const [step, setStep] = useState<Step>("platform");
  const [platform, setPlatformState] = useState<Platform>(getPlatform());
  const [username, setUsername] = useState(""); const [email, setEmail] = useState("");
  const [avatarId, setAvatarId] = useState("a01");
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<string | null>(null);
  const uErr = validateUsername(username);
  const eOk = validateEmail(email);
  const uAv = useAvailability(username, !uErr && username !== "" && step === "username", deps ? (v) => isUsernameTaken(deps, v) : null);
  const eAv = useAvailability(email.trim().toLowerCase(), eOk && step === "email", deps ? (v) => isEmailTaken(deps, v) : null);
  if (phase === "unconfigured") return <Unconfigured />;
  // Kayıt sürerken (Auth hesabı oluştu, belgeler henüz yazılmadı) yönlendirme yapılmaz: başarısızlıkta hata bu sayfada görünmelidir.
  if (!busy && created === null && (phase === "ready" || phase === "needsProfile")) return <Navigate to="/app/me" replace />;
  const i = STEPS.indexOf(step);
  const back = () => { setErr(null); if (created !== null) return; if (i === 0) nav("/"); else setStep(STEPS[i - 1]!); };
  // Hesap E-POSTA adımında oluşturulur: e-postanın gerçekten boşta olduğunun tek kesin kanıtı Auth'un kendisidir
  // (e-posta numaralandırma koruması "var mı?" sorgusunu kapatır). Kayıtlıysa bu ekrandan İLERLENMEZ.
  const createAccount = async () => {
    if (!deps) return;
    setBusy(true); setErr(null);
    try {
      const password = newRecoveryCode();
      const r = await quickRegister(deps, { username, email, password, avatarId: "a01", locale });
      setRecovery(password); setPlatform(platform);
      void logEvent(deps, "user", "register", "/app/register", undefined, username.trim());
      setCreated(r.uid); setStep("avatar");
    } catch (x) {
      setErr(errorText(x));
      if (x instanceof AccountError && ["username-taken", "username-format", "username-reserved", "username-empty"].includes(x.code)) setStep("username");
      else setStep("email");
    } finally { setBusy(false); }
  };
  // Avatar adımı: hesap hazır; seçilen avatar kaydedilir ve ana ekrana geçilir.
  const finish = async (picked: boolean) => {
    if (!deps) return;
    setBusy(true); setErr(null);
    try {
      if (picked && avatarId !== "a01" && created) { await updateProfile(deps, created, { avatarId }); setFlag("avatar"); }
      await refresh(); nav("/app/me");
    } catch (x) { setErr(errorText(x)); } finally { setBusy(false); }
  };
  const go = (e: FormEvent) => { e.preventDefault(); setErr(null); if (step === "email") void createAccount(); else if (step !== "avatar") setStep(STEPS[i + 1]!); else void finish(true); };
  return (
    <form className="ngl-dark" onSubmit={go} noValidate data-step={step}>
      {created !== null ? null : <BackBtn onClick={back} />}
      {step === "avatar" ? <button type="button" className="ngl-skip" disabled={busy} onClick={() => void finish(false)}>{ngl("skip")}</button> : null}
      {step === "platform" ? (
        <>
          <h2 className="ngl-h">{ngl("wherePlatform")}</h2>
          <div className="ngl-opts" role="radiogroup" aria-label={ngl("wherePlatform")}>
            {PLATFORMS.map((o) => (
              <button key={o.id} type="button" role="radio" aria-checked={platform === o.id} className={`ngl-opt${platform === o.id ? " on" : ""}`} onClick={() => setPlatformState(o.id)}>
                <span className="ngl-opt-ic" style={{ background: o.bg, color: o.id === "snapchat" ? "#000" : "#fff" }}><PlatformIcon id={o.id} size={22} /></span>
                <span>{o.label}</span><i className="ngl-radio" aria-hidden="true" />
              </button>
            ))}
          </div>
        </>
      ) : null}
      {step === "username" ? (
        <>
          <h2 className="ngl-h">{ngl("pickUsername")}</h2>
          <label className="ngl-pill"><span aria-hidden="true">@</span>
            <input aria-label={t("auth.username")} autoFocus autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} maxLength={20} value={username} onChange={(e) => setUsername(e.target.value.replace(/^@/, "").toLowerCase())} />
          </label>
          <p className="ngl-sub">{ngl("usernameHint")}</p>
          <p className="ngl-sub ngl-terms">Devam ederek <Link to="/app/privacy" target="_blank">{t("auth.register.consentLink")}</Link>ni okuduğunu ve verilerinin burada açıklandığı şekilde işlenmesini kabul ettiğini onaylarsın.</p>
          {username !== "" && uErr ? <p className="ngl-err" role="alert">{t(`err.username-${uErr}` as MessageKey)}</p> : null}
          {!uErr && uAv === "taken" ? <p className="ngl-err" role="alert" data-testid="username-taken">Bu kullanıcı adı zaten alınmış. Başka bir ad dene.</p> : null}
          {!uErr && uAv === "free" ? <p className="ngl-ok" data-testid="username-free">✓ @{username} müsait</p> : null}
          {!uErr && uAv === "checking" ? <p className="ngl-chk">Kontrol ediliyor…</p> : null}
        </>
      ) : null}
      {step === "email" ? (
        <>
          <h2 className="ngl-h">E-postanı yaz</h2>
          <label className="ngl-pill"><input aria-label={t("auth.email")} type="email" inputMode="email" autoFocus autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} placeholder="ornek@mail.com" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          <p className="ngl-sub">Şifreni unutursan sıfırlamak için kullanılır. E-postanı doğrulamana gerek yok; mesajların doğrulamasız da gelir.</p>
          {email !== "" && !eOk ? <p className="ngl-err" role="alert">{t("err.invalid-email")}</p> : null}
          {eOk && eAv === "taken" ? <p className="ngl-err" role="alert" data-testid="email-taken">Bu e-posta zaten kayıtlı. Giriş yapmayı dene ya da başka bir e-posta yaz.</p> : null}

        </>
      ) : null}
      {step === "avatar" ? (
        <>
          <h2 className="ngl-h">{ngl("pickAvatar")}</h2>
          <div className="ngl-avwrap"><Avatar id={avatarId} size={112} /></div>
          <AvatarPicker compact value={avatarId} onChange={setAvatarId} />
        </>
      ) : null}
      {err ? <div className="ngl-err-box"><Alert>{err}</Alert></div> : null}
      <button type="submit" className="ngl-cta white" disabled={busy || (step === "username" && (!!uErr || uAv === "taken" || uAv === "checking")) || (step === "email" && (!eOk || eAv === "taken" || eAv === "checking"))}>
        {busy ? t("common.loading") : step === "avatar" ? ngl("create") : ngl("next")}
      </button>
    </form>
  );
}

export function ForgotPage() {
  const { phase, deps } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState(""); const [err, setErr] = useState<string | null>(null); const [sent, setSent] = useState(false); const [busy, setBusy] = useState(false);
  if (phase === "unconfigured") return <Unconfigured />;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!deps) return; setErr(null); setBusy(true);
    try { await requestPasswordReset(deps, email); setSent(true); } catch (x) { setErr(errorText(x)); } finally { setBusy(false); }
  };
  return (
    <form className="ngl-dark ngl-auth" onSubmit={submit} noValidate>
      <BackBtn onClick={() => nav("/app/login")} />
      <div className="auth-brand" aria-hidden="true">SHADOW</div>
      <h2 className="ngl-h auth-title">{t("auth.forgot.title")}</h2>
      <p className="auth-lead">Kayıt olurken yazdığın e-postaya şifre sıfırlama bağlantısı göndeririz. Bağlantıdan yeni şifreni belirlersin.</p>
      <div className="ngl-fields">
        <Field label={t("auth.email")} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder="ornek@mail.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
        {err ? <Alert>{err}</Alert> : null}
        {sent ? <Alert kind="ok">{t("auth.forgot.sent")}</Alert> : null}
      </div>
      <button type="submit" className="ngl-cta grad" disabled={busy || !validateEmail(email)}>{busy ? t("common.loading") : t("auth.forgot.submit")}</button>
      <p className="auth-foot"><Link to="/app/login">{t("nav.login")}</Link></p>
    </form>
  );
}

export function CompleteRegistrationPage() {
  const { deps, refresh } = useAuth(); const { locale } = useLocale();
  const [username, setUsername] = useState(""); const [displayName, setDisplayName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!deps) return; setErr(null);
    try { await completeRegistration(deps, { username, displayName, locale }); await refresh(); } catch (x) { setErr(errorText(x)); }
  };
  return (
    <section className="sh-card auth-card">
      <h2>{t("auth.complete.title")}</h2><p className="sh-muted">{t("auth.complete.lead")}</p>
      <form onSubmit={submit} noValidate>
        <Field label={t("auth.username")} hint={t("auth.usernameHint")} value={username} onChange={(e) => setUsername(e.target.value)} required />
        <Field label={t("auth.displayName")} value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={40} required />
        {err ? <Alert>{err}</Alert> : null}
        <Button type="submit">{t("auth.complete.submit")}</Button>
      </form>
    </section>
  );
}
