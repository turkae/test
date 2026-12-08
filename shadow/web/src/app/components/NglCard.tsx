import type { CSSProperties, ReactNode } from "react";
import type { ShareCard } from "../../shared/domain/cards";
import { getLocale } from "../../shared/i18n";
import type { ThemeDef } from "../../shared/domain/validators";
import { Avatar } from "./ui";

/**
 * Tek bir paylaşım kartı (NGL tarzı): üstte gradyan bant + avatar + başlık işareti, altta soru metni.
 * İlk kart ("ngl") tam gradyan kahraman kartıdır. Hem sahibin kaydırmalı listesinde hem herkese açık sayfada kullanılır.
 */
export function NglCard({ card, avatarId, prompt, locked = false, onAvatar, theme, children }: {
  card: ShareCard; avatarId: string; prompt?: string; locked?: boolean; onAvatar?: () => void; theme?: ThemeDef; children?: ReactNode;
}) {
  const l = getLocale();
  const hero = card.id === "ngl";
  const th = hero ? theme : undefined;
  const style = { ["--from" as string]: th?.from ?? card.from, ["--to" as string]: th?.to ?? card.to } as CSSProperties;
  const av = (
    <>
      <Avatar id={avatarId} size={92} />
      {onAvatar ? <span className="ngl-pencil" aria-hidden="true">✎</span> : null}
    </>
  );
  return (
    <article className={`ngl-card${hero ? " ngl-card--hero" : ""}`} data-testid="question-card" data-card={card.id} style={style}>
      <div className="ngl-card-top">
        {locked ? <span className="ngl-pro" aria-label="PRO">🔒 PRO</span> : null}
        {onAvatar
          ? <button type="button" className="ngl-av" onClick={onAvatar} aria-label="avatar">{av}</button>
          : <span className="ngl-av">{av}</span>}
        {!hero ? <span className={`mk ${card.markClass}`}>{card.mark[l]}</span> : th?.mark ? <span className="mk mk-theme" data-testid="theme-mark">{th.mark}</span> : null}
      </div>
      <div className="ngl-card-body"><p data-testid="card-prompt">{prompt ?? card.prompt[l]}</p></div>
      {children}
    </article>
  );
}
