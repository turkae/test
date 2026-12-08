import { onAuthStateChanged } from "firebase/auth";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { getDb, getFirebaseAuth } from "../shared/firebase/client";
import { isFirebaseConfigured } from "../shared/firebase/config";
import { t } from "../shared/i18n";
import { adminLogin, adminLogout, isAdminUid, reauthenticate, type AdminDeps } from "./adminService";
import { ADMIN_MODULES } from "./modules";
import { CommandPalette } from "./Palette";
import { FxCanvas, LookMenu, useAdminLook } from "./Theme";
import { AdminContext, errText, Field, Notice, useReauthGuard } from "./ui";

/**
 * Super Admin kabuğu. Erişim kontrolü ÜÇ katmanlıdır ve asıl zorlama sondadır:
 *  1) Firebase Auth oturumu yoksa yalnızca giriş formu görünür.
 *  2) `admin_allowlist/{uid}` belgesi yoksa panel hiç render edilmez ("Erişim kapalı"); oturum kapatılır.
 *  3) Her veri okuma/yazma Firestore Rules ile (isAdmin + audit + yeniden doğrulama) zorlanır; arayüz yalnızca kolaylıktır.
 * Panel ayrı Hosting sitesidir (dist/admin); kullanıcı uygulamasında admin bağlantısı YOKTUR.
 */
type Phase = { s: "loading" } | { s: "out"; denied?: boolean } | { s: "ready"; uid: string };

/** Kullanıcı uygulaması adresi: VITE_PUBLIC_BASE_URL ya da admin adresinden türetilir (shadow-admin-<id> → shadow-<id>). */
export function userAppUrl(): string {
  const env = (import.meta.env["VITE_PUBLIC_BASE_URL"] as string | undefined)?.trim();
  if (env) return `${env.replace(/\/$/, "")}/app/me`;
  return `${window.location.origin.replace("shadow-admin-", "shadow-")}/app/me`;
}

export function AdminApp({ depsOverride }: { depsOverride?: AdminDeps }) {
  const configured = depsOverride !== undefined || isFirebaseConfigured();
  const deps = useMemo<AdminDeps | null>(() => depsOverride ?? (configured ? { auth: getFirebaseAuth(), db: getDb() } : null), [depsOverride, configured]);
  const [phase, setPhase] = useState<Phase>({ s: "loading" });
  const [navOpen, setNavOpen] = useState(false);
  const [palette, setPalette] = useState(false);
  const look = useAdminLook();
  const loc = useLocation();
  const ready = phase.s === "ready";
  useEffect(() => {
    if (!ready) return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      const typing = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target as HTMLElement | null)?.isContentEditable === true;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") { e.preventDefault(); setPalette((v) => !v); }
      else if (e.key === "/" && !typing) { e.preventDefault(); setPalette(true); }
    };
    window.addEventListener("keydown", onKey); return () => window.removeEventListener("keydown", onKey);
  }, [ready]);
  const deniedRef = useRef(false);

  useEffect(() => {
    if (!deps) return;
    return onAuthStateChanged(deps.auth, async (u) => {
      if (!u) { setPhase({ s: "out", denied: deniedRef.current }); return; }
      if (await isAdminUid(deps, u.uid)) { deniedRef.current = false; setPhase({ s: "ready", uid: u.uid }); }
      else { deniedRef.current = true; await adminLogout(deps).catch(() => undefined); setPhase({ s: "out", denied: true }); }
    });
  }, [deps]);

  // Yeniden kimlik doğrulama penceresi
  const [reauth, setReauth] = useState<{ resolve: (ok: boolean) => void } | null>(null);
  const askPassword = useCallback(() => new Promise<boolean>((resolve) => setReauth({ resolve })), []);
  const guard = useReauthGuard(askPassword);

  if (!deps) return <Gate>{t("admin.denied.notConfigured")}</Gate>;
  if (phase.s === "loading") return <div className="adm-gate"><p className="hud-muted" role="status">Yükleniyor…</p></div>;
  if (phase.s === "out") return <Login deps={deps} denied={phase.denied === true} />;

  return (
    <AdminContext.Provider value={{ deps, uid: phase.uid, guard }}>
      <FxCanvas mode={look.fx} accent={look.theme.accent} />
      <div className="adm-shell">
        <header className="adm-top">
          <button className="hud-btn ghost adm-burger" aria-label="Menüyü aç/kapat" aria-expanded={navOpen} onClick={() => setNavOpen((o) => !o)}>☰</button>
          <strong className="hud-title"><span className="cmd-dot" aria-hidden="true" /> SHADOW <i>//</i> SUPER ADMIN</strong>
          <button type="button" className="hud-btn ghost adm-kbd" aria-label="Komut paleti" onClick={() => setPalette(true)}>🔎 Ara / Git <kbd>Ctrl K</kbd></button>
          <Clock />
          <LookMenu look={look} />
          <a className="hud-btn ghost adm-back" href={userAppUrl()} data-testid="back-to-app">← Uygulama</a>
          <button className="hud-btn ghost" onClick={() => void adminLogout(deps)}>Çıkış</button>
        </header>
        <nav className={`adm-nav ${navOpen ? "open" : ""}`} aria-label="Yönetim modülleri">
          {NAV_GROUPS.map((g) => (
            <div className="adm-nav-group" key={g}>
              <div className="adm-nav-h">{g}</div>
              {ADMIN_MODULES.filter((m) => m.group === g).map((m) => <NavLink key={m.path} to={`/${m.path}`} title={m.desc} onClick={() => setNavOpen(false)}><span className="adm-ic" aria-hidden="true">{m.icon}</span>{t(m.label)}</NavLink>)}
            </div>
          ))}
        </nav>
        {navOpen ? <button type="button" className="adm-scrim" aria-label="Menüyü kapat" onClick={() => setNavOpen(false)} /> : null}
        <main className="adm-main">
          <div className="adm-page" key={loc.pathname}>
          <Routes>
            {ADMIN_MODULES.map((m) => <Route key={m.path} path={`/${m.path}`} element={<m.component />} />)}
            <Route path="*" element={<Navigate to="/live" replace />} />
          </Routes>
          </div>
        </main>
        <CommandPalette open={palette} onClose={() => setPalette(false)} onLogout={() => void adminLogout(deps)} />
        {reauth ? <ReauthDialog deps={deps} onDone={(ok) => { reauth.resolve(ok); setReauth(null); }} /> : null}
      </div>
    </AdminContext.Provider>
  );
}

