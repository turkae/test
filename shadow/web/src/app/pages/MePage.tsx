import { useState } from "react";
import { Link, Navigate } from "react-router-dom";
import { refreshEmailVerified, resendVerification, unfreezeAccount, updateProfile } from "../../shared/auth/accountService";
import type { PrivacySettings } from "../../shared/domain/types";
import { BIO_MAX, THEMES, themeAccent } from "../../shared/domain/validators";
import { t, type MessageKey } from "../../shared/i18n";
import { getLocale } from "../../shared/i18n";
import { useAuth } from "../auth/AuthContext";
import { CompleteRegistrationPage } from "./AuthPages";
import { Alert, Avatar, AvatarPicker, Button, Field, errorText } from "../components/ui";

export const profileUrl = (username: string) => `${(import.meta.env["VITE_PUBLIC_BASE_URL"] as string | undefined) ?? window.location.origin}/${username}`;
const fmt = (ts?: { toDate(): Date }) => (ts ? ts.toDate().toLocaleString(getLocale() === "tr" ? "tr-TR" : "en-GB") : "–");

function VerifyBanner() {
  const { deps, user } = useAuth();
  const [msg, setMsg] = useState<string | null>(null);
  const [verified, setVerified] = useState(user?.emailVerified ?? false);
  if (!deps || !user || verified) return null;
  return (
    <div className="sh-notice" role="status">
      <p>{t("auth.verify.banner")}</p>
      <div className="row">
        <Button variant="ghost" onClick={async () => { try { await resendVerification(deps); setMsg(t("auth.verify.sent")); } catch (e) { setMsg(errorText(e)); } }}>{t("auth.verify.resend")}</Button>
        <Button variant="ghost" onClick={async () => { const ok = await refreshEmailVerified(deps); setVerified(ok); setMsg(ok ? t("auth.verify.ok") : t("auth.verify.notYet")); }}>{t("auth.verify.refresh")}</Button>
      </div>
      {msg ? <small>{msg}</small> : null}
    </div>
  );
}

export function MePage() {
  const { phase, account, deps, refresh } = useAuth();
  const [editing, setEditing] = useState(false);
  const [copied, setCopied] = useState(false);
  if (phase === "signedOut") return <Navigate to="/app/login" replace />;
  if (phase === "needsProfile") return <CompleteRegistrationPage />;
  if (phase !== "ready" || !account || !deps) return <p className="sh-muted">{t("common.loading")}</p>;
  const { user, profile } = account;
  const url = profileUrl(user.usernameLower);
  const status = user.status;

  if (status === "suspended" || status === "banned" || status === "deleted")
    return <section className="sh-card"><h2>@{user.username}</h2><Alert>{t(`account.notice.${status}` as MessageKey)}</Alert></section>;

  if (status === "frozen")
    return (
      <section className="sh-card"><h2>@{user.username}</h2><Alert kind="info">{t("account.notice.frozen")}</Alert>
        <Button onClick={async () => { await unfreezeAccount(deps, account.uid); await refresh(); }}>{t("account.unfreeze")}</Button></section>
    );

  return (
    <div className="stack">
      <VerifyBanner />
      <section className="sh-card profile-head" data-testid="profile-head" data-theme={profile?.themeId} style={{ borderColor: themeAccent(profile?.themeId ?? "t_default"), boxShadow: `0 0 24px ${themeAccent(profile?.themeId ?? "t_default")}44` }}>
        <Avatar id={profile?.avatarId ?? "a01"} size={88} />
        <div>
          <h2>{profile?.displayName}</h2>
          <div className="sh-muted">@{user.username}</div>
          <span className={account.premium ? "sh-badge" : "sh-muted"}>{account.premium ? t("profile.premiumOn") : t("profile.premiumOff")}</span>
        </div>
        {profile?.bio ? <p className="bio">{profile.bio}</p> : null}
        <dl className="meta">
          <dt>{t("profile.status")}</dt><dd>{status}</dd>
          <dt>{t("profile.memberSince")}</dt><dd>{fmt(user.createdAt)}</dd>
          <dt>{t("profile.lastActive")}</dt><dd>{fmt(user.lastActiveAt)}</dd>
        </dl>
        <small className="sh-muted">{t("profile.premiumNote")}</small> <Link to="/app/premium">{t("premium.seeAll")}</Link>
      </section>

      <section className="sh-card">
        <h3>{t("profile.link")}</h3>
        <code className="link-box" data-testid="profile-link">{url}</code>
        <div className="row">
          <Button variant="ghost" onClick={async () => { await navigator.clipboard?.writeText(url); setCopied(true); }}>{copied ? t("common.copied") : t("common.copy")}</Button>
          <Link to="/app/inbox" className="btn btn-primary">{t("profile.openInbox")}</Link>
        </div>
        <small className="sh-muted">{t("profile.linkHint")}</small>
      </section>

      {editing && profile ? (
        <EditProfile onClose={async (changed) => { setEditing(false); if (changed) await refresh(); }} />
      ) : (
        <Button onClick={() => setEditing(true)}>{t("profile.edit")}</Button>
      )}
    </div>
  );
}

