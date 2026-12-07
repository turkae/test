import { useEffect, useMemo, useRef, useState } from "react";
import { Link, Navigate } from "react-router-dom";
import type { Deps } from "../../shared/auth/accountService";
import { gameById, type Choice, type ShowcaseItem } from "../../shared/games/catalog";
import { GameError } from "../../shared/games/errors";
import {
  closeSession, createSession, deleteAnswer, deleteSession, loadPackQuestions, loadShowcase, PROMPT_MAX, subscribeAnswers, subscribeMySessions,
  type GameAnswer, type GameSession,
} from "../../shared/games/gameService";
import type { Account } from "../../shared/domain/types";
import { getLocale, t, type MessageKey } from "../../shared/i18n";
import { renderStoryCard, shareOrDownload } from "../../shared/share/storyCard";
import { useAuth } from "../auth/AuthContext";
import { Alert, Button } from "../components/ui";

export const gameUrl = (id: string) => `${window.location.origin}/g/${id}`;
const gameErr = (e: unknown) => (e instanceof GameError ? t(`gameerr.${e.code}` as MessageKey) : t("gameerr.unknown"));
const pick = <T,>(a: readonly T[]): T => a[Math.floor(Math.random() * a.length)]!;

export function GamesPage() {
  const { phase, account, deps } = useAuth();
  if (phase === "signedOut") return <Navigate to="/app/login" replace />;
  if (phase === "needsProfile") return <Navigate to="/app/me" replace />;
  if (phase !== "ready" || !account || !deps) return <p className="sh-muted">{t("common.loading")}</p>;
  const st = account.user.status;
  if (st === "suspended" || st === "banned" || st === "deleted") return <Navigate to="/app/me" replace />;
  return <Hub deps={deps} account={account} />;
}