const NAV_GROUPS = ["KOMUTA", "İZLEME", "KULLANICI & İÇERİK", "YÖNETİM"] as const;

/** UTC+3 (İstanbul) canlı saat: operatör zaman damgalarını aynı saat dilimiyle okur. */
function Clock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => { const i = window.setInterval(() => setNow(new Date()), 1000); return () => window.clearInterval(i); }, []);
  return <span className="adm-clock" aria-label="İstanbul saati">{now.toLocaleTimeString("tr-TR", { timeZone: "Europe/Istanbul", hour12: false })} <small>UTC+3</small></span>;
}

function Gate({ children }: { children: React.ReactNode }) {
  return (
    <div className="adm-gate">
      <div className="hud-panel adm-gate-card">
        <h1 className="hud-title">{t("brand.name")} · {t("admin.title")}</h1>
        <h2>{t("admin.denied.title")}</h2>
        <p className="hud-notice error" role="alert">{children}</p>
      </div>
    </div>
  );
}

function Login({ deps, denied }: { deps: AdminDeps; denied: boolean }) {
  const [email, setEmail] = useState(""); const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(denied ? "Bu hesap yönetici listesinde değil. Oturum kapatıldı." : null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await adminLogin(deps, email, pw); } catch (x) { setErr(errText(x)); } finally { setBusy(false); }
  };
  return (
    <div className="adm-gate">
      <form className="hud-panel adm-gate-card" onSubmit={submit} aria-label="Yönetici girişi">
        <h1 className="hud-title">{t("brand.name")} · {t("admin.title")}</h1>
        <p className="hud-muted">Yalnızca yetkili yöneticiler. Tüm işlemler kayıt altına alınır.</p>
        {err ? <Notice kind="error">{err}</Notice> : null}
        <Field label="E-posta"><input type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></Field>
        <Field label="Şifre"><input type="password" autoComplete="current-password" value={pw} onChange={(e) => setPw(e.target.value)} required /></Field>
        <button className="hud-btn" type="submit" disabled={busy}>Giriş</button>
      </form>
    </div>
  );
}

function ReauthDialog({ deps, onDone }: { deps: AdminDeps; onDone: (ok: boolean) => void }) {
  const [pw, setPw] = useState(""); const [err, setErr] = useState<string | null>(null); const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await reauthenticate(deps, pw); onDone(true); } catch (x) { setErr(errText(x)); setBusy(false); }
  };
  return (
    <div className="adm-modal" role="dialog" aria-modal="true" aria-label="Yeniden kimlik doğrulama">
      <form className="hud-panel" onSubmit={submit}>
        <h2>Şifrenizi doğrulayın</h2>
        <p className="hud-muted">Kritik işlemler için son 5 dakikada kimlik doğrulaması gerekir.</p>
        {err ? <Notice kind="error">{err}</Notice> : null}
        <Field label="Şifre"><input type="password" autoComplete="current-password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} aria-label="Yeniden doğrulama şifresi" /></Field>
        <div className="hud-row"><button className="hud-btn" type="submit" disabled={busy || !pw}>Doğrula</button><button type="button" className="hud-btn ghost" onClick={() => onDone(false)}>Vazgeç</button></div>
      </form>
    </div>
  );
}
