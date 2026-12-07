import { useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { resolveProfile, type ProfileLookup } from "../../shared/auth/accountService";
import { isFirebaseConfigured } from "../../shared/firebase/config";
import { getFirebaseAuth, getSenderAuth, getSenderDb } from "../../shared/firebase/client";
import { detectHints } from "../../shared/domain/hints";
import { recordVisit } from "../../shared/analytics/visitService";
import { t } from "../../shared/i18n";
import { themeAccent } from "../../shared/domain/validators";
import { Alert, Avatar } from "../components/ui";
import { SendForm } from "../components/SendForm";

/**
 * Herkese açık profil + anonim mesaj gönderme. Ziyaretçi, KAYITLI hesap oturumundan bağımsız ayrı bir Firebase uygulamasında
 * (getSenderAuth) anonim oturum açar; kayıt veya uygulama gerekmez.
 * Hesap donmuş/askıda/yasaklıysa ya da sahibi mesaj kabulünü kapattıysa form GÖSTERİLMEZ, bilgi verilir.
 */
export function PublicProfilePage() {
  const { username = "" } = useParams();
  const [state, setState] = useState<"loading" | "unconfigured" | ProfileLookup>("loading");
  const senderDeps = useMemo(() => (isFirebaseConfigured() ? { auth: getSenderAuth(), db: getSenderDb() } : null), []);
  useEffect(() => {
    let alive = true;
    if (!senderDeps) { setState("unconfigured"); return; }
    setState("loading");
    resolveProfile(senderDeps, username)
      .then((p) => { if (alive) setState(p); })
      .catch(() => { if (alive) setState({ status: "notfound" }); });
    return () => { alive = false; };
  }, [username, senderDeps]);

  // Ziyaret kaydı: yalnızca profil görünür ve sahibi izin vermişse; kaba kategoriler, istemci beyanı. Hata kullanıcıya yansımaz.
  const visited = state !== "loading" && state !== "unconfigured" && state.status === "ok" ? state.profile : null;
  useEffect(() => {
    if (!visited || !senderDeps) return;
    const hints = detectHints({
      userAgent: navigator.userAgent, screenWidth: window.screen?.width ?? window.innerWidth, referrer: document.referrer,
      utmSource: new URLSearchParams(window.location.search).get("utm_source"),
    });
    void recordVisit(senderDeps, { profileUid: visited.uid, profile: visited.profile, hints, ownUid: getFirebaseAuth().currentUser?.uid ?? null });
  }, [visited, senderDeps]);

  if (state === "loading") return <p className="sh-muted">{t("common.loading")}</p>;
  if (state === "unconfigured") return <section className="sh-card"><h2>@{username}</h2><Alert kind="info">{t("unconfigured.body")}</Alert></section>;
  if (state.status === "notfound") return <section className="sh-card"><h2>@{username}</h2><Alert kind="info">{t("public.notFound")}</Alert></section>;
  if (state.status === "closed")
    return <section className="sh-card" data-testid="closed"><h2>@{state.username}</h2><h3>{t("public.closed.title")}</h3><Alert kind="info">{t("public.closed.body")}</Alert></section>;

  const { profile, username: name } = state.profile;
  return (
    <div className="stack">
      <section className="sh-card profile-head" data-testid="profile-head" data-theme={profile.themeId} style={{ borderColor: themeAccent(profile.themeId), boxShadow: `0 0 24px ${themeAccent(profile.themeId)}44` }}>
        <Avatar id={profile.avatarId} size={96} />
        <div><h2>{profile.displayName}</h2><div className="sh-muted">@{name}</div></div>
        {profile.bio ? <p className="bio">{profile.bio}</p> : null}
      </section>
      {profile.privacy.acceptingMessages && senderDeps
        ? <SendForm senderDeps={senderDeps} target={state.profile} />
        : <section className="sh-card" data-testid="closed"><h3>{t("public.closed.title")}</h3><Alert kind="info">{t("public.closed.body")}</Alert></section>}
    </div>
  );
}
