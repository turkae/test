import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { completeRegistration, loginWithIdentifier, quickRegister, requestPasswordReset } from "../../shared/auth/accountService";
import { AccountError } from "../../shared/auth/errors";
import { validatePassword, validateUsername } from "../../shared/domain/validators";
import { getPlatform, setFlag, setPlatform } from "../ngl/local";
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
    try { await loginWithIdentifier(deps, id, password); void logEvent(deps, "user", "login", "/app/login"); await refresh(); nav("/app/me"); } catch (x) { setErr(errorText(x)); } finally { setBusy(false); }
  };
  return (
    <form className="ngl-dark" onSubmit={submit} noValidate>
      <BackBtn onClick={() => nav("/")} />
      <h2 className="ngl-h">{t("auth.login.title")}</h2>
      <div className="ngl-fields">
        <Field label={t("login.identifier")} autoComplete="username" autoCapitalize="none" autoCorrect="off" value={id} onChange={(e) => setId(e.target.value)} required />
        <Field label={t("auth.password")} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {err ? <Alert>{err}</Alert> : null}
        <p className="ngl-sub"><Link to="/app/forgot">{t("auth.login.forgot")}</Link></p>
        <p className="ngl-sub">{t("auth.login.noAccount")} <Link to="/app/register">{t("nav.register")}</Link></p>
      </div>
      <button type="submit" className="ngl-cta white" disabled={busy || id.trim() === "" || password === ""}>{busy ? t("common.loading") : t("auth.login.submit")}</button>
    </form>
  );
}

type Step = "platform" | "username" | "password" | "avatar";
const STEPS: Step[] = ["platform", "username", "password", "avatar"];

/** KAYIT SİHİRBAZI (tek hesapta e-posta yok): platform → kullanıcı adı → şifre → avatar. Hesap son adımda oluşturulur. */
export function RegisterPage() {
  const { phase, deps, refresh } = useAuth();
  const { locale } = useLocale();
  const nav = useNavigate();
  const [step, setStep] = useState<Step>("platform");
  const [platform, setPlatformState] = useState<Platform>(getPlatform());
  const [username, setUsername] = useState(""); const [password, setPassword] = useState("");
  const [avatarId, setAvatarId] = useState("a01");
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  if (phase === "unconfigured") return <Unconfigured />;
  // Kayıt sürerken (Auth hesabı oluştu, belgeler henüz yazılmadı) yönlendirme yapılmaz: başarısızlıkta hata bu sayfada görünmelidir.
  if (!busy && (phase === "ready" || phase === "needsProfile")) return <Navigate to="/app/me" replace />;
  const i = STEPS.indexOf(step);
  const back = () => { setErr(null); if (i === 0) nav("/"); else setStep(STEPS[i - 1]!); };
  const uErr = validateUsername(username);
  const finish = async (picked: boolean) => {
    if (!deps) return;
    if (!consent) { setErr(t("err.consent")); setStep("password"); return; }
    setBusy(true); setErr(null);
    try {
      await quickRegister(deps, { username, password, avatarId: picked ? avatarId : "a01", locale });
      setPlatform(platform); if (picked) setFlag("avatar");
      void logEvent(deps, "user", "register", "/app/register", undefined, username.trim());
      await refresh(); nav("/app/me");
    } catch (x) {
      setErr(errorText(x));
      if (x instanceof AccountError && ["username-taken", "username-format", "username-reserved", "username-empty"].includes(x.code)) setStep("username");
    } finally { setBusy(false); }
  };
  const go = (e: FormEvent) => { e.preventDefault(); setErr(null); if (step !== "avatar") setStep(STEPS[i + 1]!); else void finish(true); };
  return (
    <form className="ngl-dark" onSubmit={go} noValidate data-step={step}>
      <BackBtn onClick={back} />
      {step === "avatar" ? <button type="button" className="ngl-skip" disabled={busy} onClick={() => void finish(false)}>{ngl("skip")}</button> : null}
      {step === "platform" ? (
        <>
          <h2 className="ngl-h">{ngl("wherePlatform")}</h2>
          <div className="ngl-opts" role="radiogroup" aria-label={ngl("wherePlatform")}>
            {PLATFORMS.map((o) => (
              <button key={o.id} type="button" role="radio" aria-checked={platform === o.id} className={`ngl-opt${platform === o.id ? " on" : ""}`} onClick={() => setPlatformState(o.id)}>
                <span className="ngl-opt-ic" style={{ background: o.bg, color: o.id === "snapchat" ? "#000" : "#fff" }}>{o.mark}</span>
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
          {username !== "" && uErr ? <p className="ngl-err" role="alert">{t(`err.username-${uErr}` as MessageKey)}</p> : null}
        </>
      ) : null}
      {step === "password" ? (
        <>
          <h2 className="ngl-h">{ngl("pickPassword")}</h2>
          <label className="ngl-pill"><input aria-label={t("auth.password")} type="password" autoFocus autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} /></label>
          <p className="ngl-sub">{ngl("passwordHint")}</p>
          <label className="ngl-consent"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> <span>{t("auth.register.consent")} <Link to="/app/privacy" target="_blank">{t("auth.register.consentLink")}</Link></span></label>
        </>
      ) : null}
      {step === "avatar" ? (
        <>
          <h2 className="ngl-h">{ngl("pickAvatar")}</h2>
          <div className="ngl-avwrap"><Avatar id={avatarId} size={150} /></div>
          <AvatarPicker value={avatarId} onChange={setAvatarId} />
        </>
      ) : null}
      {err ? <div className="ngl-err-box"><Alert>{err}</Alert></div> : null}
      <button type="submit" className="ngl-cta white" disabled={busy || (step === "username" && !!uErr) || (step === "password" && (!validatePassword(password) || !consent))}>
        {busy ? t("common.loading") : step === "avatar" ? ngl("create") : ngl("next")}
      </button>
    </form>
  );
}

export function ForgotPage() {
  const { phase, deps } = useAuth();
  const [email, setEmail] = useState(""); const [err, setErr] = useState<string | null>(null); const [sent, setSent] = useState(false);
  if (phase === "unconfigured") return <Unconfigured />;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!deps) return; setErr(null);
    try { await requestPasswordReset(deps, email); setSent(true); } catch (x) { setErr(errorText(x)); }
  };
  return (
    <section className="sh-card auth-card">
      <h2>{t("auth.forgot.title")}</h2>
      <form onSubmit={submit} noValidate>
        <Field label={t("auth.email")} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        {err ? <Alert>{err}</Alert> : null}
        {sent ? <Alert kind="ok">{t("auth.forgot.sent")}</Alert> : null}
        <Button type="submit">{t("auth.forgot.submit")}</Button>
      </form>
      <p><Link to="/app/login">{t("nav.login")}</Link></p>
    </section>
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
