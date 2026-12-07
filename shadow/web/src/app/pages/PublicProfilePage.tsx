import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";
import { getPublicProfile, type PublicProfile } from "../../shared/auth/accountService";
import { isFirebaseConfigured } from "../../shared/firebase/config";
import { getSenderAuth, getSenderDb } from "../../shared/firebase/client";
import { t } from "../../shared/i18n";
import { Alert, Avatar } from "../components/ui";

/**
 * Herkese açık profil. Ziyaretçi kimliği KAYITLI hesaptan bağımsız, ayrı bir ANONİM oturumla okunur
 * (getSenderAuth). Mesaj gönderme Aşama 4'te eklenecek; bu sayfada gönderme arayüzü YOKTUR.
 */
export function PublicProfilePage() {
  const { username = "" } = useParams();
  const [state, setState] = useState<"loading" | "notfound" | "unconfigured" | PublicProfile>("loading");
  useEffect(() => {
    let alive = true;
    if (!isFirebaseConfigured()) { setState("unconfigured"); return; }
    setState("loading");
    getPublicProfile({ auth: getSenderAuth(), db: getSenderDb() }, username)
      .then((p) => { if (alive) setState(p ?? "notfound"); })
      .catch(() => { if (alive) setState("notfound"); });
    return () => { alive = false; };
  }, [username]);

  if (state === "loading") return <p className="sh-muted">{t("common.loading")}</p>;
  if (state === "unconfigured") return <section className="sh-card"><h2>@{username}</h2><Alert kind="info">{t("unconfigured.body")}</Alert></section>;
  if (state === "notfound") return <section className="sh-card"><h2>@{username}</h2><Alert kind="info">{t("public.notFound")}</Alert></section>;
  return (
    <section className="sh-card profile-head">
      <Avatar id={state.profile.avatarId} size={96} />
      <div><h2>{state.profile.displayName}</h2><div className="sh-muted">@{state.username}</div></div>
      {state.profile.bio ? <p className="bio">{state.profile.bio}</p> : null}
      <Alert kind="info">{t("public.pending")}</Alert>
    </section>
  );
}
