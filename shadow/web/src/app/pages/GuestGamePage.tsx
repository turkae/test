import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { isFirebaseConfigured } from "../../shared/firebase/config";
import { getSenderAuth, getSenderDb } from "../../shared/firebase/client";
import { answerKindOf, gameById, type Choice } from "../../shared/games/catalog";
import { GameError } from "../../shared/games/errors";
import { ANSWER_MAX, lookupSession, submitAnswer, type GuestView } from "../../shared/games/gameService";
import { getLocale, t, tf, type MessageKey } from "../../shared/i18n";
import { Alert, Button } from "../components/ui";

const gameErr = (e: unknown) => (e instanceof GameError ? t(`gameerr.${e.code}` as MessageKey) : t("gameerr.unknown"));

/** Herkese açık oyun bağlantısı (/g/{id}): kayıt gerekmez; konuk ayrı anonim oturumla yanıtlar. Kimlik gösterilmez/toplanmaz. */
export function GuestGamePage() {
  const { sessionId = "" } = useParams();
  const deps = useMemo(() => (isFirebaseConfigured() ? { auth: getSenderAuth(), db: getSenderDb() } : null), []);
  const [state, setState] = useState<"loading" | "unconfigured" | "unavailable" | GuestView>("loading");
  const [text, setText] = useState("");
  const [choice, setChoice] = useState<Choice | undefined>();
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const locale = getLocale();

  useEffect(() => {
    let alive = true;
    if (!deps) { setState("unconfigured"); return; }
    lookupSession(deps, sessionId).then((r) => { if (alive) setState(r.status === "ok" ? r.view : "unavailable"); }).catch(() => { if (alive) setState("unavailable"); });
    return () => { alive = false; };
  }, [deps, sessionId]);

  if (state === "loading") return <p className="sh-muted">{t("common.loading")}</p>;
  if (state === "unconfigured") return <section className="sh-card"><Alert kind="info">{t("unconfigured.body")}</Alert></section>;
  if (state === "unavailable" || state.session.status !== "open")
    return <section className="sh-card" data-testid="game-unavailable"><Alert kind="info">{t("games.guest.unavailable")}</Alert></section>;

  const { session, ownerName } = state;
  const game = gameById(session.gameId);
  const kind = answerKindOf(session.gameId);
  const choices: Choice[] = kind === "truthDare" ? ["truth", "dare"] : kind === "flag" ? ["red", "green"] : [];

  const send = async () => {
    if (!deps || busy) return;
    setBusy(true); setErr(null);
    try { await submitAnswer(deps, sessionId, session.gameId, { text, ...(choice ? { choice } : {}) }); setDone(true); } catch (e) { setErr(gameErr(e)); } finally { setBusy(false); }
  };

  return (
    <div className="stack">
      <section className="sh-card stack" data-testid="guest-game">
        <h2 style={{ margin: 0 }}>{tf("games.guest.title", { name: ownerName ?? "" })}</h2>
        <h3 style={{ margin: 0 }}>{game?.title[locale] ?? ""}</h3>
        {session.prompt ? <div className="question-box"><div data-testid="guest-prompt">{session.prompt}</div></div> : null}
        {done ? (
          <div data-testid="guest-done" className="stack">
            <Alert kind="ok">{t("games.guest.thanks")}</Alert>
            <Link to="/app/register">{t("games.guest.cta")}</Link>
          </div>
        ) : (
          <>
            {choices.length ? (
              <div role="radiogroup" aria-label={t("games.guest.choose")} className="row" style={{ gap: 8 }}>
                {choices.map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={choice === c} className={`theme-opt ${choice === c ? "sel" : ""}`} onClick={() => setChoice(c)}>{t(`games.choice.${c}` as MessageKey)}</button>
                ))}
              </div>
            ) : null}
            <div className="f-field">
              <label htmlFor="ganswer">{t("games.guest.answerLabel")}</label>
              <textarea id="ganswer" rows={3} maxLength={ANSWER_MAX} value={text} onChange={(e) => setText(e.target.value)} />
              <small className="sh-muted" data-testid="guest-count">{[...text].length}/{ANSWER_MAX}{kind === "threeWords" ? ` · ${t("games.guest.threeHint")}` : ""}</small>
            </div>
            {err ? <Alert>{err}</Alert> : null}
            <Button type="button" disabled={busy} onClick={() => void send()}>{t("games.guest.send")}</Button>
            <small className="sh-muted">{t("games.guest.note")}</small>
          </>
        )}
      </section>
    </div>
  );
}
