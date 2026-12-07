import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { completeRegistration, loginWithEmail, registerWithEmail, requestPasswordReset } from "../../shared/auth/accountService";
import { t } from "../../shared/i18n";
import { useLocale } from "../../shared/i18n/useLocale";
import { useAuth } from "../auth/AuthContext";
import { Alert, AvatarPicker, Button, Field, errorText } from "../components/ui";
import { logEvent } from "../../shared/telemetry/telemetryService";

function Unconfigured() {
  return <section className="sh-card"><h2>{t("unconfigured.title")}</h2><Alert kind="info">{t("unconfigured.body")}</Alert></section>;
}

export function LoginPage() {
  const { phase, deps, refresh } = useAuth();
  const nav = useNavigate();
  const [email, setEmail] = useState(""); const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  if (phase === "unconfigured") return <Unconfigured />;
  if (phase === "ready" || phase === "needsProfile") return <Navigate to="/app/me" replace />;
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!deps) return;
    setBusy(true); setErr(null);
    try { await loginWithEmail(deps, email, password); void logEvent(deps, "user", "login", "/app/login"); await refresh(); nav("/app/me"); } catch (x) { setErr(errorText(x)); } finally { setBusy(false); }
  };
  return (
    <section className="sh-card auth-card">
      <h2>{t("auth.login.title")}</h2>
      <form onSubmit={submit} noValidate>
        <Field label={t("auth.email")} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Field label={t("auth.password")} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        {err ? <Alert>{err}</Alert> : null}
        <Button type="submit" disabled={busy}>{busy ? t("common.loading") : t("auth.login.submit")}</Button>
      </form>
      <p><Link to="/app/forgot">{t("auth.login.forgot")}</Link></p>
      <p className="sh-muted">{t("auth.login.noAccount")} <Link to="/app/register">{t("nav.register")}</Link></p>
    </section>
  );
}

export function RegisterPage() {
  const { phase, deps, refresh } = useAuth();
  const { locale } = useLocale();
  const nav = useNavigate();
  const [f, setF] = useState({ email: "", password: "", username: "", displayName: "" });
  const [avatarId, setAvatarId] = useState("a01");
  const [consent, setConsent] = useState(false);
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  if (phase === "unconfigured") return <Unconfigured />;
  // Kayıt sürerken (Auth hesabı oluştu, belgeler henüz yazılmadı) yönlendirme yapılmaz: başarısızlıkta hata bu sayfada görünmelidir.
  if (!busy && (phase === "ready" || phase === "needsProfile")) return <Navigate to="/app/me" replace />;
  const set = (k: keyof typeof f) => (e: React.ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value });
  const submit = async (e: FormEvent) => {
    e.preventDefault(); if (!deps) return;
    if (!consent) { setErr(t("err.consent")); return; }
    setBusy(true); setErr(null);
    try { await registerWithEmail(deps, { ...f, displayName: f.displayName.trim() || f.username, locale, avatarId }); void logEvent(deps, "user", "register", "/app/register"); await refresh(); nav("/app/me"); } catch (x) { setErr(errorText(x)); } finally { setBusy(false); }
  };
  return (
    <section className="sh-card auth-card">
      <h2>{t("auth.register.title")}</h2>
      <form onSubmit={submit} noValidate>
        <Field label={t("auth.username")} hint={t("auth.usernameHint")} autoComplete="username" autoCapitalize="none" value={f.username} onChange={set("username")} required />
        <div className="f-field"><strong>{t("welcome.pickAvatar")}</strong><AvatarPicker value={avatarId} onChange={setAvatarId} /></div>
        <Field label={t("auth.displayName")} value={f.displayName} onChange={set("displayName")} maxLength={40} placeholder={f.username} required />
        <Field label={t("auth.email")} type="email" autoComplete="email" value={f.email} onChange={set("email")} required />
        <Field label={t("auth.password")} hint={t("auth.passwordHint")} type="password" autoComplete="new-password" value={f.password} onChange={set("password")} required />
        <label className="consent"><input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} /> <span>{t("auth.register.consent")} <Link to="/app/privacy" target="_blank">{t("auth.register.consentLink")}</Link></span></label>
        {err ? <Alert>{err}</Alert> : null}
        <Button type="submit" className="btn-block" disabled={busy}>{busy ? t("common.loading") : t("auth.register.submit")}</Button>
      </form>
      <p className="sh-muted">{t("auth.register.haveAccount")} <Link to="/app/login">{t("nav.login")}</Link></p>
    </section>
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
