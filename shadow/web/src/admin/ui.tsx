import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { Icon } from "./Icon";
import { AdminError, type AdminDeps } from "./adminService";

/** Super Admin arayüzü yalnızca Türkçedir (operatör aracı); kullanıcı uygulamasının TR/EN i18n paketine bağlı değildir. */
export const ERR_TEXT: Record<string, string> = {
  "not-signed-in": "Oturum bulunamadı.", "not-admin": "Bu hesap yönetici listesinde değil.", "invalid-credentials": "E-posta veya şifre hatalı.",
  denied: "Reddedildi: yetkiniz yok ya da kurallar bu işlemi engelledi.", "need-reauth": "Bu işlem için şifrenizi yeniden doğrulamanız gerekir.",
  network: "Ağ bağlantısı kurulamadı.", invalid: "Geçersiz giriş.", "not-found": "Kayıt bulunamadı.", self: "Kendi hesabınıza bu işlem uygulanamaz.", unknown: "Beklenmeyen hata.",
};
export const errText = (e: unknown) => ERR_TEXT[e instanceof AdminError ? e.code : "unknown"] ?? ERR_TEXT.unknown!;

export const fmt = (d: Date | null | undefined) => (d ? d.toLocaleString("tr-TR", { dateStyle: "short", timeStyle: "short" }) : "—");

// --- Bağlam: bağlantılar + yeniden kimlik doğrulama koruyucusu -----------------------------------
interface Ctx { deps: AdminDeps; uid: string; guard: <T>(fn: () => Promise<T>) => Promise<T> }
export const AdminContext = createContext<Ctx | null>(null);
export const useAdmin = () => { const c = useContext(AdminContext); if (!c) throw new Error("AdminContext yok"); return c; };

/** Kritik işlemde 'need-reauth' gelirse şifre sorar ve işlemi BİR kez yeniden dener (asıl zorlama kurallardadır). */
export function useReauthGuard(askPassword: () => Promise<boolean>) {
  return useCallback(async <T,>(fn: () => Promise<T>): Promise<T> => {
    try { return await fn(); } catch (e) {
      if (e instanceof AdminError && e.code === "need-reauth" && (await askPassword())) return fn();
      throw e;
    }
  }, [askPassword]);
}

