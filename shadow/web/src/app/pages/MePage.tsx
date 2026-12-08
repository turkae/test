import { useEffect, useRef, useState } from "react";
import { Navigate, useSearchParams } from "react-router-dom";
import { unfreezeAccount, updateProfile } from "../../shared/auth/accountService";
import type { PrivacySettings } from "../../shared/domain/types";
import { AVATAR_IDS, BIO_MAX, THEMES, themeById } from "../../shared/domain/validators";
import { t, type MessageKey } from "../../shared/i18n";
import { getLocale } from "../../shared/i18n";
import { useAuth } from "../auth/AuthContext";
import { CompleteRegistrationPage } from "./AuthPages";
import { Alert, AvatarPicker, Button, Field, errorText } from "../components/ui";
import { PROMPT_MAX, PROMPT_PRESETS, QUESTIONS } from "../../shared/domain/questions";
import { CARDS, cardUrl, shortLink, type ShareCard } from "../../shared/domain/cards";
import { copyText, shareLink, shareStoryToInstagram, shareToWhatsApp } from "../../shared/share/nativeShare";
import { renderProfileSticker, shareOrDownload } from "../../shared/share/storyCard";
import { ShareGuide } from "../components/ShareGuide";
import { track } from "../track";
import { HomeTop } from "../components/HomeTop";
import { NglCard } from "../components/NglCard";
import { PhotoDialog } from "../components/PhotoDialog";
import { getPlatform, setFlag, setPlatform } from "../ngl/local";
import { ngl, stepTwo, type Platform } from "../ngl/strings";
import { tintOf, useTint } from "../ngl/tint";

const baseUrl = () => ((import.meta.env["VITE_PUBLIC_BASE_URL"] as string | undefined) || window.location.origin).replace(/\/$/, "");
export const profileUrl = (username: string) => `${baseUrl()}/u/${username}`;
export const cardLink = (username: string, cardId: string) => cardUrl(baseUrl(), username, cardId);




export function MePage() {
  const { phase, account, deps, refresh } = useAuth();
  if (phase === "signedOut") return <Navigate to="/" replace />;
  if (phase === "needsProfile") return <CompleteRegistrationPage />;
  if (phase !== "ready" || !account || !deps) return <p className="sh-muted ngl-pad">{t("common.loading")}</p>;
  const { user } = account;
  const status = user.status;

  if (status === "suspended" || status === "banned" || status === "deleted")
    return <section className="sh-card ngl-pad-card"><h2>@{user.username}</h2><Alert>{t(`account.notice.${status}` as MessageKey)}</Alert></section>;

  if (status === "frozen")
    return (
      <section className="sh-card ngl-pad-card"><h2>@{user.username}</h2><Alert kind="info">{t("account.notice.frozen")}</Alert>
        <Button onClick={async () => { await unfreezeAccount(deps, account.uid); await refresh(); }}>{t("account.unfreeze")}</Button></section>
    );

  return (
    <div className="ngl-home">
      <HomeTop tab="share" />
      <ShareHome account={account} deps={deps} refresh={refresh} />
    </div>
  );
}

type Acc = NonNullable<ReturnType<typeof useAuth>["account"]>;
type D = NonNullable<ReturnType<typeof useAuth>["deps"]>;

