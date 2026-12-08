import type { CSSProperties, ReactNode } from "react";
import type { ShareCard } from "../../shared/domain/cards";
import { getLocale } from "../../shared/i18n";
import type { ThemeDef } from "../../shared/domain/validators";
import { Avatar } from "./ui";

/**
 * Tek bir paylaşım kartı (NGL tarzı): üstte gradyan bant + avatar + başlık işareti, altta soru metni.
 * İlk kart ("ngl") tam gradyan kahraman kartıdır. Hem sahibin kaydırmalı listesinde hem herkese açık sayfada kullanılır.
 */
export interface InlineEdit { value: string; max: number; onChange: (v: string) => void; onDone: () => void; mark?: { value: string; max: number; onChange: (v: string) => void } }
export function NglCard({ card, avatarId, photo, prompt, mark, locked = false, onAvatar, theme, edit, onPromptTap, children }: {
  card: ShareCard; avatarId: string; photo?: string; prompt?: string; mark?: string; locked?: boolean; onAvatar?: () => void; theme?: ThemeDef; edit?: InlineEdit | null; onPromptTap?: () => void; children?: ReactNode;
}) {
  const l = getLocale();
  const hero = card.id === "ngl";
  const th = hero ? theme : undefined;
  const style = { ["--from" as string]: th?.from ?? card.from, ["--to" as string]: th?.to ?? card.to } as CSSProperties;
  const av = (
    <>
      <Avatar id={avatarId} photo={photo} size={92} />
      {onAvatar ? <span className="ngl-pencil" aria-hidden="true">✎</span> : null}
    </>
  );
  return (
    <article className={`ngl-card${hero ? " ngl-card--hero" : ""}`} data-testid="question-card" data-card={card.id} style={style}
      onBlur={edit ? (e) => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) edit.onDone(); } : undefined}>
      <div className="ngl-card-top">
        {locked ? <span className="ngl-pro" aria-label="PRO">🔒 PRO</span> : null}
        {onAvatar
          ? <button type="button" className="ngl-av" onClick={onAvatar} aria-label="avatar">{av}</button>
          : <span className="ngl-av">{av}</span>}
        {!hero ? <span className={`mk ${card.markClass}`}>{card.mark[l]}</span>
          : edit?.mark ? <input className="ngl-mark-edit" data-testid="card-mark-edit" maxLength={edit.mark.max} value={edit.mark.value} placeholder="BAŞLIK" aria-label="Kart başlığı (boş bırakılabilir)" onChange={(e) => edit.mark!.onChange(e.target.value.replace(/\n/g, " "))} />
          : (mark ?? th?.mark) ? <span className="mk mk-theme" data-testid="theme-mark" onClick={onPromptTap} style={onPromptTap ? { cursor: "text" } : undefined}>{mark ?? th?.mark}</span> : null}
      </div>
      <div className="ngl-card-body">
        {edit ? (
          <textarea className="ngl-inline-edit" data-testid="card-prompt-edit" autoFocus rows={3} maxLength={edit.max} value={edit.value} aria-label="Kart metni"
            onChange={(e) => edit.onChange(e.target.value.replace(/\n/g, " "))}
            onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); (e.target as HTMLTextAreaElement).blur(); } }}
            onFocus={(e) => { const t = e.currentTarget; t.setSelectionRange(t.value.length, t.value.length); }} />
        ) : <p data-testid="card-prompt" onClick={onPromptTap} style={onPromptTap ? { cursor: "text" } : undefined}>{prompt ?? card.prompt[l]}</p>}
      </div>
      {children}
    </article>
  );
}