// --- Veri yükleme --------------------------------------------------------------------------------
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[], opts?: { every?: number }) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  const seq = useRef(0);
  const reload = useCallback((silent = false) => {
    const my = ++seq.current;
    if (!silent) setState((s) => ({ ...s, loading: true, error: null }));
    fn().then((data) => { if (my === seq.current) setState({ data, error: null, loading: false }); })
      .catch((e) => { if (my === seq.current) setState((s) => (silent && s.data ? s : { data: null, error: errText(e), loading: false })); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
  useEffect(() => { reload(); }, [reload]);
  // Otomatik yenileme: yalnızca sekme görünürken (arka planda okuma kotası harcanmaz); sekmeye dönünce hemen yenilenir. Ekran titremez.
  const every = opts?.every;
  useEffect(() => {
    if (!every) return;
    const tick = () => { if (!document.hidden) reload(true); };
    const id = window.setInterval(tick, every);
    document.addEventListener("visibilitychange", tick);
    return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", tick); };
  }, [every, reload]);
  return { ...state, reload: () => reload() };
}

/** Gerçek zamanlı dinleme (onSnapshot): kayıt eklenince/değişince liste ANINDA güncellenir; yalnızca değişen belgeler okunur (Spark kotası dostu). */
export function useStream<T>(subscribe: (on: (v: T) => void, err: (e: unknown) => void) => () => void, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true });
  const [tick, setTick] = useState(0);
  useEffect(() => {
    setState((s) => ({ ...s, loading: s.data === null, error: null }));
    let stop: (() => void) | undefined;
    try { stop = subscribe((data) => setState({ data, error: null, loading: false }), (e) => setState((s) => ({ data: s.data, error: errText(e), loading: false }))); }
    catch (e) { setState({ data: null, error: errText(e), loading: false }); }
    return () => stop?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick]);
  return { ...state, reload: () => setTick((n) => n + 1) };
}

// --- Bileşenler ----------------------------------------------------------------------------------
export function Panel({ title, children, actions, testId }: { title: string; children: ReactNode; actions?: ReactNode; testId?: string }) {
  return (
    <section className="hud-panel" data-testid={testId}>
      <header className="hud-panel-head"><h2>{title}</h2>{actions ? <div className="hud-actions">{actions}</div> : null}</header>
      <div className="hud-panel-body">{children}</div>
    </section>
  );
}

/** Güvenilirlik rozeti: SUNUCU = kurallarla zorlanan / sunucu zamanı; İSTEMCİ = client_reported (doğrulanmamış). */
export function Trust({ kind }: { kind: "server" | "client" }) {
  return kind === "server"
    ? <span className="hud-badge ok" title="Kurallarla zorlanan veya sunucu zamanlı alan">SUNUCU VERİSİ</span>
    : <span className="hud-badge warn" title="İstemcinin beyanı: sunucu tarafından doğrulanmaz (client_reported)">İSTEMCİ BEYANI</span>;
}

export function Notice({ kind = "info", children }: { kind?: "info" | "error" | "ok"; children: ReactNode }) {
  return <div className={`hud-notice ${kind}`} role={kind === "error" ? "alert" : "status"}>{children}</div>;
}

/** İki tıklamalı onay: ilk tıklama "Emin misiniz?" ister (geri alınamaz işlemler için). */
export function ConfirmButton({ label, confirmLabel = "Evet, onayla", prompt, onConfirm, danger, disabled, testId }: { label: string; confirmLabel?: string; prompt?: string; onConfirm: () => void | Promise<void>; danger?: boolean; disabled?: boolean; testId?: string }) {
  const [armed, setArmed] = useState(false);
  if (!armed) return <button type="button" className={`hud-btn ${danger ? "danger" : ""}`} disabled={disabled} data-testid={testId} onClick={() => setArmed(true)}>{label}</button>;
  return (
    <span className="hud-confirm">
      {prompt ? <b className="hud-warn-text" role="alert">{prompt}</b> : null}
      <button type="button" className="hud-btn danger" data-testid={testId ? `${testId}-yes` : undefined} onClick={async () => { setArmed(false); await onConfirm(); }}>{confirmLabel}</button>
      <button type="button" className="hud-btn ghost" onClick={() => setArmed(false)}>Vazgeç</button>
    </span>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="hud-field"><span>{label}</span>{children}</label>;
}

export function KV({ k, v, trust }: { k: string; v: ReactNode; trust?: "server" | "client" }) {
  return <div className="hud-kv"><dt>{k}</dt><dd>{v}{trust ? <> <Trust kind={trust} /></> : null}</dd></div>;
}

/** Eylem çalıştırıcı: meşgul/hata/başarı durumunu yönetir. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState<string | null>(null);
  const run = useCallback(async (fn: () => Promise<unknown>, okMsg = "Tamamlandı.") => {
    setBusy(true); setError(null); setDone(null);
    try { await fn(); setDone(okMsg); return true; } catch (e) { setError(errText(e)); return false; } finally { setBusy(false); }
  }, []);
  return { busy, error, done, run, clear: () => { setError(null); setDone(null); } };
}
export function ActionStatus({ a }: { a: { error: string | null; done: string | null } }) {
  return <>{a.error ? <Notice kind="error">{a.error}</Notice> : null}{a.done ? <Notice kind="ok">{a.done}</Notice> : null}</>;
}

/** Dar ekran mı? (mobil/tablet dikey) — ayrıntılar bu durumda tam ekran çekmece olarak açılır. */
export function useNarrow(px = 900): boolean {
  const q = () => typeof window !== "undefined" && typeof window.matchMedia === "function" && window.matchMedia(`(max-width: ${px}px)`).matches;
  const [n, setN] = useState(q);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const m = window.matchMedia(`(max-width: ${px}px)`); const on = () => setN(m.matches);
    m.addEventListener("change", on); return () => m.removeEventListener("change", on);
  }, [px]);
  return n;
}

/** Sağdan kayan ayrıntı çekmecesi: arka plana/Esc'ye dokununca kapanır; sayfa animasyonundan etkilenmesin diye kabuğa taşınır. */
export function Drawer({ title, onClose, children, testId }: { title: string; onClose: () => void; children: ReactNode; testId?: string }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    const prev = document.body.style.overflow; document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", k); document.body.style.overflow = prev; };
  }, [onClose]);
  return createPortal(
    <div className="u-drawer" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <aside className="u-sheet" role="dialog" aria-modal="true" aria-label={title} data-testid={testId}>
        <div className="dr-bar"><strong>{title}</strong><button type="button" className="hud-btn ghost" aria-label="Kapat" onClick={onClose}><Icon name="close" size={16} /> Kapat</button></div>
        {children}
      </aside>
    </div>,
    document.querySelector(".adm-shell") ?? document.body,
  );
}
