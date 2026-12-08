import { type ReactNode, type InputHTMLAttributes, useId } from "react";
import { AccountError } from "../../shared/auth/errors";
import { t, tf, type MessageKey } from "../../shared/i18n";
import { MessageError } from "../../shared/messages/errors";
import { AVATAR_IDS } from "../../shared/domain/validators";

export function errorText(e: unknown): string {
  const code = e instanceof AccountError ? e.code : "unknown";
  return t(`err.${code}` as MessageKey);
}

/** Mesaj işlemleri hatası (içerik denetimi, hız sınırı, reddedilme...). */
export function messageErrorText(e: unknown): string {
  if (e instanceof MessageError) return tf(`msgerr.${e.code}` as MessageKey, { n: e.retryAfterSec ?? 0 });
  return errorText(e);
}

export function Field({ label, hint, ...props }: { label: string; hint?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <div className="f-field">
      <label htmlFor={id}>{label}</label>
      <input id={id} {...props} />
      {hint ? <small className="sh-muted">{hint}</small> : null}
    </div>
  );
}

export function Alert({ kind = "error", children }: { kind?: "error" | "ok" | "info"; children: ReactNode }) {
  return <p className={`sh-notice ${kind === "ok" ? "ok" : ""}`} role={kind === "error" ? "alert" : "status"}>{children}</p>;
}

export function Button({ variant = "primary", ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "danger" }) {
  return <button {...p} className={`btn btn-${variant} ${p.className ?? ""}`} />;
}

/** Hazır avatar: kimlikten türetilen gradyan + monogram. Harici görsel/yükleme yok (Storage gerekmez). */
export function Avatar({ id, size = 72, label, photo }: { id: string; size?: number; label?: string; photo?: string }) {
  if (photo) return <img className="avatar avatar-photo" src={photo} width={size} height={size} alt={label ?? "avatar"} style={{ width: size, height: size, borderRadius: size * 0.28, objectFit: "cover" }} />;
  const n = Math.max(0, AVATAR_IDS.indexOf(id));
  const hue = (n * 47 + 270) % 360;
  return (
    <svg role="img" aria-label={label ?? `avatar ${id}`} width={size} height={size} viewBox="0 0 64 64" className="avatar">
      <defs>
        <linearGradient id={`g${id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor={`hsl(${hue} 85% 60%)`} /><stop offset="1" stopColor={`hsl(${(hue + 60) % 360} 70% 28%)`} />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="18" fill={`url(#g${id})`} />
      <path d="M32 14c-9 0-15 6-15 14 0 7 4 11 4 17 0 3 2 5 11 5s11-2 11-5c0-6 4-10 4-17 0-8-6-14-15-14z" fill="rgba(8,4,15,.55)" />
      <circle cx="26" cy="30" r="3" fill="#fff" /><circle cx="38" cy="30" r="3" fill="#fff" />
    </svg>
  );
}

export function AvatarPicker({ value, onChange, compact = false }: { value: string; onChange: (id: string) => void; compact?: boolean }) {
  const ids = compact ? AVATAR_IDS.slice(0, 12) : AVATAR_IDS;
  return (
    <div className={`avatar-grid${compact ? " compact" : ""}`} role="radiogroup" aria-label={t("profile.avatar")}>
      {ids.map((id) => (
        <button key={id} type="button" role="radio" aria-checked={value === id} className={`avatar-opt ${value === id ? "sel" : ""}`} onClick={() => onChange(id)}>
          <Avatar id={id} size={compact ? 36 : 44} />
        </button>
      ))}
    </div>
  );
}