function Hub({ deps, account }: { deps: Deps; account: Account }) {
  const locale = getLocale();
  const [showcase, setShowcase] = useState<ShowcaseItem[] | null>(null);
  const [selected, setSelected] = useState<ShowcaseItem | null>(null);
  const [sessions, setSessions] = useState<GameSession[]>([]);
  const [openId, setOpenId] = useState<string | null>(null);
  const active = account.user.status === "active";

  useEffect(() => { void loadShowcase(deps, account.premium).then(setShowcase); }, [deps, account.premium]);
  useEffect(() => subscribeMySessions(deps, account.uid, setSessions, () => {}), [deps, account.uid]);
  const current = sessions.find((s) => s.id === openId) ?? null;

  return (
    <div className="stack">
      <section className="sh-card stack" data-testid="games">
        <h2 style={{ margin: 0 }}>{t("games.title")}</h2>
        <div className="sh-muted">{t("games.intro")}</div>
        {showcase === null ? <p className="sh-muted">{t("common.loading")}</p> : (
          <ul className="stack" style={{ listStyle: "none", padding: 0 }}>
            {showcase.map((g) => (
              <li key={g.id} data-testid={`game-${g.id}`}>
                {g.locked ? (
                  <Link to="/app/premium" className="sh-card" style={{ display: "block", opacity: 0.8 }} title={t("games.lockedHint")}>
                    <strong>{g.title[locale]}</strong> <small className="sh-badge" data-testid={`lock-badge-${g.id}`}>{t("common.premiumLocked")}</small>
                    <div className="sh-muted">{g.desc[locale]}</div>
                  </Link>
                ) : (
                  <button type="button" className="sh-card" style={{ display: "block", textAlign: "left", width: "100%", cursor: "pointer" }} disabled={!active} onClick={() => setSelected(g)}>
                    <strong>{g.title[locale]}</strong> <small className="sh-badge">{g.tier === "premium" ? t("games.premium") : t("games.free")}</small>
                    <div className="sh-muted">{g.desc[locale]}</div>
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        <small className="sh-muted">{t("games.anonymousNote")}</small>
      </section>

      {selected ? <Starter key={selected.id} deps={deps} uid={account.uid} item={selected} onStarted={(s) => { setSelected(null); setOpenId(s.id); }} /> : null}

      <section className="sh-card stack">
        <h3 style={{ margin: 0 }}>{t("games.mySessions")}</h3>
        {sessions.length === 0 ? <p className="sh-muted">{t("games.noSessions")}</p> : (
          <ul className="msg-list">
            {sessions.map((s) => (
              <li key={s.id}>
                <button className={`msg-item${s.id === openId ? " on" : ""}`} data-testid="session-item" onClick={() => setOpenId(s.id)}>
                  <span className="msg-snippet">{gameById(s.gameId)?.title[locale] ?? s.gameId}{s.prompt ? ` · ${s.prompt}` : ""}</span>
                  <span className="msg-meta">{t(s.status === "open" ? "games.status.open" : "games.status.closed")}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {current ? <SessionPanel key={current.id} deps={deps} account={account} session={current} onDeleted={() => setOpenId(null)} /> : null}
    </div>
  );
}

function Starter({ deps, uid, item, onStarted }: { deps: Deps; uid: string; item: ShowcaseItem; onStarted: (s: GameSession) => void }) {
  const locale = getLocale();
  const builtin = gameById(item.id);
  const [packQs, setPackQs] = useState<string[] | null>(builtin ? [] : null);
  const [packErr, setPackErr] = useState<string | null>(null);
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const last = useRef<string | null>(null);

  useEffect(() => {
    if (builtin) return;
    loadPackQuestions(deps, item.id, locale).then(setPackQs).catch((e) => { setPackQs([]); setPackErr(e instanceof GameError && e.code === "locked" ? t("games.pack.locked") : gameErr(e)); });
  }, [deps, item.id, builtin, locale]);

  const pool = builtin ? builtin.prompts.map((p) => p[locale]) : packQs ?? [];
  const dice = () => { const cand = pool.filter((p) => p !== last.current); const p = pick(cand.length ? cand : pool); last.current = p; setPrompt(p); };
  const start = async () => {
    setBusy(true); setErr(null);
    try { onStarted(await createSession(deps, uid, { gameId: item.id, prompt })); } catch (e) { setErr(gameErr(e)); } finally { setBusy(false); }
  };

  return (
    <section className="sh-card stack" data-testid="starter">
      <h3 style={{ margin: 0 }}>{item.title[locale]}</h3>
      {packQs === null ? <p className="sh-muted">{t("games.pack.loading")}</p> : null}
      {packErr ? <Alert kind="info">{packErr}</Alert> : null}
      <div className="row" style={{ gap: 8, flexWrap: "wrap" }}>
        <Button type="button" variant="ghost" disabled={pool.length === 0} onClick={dice}>{t("games.dice")}</Button>
      </div>
      <div className="f-field">
        <label htmlFor="gprompt">{t("games.custom")}</label>
        <textarea id="gprompt" rows={2} maxLength={PROMPT_MAX} value={prompt} onChange={(e) => setPrompt(e.target.value)} />
        <small className="sh-muted">{t("games.promptHint")} {[...prompt].length}/{PROMPT_MAX}</small>
      </div>
      {err ? <Alert>{err}</Alert> : null}
      <Button type="button" disabled={busy} onClick={() => void start()}>{t("games.start")}</Button>
    </section>
  );
}

const choiceLabel = (c: Choice | null) => (c ? t(`games.choice.${c}` as MessageKey) : null);

function SessionPanel({ deps, account, session, onDeleted }: { deps: Deps; account: Account; session: GameSession; onDeleted: () => void }) {
  const locale = getLocale();
  const [answers, setAnswers] = useState<GameAnswer[]>([]);
  const [note, setNote] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [confirm, setConfirm] = useState<"session" | string | null>(null);
  const game = gameById(session.gameId);
  const title = game?.title[locale] ?? session.gameId;
  const url = useMemo(() => gameUrl(session.id), [session.id]);

  useEffect(() => subscribeAnswers(deps, session.id, setAnswers, (e) => setNote({ kind: "error", text: gameErr(e) })), [deps, session.id]);

  const run = async (fn: () => Promise<void>, ok?: string) => { setNote(null); try { await fn(); if (ok) setNote({ kind: "ok", text: ok }); } catch (e) { setNote({ kind: "error", text: gameErr(e) }); } };
  const card = (a: GameAnswer) => run(async () => {
    const blob = await renderStoryCard({
      question: session.prompt ? `${title} · ${session.prompt}` : title, message: a.text, reply: choiceLabel(a.choice) ?? title,
      footer: `${t("inbox.card.footer")} ${url}`, labels: { brand: t("brand.name"), anonymous: t("inbox.anonymous"), reply: t("games.card.reply") },
    });
    const how = await shareOrDownload(blob, `shadow-game-${session.id}.png`, t("brand.name"));
    setNote({ kind: "ok", text: t(how === "shared" ? "games.card.shared" : "games.card.downloaded") });
  });

  return (
    <section className="sh-card stack" data-testid="session">
      <h3 style={{ margin: 0 }}>{title}</h3>
      {session.prompt ? <div className="question-box"><div>{session.prompt}</div></div> : null}
      <div>
        <small className="sh-muted">{t("games.link")}</small>
        <code className="link-box" data-testid="game-link">{url}</code>
        <Button type="button" variant="ghost" onClick={() => { void navigator.clipboard?.writeText(url).then(() => setCopied(true)).catch(() => {}); }}>{copied ? t("games.copied") : t("games.copy")}</Button>
      </div>
      {note ? <Alert kind={note.kind}>{note.text}</Alert> : null}
      <h4 style={{ margin: 0 }}>{t("games.answers")} ({answers.length})</h4>
      {answers.length === 0 ? <p className="sh-muted">{t("games.noAnswers")}</p> : (
        <ul className="msg-list" data-testid="answers">
          {answers.map((a) => (
            <li key={a.id} className="stack" data-testid="answer-item">
              {a.choice ? <span className="sh-badge">{choiceLabel(a.choice)}</span> : null}
              <blockquote className="msg-body">{a.text}</blockquote>
              <div className="row">
                <Button type="button" variant="ghost" onClick={() => void card(a)}>{t("games.card")}</Button>
                {confirm === a.id
                  ? <Button type="button" variant="danger" onClick={() => void run(() => deleteAnswer(deps, session.id, a.id)).then(() => setConfirm(null))}>{t("games.confirm")}</Button>
                  : <Button type="button" variant="ghost" onClick={() => setConfirm(a.id)}>{t("games.deleteAnswer")}</Button>}
              </div>
            </li>
          ))}
        </ul>
      )}
      <small className="sh-muted">{t("games.anonymousNote")}</small>
      <div className="row">
        {session.status === "open" && account.user.status === "active"
          ? <Button type="button" variant="ghost" onClick={() => void run(() => closeSession(deps, session.id))}>{t("games.closeSession")}</Button> : null}
        {confirm === "session"
          ? <Button type="button" variant="danger" onClick={() => void run(async () => { await deleteSession(deps, session.id); onDeleted(); })}>{t("games.confirm")}</Button>
          : <Button type="button" variant="danger" onClick={() => setConfirm("session")}>{t("games.deleteSession")}</Button>}
      </div>
    </section>
  );
}
