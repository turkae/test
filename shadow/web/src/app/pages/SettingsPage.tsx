import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { changeUsername, deleteAccount, freezeAccount, updateSettings } from "../../shared/auth/accountService";
import type { UserSettings } from "../../shared/domain/types";
import { t, type MessageKey } from "../../shared/i18n";
import { useAuth } from "../auth/AuthContext";
import { Alert, Button, Field, errorText } from "../components/ui";

export function SettingsPage() {
  const { phase, account, deps, refresh } = useAuth();
  const nav = useNavigate();
  const [newName, setNewName] = useState(""); const [nameMsg, setNameMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [settings, setSettings] = useState<UserSettings | null>(null); const [setMsg, setSetMsg] = useState<string | null>(null);
  const [pw, setPw] = useState(""); const [delErr, setDelErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  if (phase === "signedOut") return <Navigate to="/app/login" replace />;
  if (phase !== "ready" || !account || !deps) return <p className="sh-muted">{t("common.loading")}</p>;
  const active = account.user.status === "active";
  const cur = settings ?? account.user.settings;

  return (
    <div className="stack">
      <h2>{t("settings.title")}</h2>
      {!active ? <Alert kind="info">{t(`account.notice.${account.user.status === "frozen" ? "frozen" : account.user.status}` as MessageKey)}</Alert> : null}

      <section className="sh-card stack">
        <h3>{t("settings.username.title")}</h3>
        <div className="sh-muted">@{account.user.username}</div>
        <Field label={t("auth.username")} hint={t("auth.usernameHint")} value={newName} onChange={(e) => setNewName(e.target.value)} disabled={!active} />
        <small className="sh-muted">{t("settings.username.hint")}</small>
        {nameMsg ? <Alert kind={nameMsg.ok ? "ok" : "error"}>{nameMsg.text}</Alert> : null}
        <Button disabled={!active || !newName} onClick={async () => {
          setNameMsg(null);
          try { await changeUsername(deps, account.uid, newName, account.user); setNameMsg({ ok: true, text: t("common.saved") }); setNewName(""); await refresh(); } catch (e) { setNameMsg({ ok: false, text: errorText(e) }); }
        }}>{t("settings.username.submit")}</Button>
      </section>

      <section className="sh-card stack">
        <h3>{t("settings.notifications")}</h3>
        {(["notifyMessages", "notifyGames", "notifySystem", "showAsVisitor"] as const).map((k) => (
          <label key={k}><input type="checkbox" disabled={!active} checked={cur[k]} onChange={(e) => setSettings({ ...cur, [k]: e.target.checked })} /> {t(`settings.${k}` as MessageKey)}</label>
        ))}
        {setMsg ? <Alert kind="ok">{setMsg}</Alert> : null}
        <Button disabled={!active || !settings} onClick={async () => { try { await updateSettings(deps, account.uid, { settings: cur }); setSetMsg(t("common.saved")); setSettings(null); await refresh(); } catch (e) { setSetMsg(errorText(e)); } }}>{t("common.save")}</Button>
      </section>

      <section className="sh-card stack">
        <h3>{t("settings.freeze.title")}</h3><p className="sh-muted">{t("settings.freeze.desc")}</p>
        <Button variant="ghost" disabled={!active} onClick={async () => { await freezeAccount(deps, account.uid); await refresh(); nav("/app/me"); }}>{t("settings.freeze.submit")}</Button>
      </section>

      {account.user.status === "active" || account.user.status === "frozen" ? (
        <section className="sh-card stack danger-zone">
          <h3>{t("settings.delete.title")}</h3><p className="sh-muted">{t("settings.delete.desc")}</p>
          <Field label={t("settings.delete.confirm")} type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} />
          {delErr ? <Alert>{delErr}</Alert> : null}
          <Button variant="danger" disabled={busy || pw.length === 0} onClick={async () => {
            setBusy(true); setDelErr(null);
            try { await deleteAccount(deps, account.uid, pw); nav("/"); } catch (e) { setDelErr(errorText(e)); } finally { setBusy(false); }
          }}>{t("settings.delete.submit")}</Button>
        </section>
      ) : null}
    </div>
  );
}
