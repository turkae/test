import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import type { Deps, PublicProfile } from "../../shared/auth/accountService";
import { MESSAGE_MAX } from "../../shared/domain/contentFilter";
import { cardQuestionId } from "../../shared/domain/cards";
import { detectHints } from "../../shared/domain/hints";
import { pickRandomQuestion, type Question } from "../../shared/domain/questions";
import { getLocale, t, tf } from "../../shared/i18n";
import { MessageError } from "../../shared/messages/errors";
import { sendMessage } from "../../shared/messages/messageService";
import { isIpBanned, lookupNet, messageTelemetryDoc } from "../../shared/telemetry/telemetryService";
import { useAuth } from "../auth/AuthContext";
import { track } from "../track";
import { Alert, Button, messageErrorText } from "./ui";

const EMOJIS = ["😀", "😂", "😍", "🥺", "😮", "🔥", "💜", "👍"];
const cut = (s: string) => { const a = [...s]; return a.length > MESSAGE_MAX ? a.slice(0, MESSAGE_MAX).join("") : s; };

/**
 * Anonim gönderme formu. `senderDeps`: AYRI Firebase uygulaması (kayıtlı hesap oturumundan bağımsız anonim oturum).
 * Ziyaretçi kayıt olmadan, uygulama indirmeden mesaj atar. İçerik denetimi istemci tarafındadır (SECURITY B-5).
 */
export function SendForm({ senderDeps, target, cardId }: { senderDeps: Deps; target: PublicProfile; cardId?: string }) {
  const [body, setBody] = useState("");
  const [question, setQuestion] = useState<Question | null>(null);
  const [phase, setPhase] = useState<"idle" | "sending" | "sent">("idle");
  const [error, setError] = useState<string | null>(null);
  const [wait, setWait] = useState(0);
  const area = useRef<HTMLTextAreaElement>(null);
  const locale = getLocale();
  const { account } = useAuth();

  // Bekleme süresi sayacı (yalnızca kullanıcıya bilgi; asıl sınır kurallardadır).
  useEffect(() => {
    if (wait <= 0) return;
    const id = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(id);
  }, [wait]);

  const count = [...body].length;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (phase === "sending") return;
    setPhase("sending"); setError(null);
    const q = new URLSearchParams(window.location.search);
    try {
      // Telemetri (İSTEMCİ BEYANI; yalnızca admin görür): IP/cihaz özeti + yönetici IP engeli ön denetimi.
      const net = await lookupNet();
      if (await isIpBanned(senderDeps, net.ip)) throw new MessageError("ip-banned");
      const tel = await messageTelemetryDoc(senderDeps.auth.currentUser?.uid ?? "", account ? { uid: account.uid, username: account.user.username } : undefined);
      await sendMessage(senderDeps, {
        recipientUid: target.uid, body, ...(question ? { questionId: question.id } : cardId && cardId !== "ngl" ? { questionId: cardQuestionId(cardId) } : {}), ...(tel ? { telemetry: tel.data } : {}),
        hints: detectHints({ userAgent: navigator.userAgent, screenWidth: window.innerWidth, referrer: document.referrer, utmSource: q.get("utm_source") ?? q.get("ref") }),
      });
      track("message_sent", "/u/:profil", `@${target.username}`);
      setPhase("sent"); setBody(""); setQuestion(null);
    } catch (x) {
      setPhase("idle"); setError(messageErrorText(x));
      if (x instanceof MessageError && x.code === "cooldown") setWait(x.retryAfterSec ?? 0);
    }
  };

  if (phase === "sent") {
    return (
      <section className="sh-card stack" data-testid="send-done">
        <h3>{t("public.sentTitle")} 🎉</h3>
        <p>{t("send.sent.body")}</p>
        <div className="cta-box">
          <strong>{t("send.cta.title")}</strong>
          <p className="sh-muted">{t("send.cta.body")}</p>
          <Link to="/app/register" className="btn btn-primary btn-block">{t("send.cta.button")}</Link>
        </div>
        <Button variant="ghost" type="button" onClick={() => setPhase("idle")}>{t("send.again")}</Button>
      </section>
    );
  }

  return (
    <form className="sh-card stack" onSubmit={submit} noValidate>
      <h3>{tf("send.title", { name: target.profile.displayName })}</h3>
      <p className="sh-muted">{t("send.sub")}</p>
      {question ? (
        <div className="question-box" data-testid="chosen-question">
          <small>{t("send.question.label")}</small>
          <div>{question[locale]}</div>
          <button type="button" className="lang" onClick={() => setQuestion(null)}>{t("send.question.remove")}</button>
        </div>
      ) : null}
      <div className="f-field">
        <label htmlFor="send-body">{t("send.label")}</label>
        <textarea id="send-body" ref={area} rows={5} value={body} placeholder={t("send.placeholder")} onChange={(e) => setBody(cut(e.target.value))} />
        <small className={count > MESSAGE_MAX - 30 ? "count warn" : "count sh-muted"} data-testid="char-count">{tf("send.counter", { n: count, max: MESSAGE_MAX })}</small>
      </div>
      <div className="row">
        {!cardId || cardId === "ngl" ? <button type="button" className="btn btn-ghost" onClick={() => setQuestion(pickRandomQuestion(question?.id))}>{t("send.dice")}</button> : null}
        <div className="emoji-row" role="group" aria-label={t("send.emoji")}>
          {EMOJIS.map((em) => (
            <button key={em} type="button" className="emoji-btn" aria-label={em} onClick={() => setBody((b) => cut(b + em))}>{em}</button>
          ))}
        </div>
      </div>
      {error ? <Alert>{wait > 0 ? tf("msgerr.cooldown", { n: wait }) : error}</Alert> : null}
      <Button type="submit" disabled={phase === "sending" || wait > 0 || body.trim().length === 0}>{phase === "sending" ? t("send.sending") : t("send.submit")}</Button>
      <small className="sh-muted">{t("send.note")}</small>
    </form>
  );
}