function EditProfile({ onClose }: { onClose: (changed: boolean) => void }) {
  const { account, deps } = useAuth();
  const p = account!.profile!;
  const [displayName, setDisplayName] = useState(p.displayName);
  const [bio, setBio] = useState(p.bio);
  const [avatarId, setAvatarId] = useState(p.avatarId);
  const [themeId, setThemeId] = useState(p.themeId);
  const [privacy, setPrivacy] = useState<PrivacySettings>(p.privacy);
  const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const locale = getLocale();
  const save = async () => {
    setBusy(true); setErr(null);
    try { await updateProfile(deps!, account!.uid, { displayName, bio, avatarId, themeId, privacy }); onClose(true); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
  };
  return (
    <section className="sh-card stack">
      <h3>{t("profile.edit")}</h3>
      <Field label={t("auth.displayName")} value={displayName} maxLength={40} onChange={(e) => setDisplayName(e.target.value)} />
      <div className="f-field"><label htmlFor="bio">{t("profile.bio")} ({bio.length}/{BIO_MAX})</label><textarea id="bio" value={bio} maxLength={BIO_MAX} rows={3} onChange={(e) => setBio(e.target.value)} /></div>
      <div><strong>{t("profile.avatar")}</strong><AvatarPicker value={avatarId} onChange={setAvatarId} /></div>
      <div>
        <strong>{t("profile.theme")}</strong>
        <div className="theme-grid" role="radiogroup" aria-label={t("profile.theme")}>
          {THEMES.map((th) => {
            const locked = th.premium && !account!.premium && th.id !== p.themeId;
            return (
              <button key={th.id} type="button" role="radio" aria-checked={themeId === th.id} disabled={locked} className={`theme-opt ${themeId === th.id ? "sel" : ""}`} onClick={() => setThemeId(th.id)} style={{ borderColor: th.accent }}>
                <span className="swatch" style={{ background: th.accent }} />{th.label[locale]}{th.premium ? <small className="sh-badge">{locked ? t("common.premiumLocked") : t("common.premiumBadge")}</small> : null}
              </button>
            );
          })}
        </div>
      </div>
      <fieldset className="privacy"><legend>{t("profile.privacy")}</legend>
        {(["acceptingMessages", "trackVisits", "allowReactions"] as const).map((k) => (
          <label key={k}><input type="checkbox" checked={privacy[k]} onChange={(e) => setPrivacy({ ...privacy, [k]: e.target.checked })} /> {t(`privacy.${k}` as MessageKey)}</label>
        ))}
      </fieldset>
      {err ? <Alert>{err}</Alert> : null}
      <div className="row"><Button onClick={save} disabled={busy}>{t("common.save")}</Button><Button variant="ghost" onClick={() => onClose(false)}>{t("common.cancel")}</Button></div>
    </section>
  );
}
