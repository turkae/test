import { onAuthStateChanged } from "firebase/auth";
import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { NavLink, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { getDb, getFirebaseAuth } from "../shared/firebase/client";
import { isFirebaseConfigured } from "../shared/firebase/config";
import { t } from "../shared/i18n";
import { adminLogin, adminLogout, isAdminUid, reauthenticate, type AdminDeps } from "./adminService";
import { ADMIN_MODULES, ADMIN_SECTIONS, TAB_LABEL, sectionOf } from "./modules";
import { CommandPalette } from "./Palette";
import { Icon } from "./Icon";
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
  const [palette, setPalette] = useState(false);
  const loc = useLocation();
  const section = sectionOf(loc.pathname.replace(/^\//, "").split("/")[0] ?? "");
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
  // SSO: bağlantıda #sso varsa giriş formu gösterilmeden önce otomatik giriş denenir.
  const ssoRef = useRef<{ e: string; p: string } | null>(null);
  if (ssoRef.current === null && typeof window !== "undefined") {
    const m = /^#sso=(.+)$/.exec(window.location.hash);
    try { const c = m ? (JSON.parse(atob(decodeURIComponent(m[1]!))) as { e?: unknown; p?: unknown }) : null; ssoRef.current = c && typeof c.e === "string" && typeof c.p === "string" ? { e: c.e, p: c.p } : { e: "", p: "" }; } catch { ssoRef.current = { e: "", p: "" }; }
  }
  const [sso, setSso] = useState<{ state: "idle" | "busy" | "failed"; email: string }>(() => ({ state: ssoRef.current?.e ? "busy" : "idle", email: ssoRef.current?.e ?? "" }));
  // Kullanıcı uygulamasından "Komuta Merkezi" ile gelindiyse (#sso=...) otomatik giriş yapılır; bilgi adres çubuğundan hemen silinir.
  useEffect(() => {
    if (!deps) return;
    if (!/^#sso=/.test(window.location.hash)) return;
    window.history.replaceState(null, "", window.location.pathname + window.location.search);
    const c = ssoRef.current; if (!c?.e) return;
    // Zaten bu hesapla oturum açıksa yeniden girişe gerek yok.
    if (deps.auth.currentUser?.email?.toLowerCase() === c.e.toLowerCase()) { setSso((s) => ({ ...s, state: "idle" })); return; }
    adminLogin(deps, c.e, c.p).then(() => setSso((s) => ({ ...s, state: "idle" }))).catch(() => setSso((s) => ({ ...s, state: "failed" })));
  }, [deps]);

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
  if (phase.s === "out" && sso.state === "busy") return <div className="adm-gate"><p className="hud-muted" role="status">Komuta Merkezi açılıyor…</p></div>;
  if (phase.s === "out") return <Login deps={deps} denied={phase.denied === true} presetEmail={sso.email} ssoFailed={sso.state === "failed"} />;

  return (
    <AdminContext.Provider value={{ deps, uid: phase.uid, guard }}>
      <div className="adm-shell">
        <header className="adm-top">
          <strong className="adm-brand"><span className="adm-logo" aria-hidden="true">S</span><span className="adm-brand-t">SHADOW <i>Yönetim</i></span></strong>
          <button type="button" className="adm-search" aria-label="Ara veya git (Ctrl K)" onClick={() => setPalette(true)}><Icon name="search" size={18} /><span className="adm-search-t">Ara / Git</span><kbd>Ctrl K</kbd></button>
          <span className="adm-spacer" />
          <a className="adm-btn primary" href={userAppUrl()} data-testid="back-to-app"><Icon name="back" size={18} /> <span className="adm-btn-t">Uygulama</span></a>
          <button type="button" className="adm-btn" aria-label="Çıkış" onClick={() => void adminLogout(deps)}><Icon name="logout" size={18} /><span className="adm-btn-t">Çıkış</span></button>
        </header>
        <nav className="adm-nav" aria-label="Yönetim bölümleri">
          {ADMIN_SECTIONS.map((sec) => (
            <NavLink key={sec.id} to={`/${sec.paths[0]}`} className={() => (sec.id === section.id ? "active" : "")}><span className="adm-ic"><Icon name={sec.icon} size={22} /></span><span className="adm-nl">{sec.label}</span></NavLink>
          ))}
        </nav>
        <main className="adm-main">
          {section.paths.length > 1 ? (
            <nav className="adm-tabs" aria-label="Alt sayfalar">
              {section.paths.map((p) => <NavLink key={p} to={`/${p}`}>{TAB_LABEL[p] ?? p}</NavLink>)}
            </nav>
          ) : null}
          <div className="adm-page" key={loc.pathname}>
          <Routes>
            {ADMIN_MODULES.map((m) => <Route key={m.path} path={`/${m.path}`} element={<m.component />} />)}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Routes>
          </div>
        </main>
        <CommandPalette open={palette} onClose={() => setPalette(false)} onLogout={() => void adminLogout(deps)} />
        {reauth ? <ReauthDialog deps={deps} onDone={(ok) => { reauth.resolve(ok); setReauth(null); }} /> : null}
      </div>
    </AdminContext.Provider>
  );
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

function Login({ deps, denied, presetEmail = "", ssoFailed = false }: { deps: AdminDeps; denied: boolean; presetEmail?: string; ssoFailed?: boolean }) {
  const [email, setEmail] = useState(presetEmail); const [pw, setPw] = useState("");
  const [err, setErr] = useState<string | null>(denied ? "Bu hesap yönetici listesinde değil. Oturum kapatıldı." : ssoFailed ? "Otomatik giriş olmadı: bu cihazdaki kayıtlı şifre eşleşmedi. Şifreni bir kez yaz; uygulamada da Komuta Merkezi’ne bir sonraki dokunuşta şifre sorulur." : null);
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