/** Kaydırmalı kart listesi + altta "1. Adım / 2. Adım" paylaşım paneli. */
function ShareHome({ account, deps, refresh }: { account: Acc; deps: D; refresh: () => Promise<void> }) {
  const p = account.profile!;
  const locale = getLocale();
  const [params] = useSearchParams();
  const startIdx = Math.max(0, CARDS.findIndex((c) => c.id === params.get("card")));
  const [idx, setIdx] = useState(startIdx);
  const [copied, setCopied] = useState(false);
  const [hint, setHint] = useState<string | null>(null);
  const [editor, setEditor] = useState(false);
  const [avatarPick, setAvatarPick] = useState(false);
  const [custom, setCustom] = useState(p.prompt ?? "");
  const [markTxt, setMarkTxt] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const rail = useRef<HTMLDivElement>(null);
  const [platform, setPlatformState] = useState<Platform>(getPlatform());
  const [guide, setGuide] = useState(false);
  const pickPlatform = (pl: Platform) => { setPlatformState(pl); setPlatform(pl); };
  const card: ShareCard = CARDS[idx]!;
  const locked = card.premium && !account.premium;
  const url = cardLink(account.user.usernameLower, card.id);
  const text = `${card.prompt[locale]} 👀`;
  const theme = themeById(p.themeId);
  // Tüm ekran, görünen kartın renkleriyle boyanır (ilk kartta seçili temayla).
  const [tf, tt] = idx === 0 ? tintOf(theme) : [card.from, card.to];
  useTint(tf, tt);

  useEffect(() => {
    const el = rail.current; const first = el?.children[0] as HTMLElement | undefined;
    if (el && first && startIdx > 0) el.scrollTo({ left: startIdx * (first.offsetWidth + 12), behavior: "auto" });
  }, [startIdx]);
  const onScroll = () => {
    const el = rail.current; const first = el?.children[0] as HTMLElement | undefined;
    if (!el || !first) return;
    const i = Math.min(CARDS.length - 1, Math.max(0, Math.round(el.scrollLeft / (first.offsetWidth + 12))));
    if (i !== idx) { setIdx(i); setCopied(false); setHint(null); }
  };
  const cardW = () => ((rail.current?.children[0] as HTMLElement | undefined)?.offsetWidth ?? 0) + 12;
  const goTo = (i: number) => rail.current?.scrollTo({ left: Math.min(CARDS.length - 1, Math.max(0, i)) * cardW(), behavior: "smooth" });
  const step = (d: number) => goTo(idx + d);
  // Masaüstü: fareyle sürükleyerek kaydırma (dokunmatik zaten yerel kaydırır), ok tuşları ve yan oklar.
  const dr = useRef({ on: false, moved: false, x: 0, left: 0 });
  const drag = {
    onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => { if (e.pointerType !== "mouse" || e.button !== 0) return; dr.current = { on: true, moved: false, x: e.clientX, left: e.currentTarget.scrollLeft }; },
    onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
      const d = dr.current; if (!d.on) return;
      const dx = e.clientX - d.x;
      if (!d.moved && Math.abs(dx) > 5) { d.moved = true; e.currentTarget.classList.add("dragging"); e.currentTarget.setPointerCapture(e.pointerId); }
      if (d.moved) e.currentTarget.scrollLeft = d.left - dx;
    },
    onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
      const d = dr.current; if (!d.on) return; d.on = false;
      if (d.moved) { e.currentTarget.classList.remove("dragging"); const w = cardW(); const dx = e.clientX - d.x; const base = d.left / w; goTo(Math.round(base - dx / w)); window.setTimeout(() => { d.moved = false; }, 0); }
    },
    onPointerCancel: (e: React.PointerEvent<HTMLDivElement>) => { dr.current.on = false; e.currentTarget.classList.remove("dragging"); },
    onClickCapture: (e: React.MouseEvent<HTMLDivElement>) => { if (dr.current.moved) { e.preventDefault(); e.stopPropagation(); } },
    onKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => { if (e.target !== e.currentTarget) return; if (e.key === "ArrowRight") { e.preventDefault(); step(1); } else if (e.key === "ArrowLeft") { e.preventDefault(); step(-1); } },
  };
  const save = async (u: { prompt?: string; mark?: string | null; avatarId?: string; themeId?: string; photo?: string | null }) => {
    setErr(null);
    try { await updateProfile(deps, account.uid, u); if (u.avatarId || u.photo) setFlag("avatar"); await refresh(); } catch (e) { setErr(errorText(e)); }
  };
  const themeMark = theme.mark ?? "";
  const curMark = p.mark ?? themeMark;
  const openEdit = () => { setCustom(p.prompt?.trim() || CARDS[0]!.prompt[locale]); setMarkTxt(curMark); setEditor(true); };
  // Kart üzerindeki metin + başlık işareti: yalnızca değişen alan kaydedilir (başlık boş bırakılabilir → gizlenir).
  const commitEdit = () => {
    const v = custom.trim(); const m = markTxt.trim();
    const u: { prompt?: string; mark?: string } = {};
    if (v && v !== p.prompt) u.prompt = v;
    if (m !== curMark.trim() && (theme.mark || p.mark !== undefined || m !== "")) u.mark = m;
    if (u.prompt !== undefined || u.mark !== undefined) void save(u);
  };
  // 🎨: her dokunuşta sıradaki tasarım (Premium değilse kilitli olanlar atlanır) uygulanır ve kaydedilir.
  const cycleTheme = () => {
    const pool = THEMES.filter((th) => !th.premium || account.premium);
    const i = pool.findIndex((th) => th.id === p.themeId);
    void save({ themeId: pool[(i + 1) % pool.length]!.id, ...(p.mark !== undefined ? { mark: null } : {}) });
  };
  const roll = () => {
    const pool = QUESTIONS.map((q) => q[locale]).filter((x) => x !== p.prompt && [...x].length <= PROMPT_MAX);
    const pick = pool[Math.floor(Math.random() * pool.length)]!;
    setCustom(pick); void save({ prompt: pick });
  };
  const done = (how: string) => { setFlag("shared"); if (card.id === "confess") setFlag("shared.confess"); track("share", "/app/me", how); };
  const copy = async () => {
    if (locked) return;
    const ok = await copyText(url);
    if (ok) { setCopied(true); setHint(null); setFlag("shared"); track("link_copy", "/app/me"); window.setTimeout(() => setCopied(false), 2500); } else setHint(t("play.copyFail"));
  };
  // "Paylaş!": önce NGL gibi kısa rehber açılır; son düğme gerçek paylaşımı yapar.
  const share = () => { if (!locked) setGuide(true); };
  const go = async () => {
    if (platform === "whatsapp") { await shareToWhatsApp(text, url); done("whatsapp"); setGuide(false); return; }
    if (platform === "x") { window.open(`https://twitter.com/intent/tweet?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`, "_blank", "noopener"); done("x"); setGuide(false); return; }
    if (platform === "instagram") {
      try {
        const png = await renderProfileSticker({ username: account.user.username, prompt: idx === 0 && p.prompt?.trim() ? p.prompt.trim() : card.prompt[locale], from: tf ?? card.from, to: tt ?? card.to, avatarHue: (Math.max(0, AVATAR_IDS.indexOf(p.avatarId)) * 47 + 270) % 360 });
        const how = await shareStoryToInstagram(png, url, tf ?? card.from, tt ?? card.to);
        if (how === "fallback") { await shareOrDownload(png, "shadow-hikaye.png", "SHADOW"); setHint(t("home.igHint")); }
        setCopied(true); done("instagram"); setGuide(false);
      } catch { setHint(t("play.copyFail")); }
      return;
    }
    const how = await shareLink(text, url);
    if (how === "copied") setCopied(true);
    if (how === "failed") setHint(t("play.copyFail"));
    if (how !== "cancelled" && how !== "failed") done(platform);
    setGuide(false);
  };
  const g = idx === 0 ? `linear-gradient(90deg,${theme.from},${theme.to})` : `linear-gradient(90deg,${card.from},${card.to})`;
  return (
    <>
      <div className="ngl-rail-wrap">
      <button type="button" className="ngl-arrow left" aria-label="Önceki kart" data-testid="rail-prev" disabled={idx === 0} onClick={() => step(-1)}>‹</button>
      <button type="button" className="ngl-arrow right" aria-label="Sonraki kart" data-testid="rail-next" disabled={idx === CARDS.length - 1} onClick={() => step(1)}>›</button>
      <div className="ngl-rail" ref={rail} onScroll={onScroll} data-testid="card-rail" tabIndex={0} role="region" aria-label="Kartlar" {...drag}>
        {CARDS.map((c) => {
          const lk = c.premium && !account.premium;
          const hero = c.id === "ngl";
          return (
            <NglCard key={c.id} card={c} avatarId={p.avatarId} photo={hero ? p.photo : undefined} locked={lk} theme={theme} prompt={hero ? (p.prompt?.trim() ? p.prompt.trim() : c.prompt[locale]) : undefined} onAvatar={hero ? () => setAvatarPick(true) : undefined}
              mark={hero ? p.mark : undefined}
              edit={hero && editor ? { value: custom, max: PROMPT_MAX, onChange: setCustom, onDone: commitEdit, mark: { value: markTxt, max: 12, onChange: setMarkTxt } } : null} onPromptTap={hero ? openEdit : undefined}>
              {hero ? <>
                <button type="button" className="ngl-brush" aria-label={ngl("cardStyle")} data-testid="edit-card" onClick={cycleTheme}>🎨</button>
                <button type="button" className="ngl-textbtn" aria-label={ngl("editCard")} aria-expanded={editor} data-testid="edit-text" onClick={() => { if (editor) { commitEdit(); setEditor(false); } else openEdit(); }}>Aa</button>
                {p.themeId !== "t_default" ? <button type="button" className="ngl-reset ngl-reset-card" data-testid="theme-reset" aria-label={ngl("reset")} title={ngl("reset")} onClick={() => void save({ themeId: "t_default", ...(p.mark !== undefined ? { mark: null } : {}) })}>↻</button> : null}
              </> : null}
            </NglCard>
          );
        })}
      </div>
      </div>
      {avatarPick ? <PhotoDialog avatarId={p.avatarId} hasPhoto={!!p.photo} onClose={() => setAvatarPick(false)}
        onPhoto={(d) => save({ photo: d })} onRemove={() => save({ photo: null })} onAvatar={(id) => save({ avatarId: id, photo: null })} /> : null}
      {editor && idx === 0 ? (
        <section className="ngl-panel stack">
          <strong>{t("home.promptTitle")}</strong>
          <div className="chip-row">
            {PROMPT_PRESETS.map((pr) => <button key={pr.tr} type="button" className={`chip${p.prompt === pr[locale] ? " on" : ""}`} onClick={() => save({ prompt: pr[locale] })}>{pr[locale]}</button>)}
            <button type="button" className="chip" data-testid="dice" onClick={roll} aria-label={t("play.diceHint")}>🎲 {t("play.dice")}</button>
          </div>
          <small className="sh-muted">{getLocale() === "tr" ? "Metni ve büyük başlığı doğrudan kartın üzerine yaz. Başlığı boş bırakırsan görünmez; bitirince Aa’ya dokun." : "Type the text and big title right on the card. Leave the title empty to hide it; tap Aa when done."}</small>
          {err ? <Alert>{err}</Alert> : null}
        </section>
      ) : null}
      <section className="ngl-sheet" aria-label={`@${account.user.username}`}>
        <h3>{ngl("step1")}</h3>
        {locked ? <p className="ngl-link muted">{ngl("locked")}</p> : <code className="ngl-link" data-testid="profile-link" title={url}>{shortLink(url)}</code>}
        {locked
          ? <a className="ngl-ghost" href="/app/premium" data-testid="unlock-card">{ngl("unlock")}</a>
          : <button type="button" className={`ngl-ghost${copied ? " ok" : ""}`} data-testid="copy-link" onClick={() => void copy()} aria-live="polite">{copied ? ngl("copied") : `🔗 ${ngl("copy")}`}</button>}
        <h3>{stepTwo(platform)}</h3>
        <button type="button" className="ngl-share" data-testid="share-btn" style={{ background: g }} disabled={locked} onClick={share}>{ngl("shareBtn")}</button>
        {hint ? <small className="sh-muted" role="status">{hint}</small> : null}
      </section>
      {guide ? <ShareGuide platform={platform} onPlatform={pickPlatform} onClose={() => setGuide(false)} onGo={go} /> : null}
    </>
  );
}

export function EditProfile({ onClose }: { onClose: (changed: boolean) => void }) {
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
    try { await updateProfile(deps!, account!.uid, { displayName, bio, avatarId, themeId, privacy, ...(themeId !== p.themeId && p.mark !== undefined ? { mark: null } : {}) }); if (avatarId !== p.avatarId) setFlag("avatar"); onClose(true); } catch (e) { setErr(errorText(e)); } finally { setBusy(false); }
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
