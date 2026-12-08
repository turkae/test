import { useEffect, useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { loadVisitStats } from "../../shared/analytics/visitService";
import { CARDS } from "../../shared/domain/cards";
import { t } from "../../shared/i18n";
import { useAuth } from "../auth/AuthContext";
import { Avatar, Button } from "../components/ui";
import { PhotoDialog } from "../components/PhotoDialog";
import { updateProfile } from "../../shared/auth/accountService";
import { useInbox } from "../inbox/InboxContext";
import { getFlag, setFlag } from "../ngl/local";
import { ngl } from "../ngl/strings";
import { copyText } from "../../shared/share/nativeShare";
import { getRecovery } from "../ngl/local";
import { cardLink, EditProfile } from "./MePage";

const Chevron = () => <span className="ngl-chev" aria-hidden="true">›</span>;
const Check = () => <span className="ngl-check" aria-hidden="true">✓</span>;
const Ring = () => <span className="ngl-ring" aria-hidden="true" />;
const Lock = () => <span className="ngl-lock" aria-hidden="true">🔒</span>;

/** NGL tarzı profil: istatistikler, ilerleme kartı ve görevler. İlerleme bayrakları yalnızca bu cihazda tutulur. */
export function ProfilePage() {
  const { phase, account, deps, refresh } = useAuth();
  const { msgs } = useInbox();
  const nav = useNavigate();
  const [editing, setEditing] = useState(false);
  const [photoDlg, setPhotoDlg] = useState(false);
  const [views, setViews] = useState<string>("–");
  const [note, setNote] = useState<string | null>(null);
  const [tick, setTick] = useState(0);
  const uid = account?.uid;
  useEffect(() => {
    if (!deps || !uid) return;
    let alive = true;
    loadVisitStats(deps, uid).then((r) => { if (alive && r.status === "ok") setViews(String(r.stats.total)); }).catch(() => {});
    return () => { alive = false; };
  }, [deps, uid]);
  if (phase === "signedOut") return <Navigate to="/" replace />;
  if (phase !== "ready" || !account || !deps) return <p className="sh-muted ngl-pad">{t("common.loading")}</p>;
  const { user, profile } = account;
  const replied = (msgs ?? []).filter((m) => !!m.reply).length;
  const hasMsgs = (msgs?.length ?? 0) > 0;
  const tasks = [
    { id: "avatar", label: ngl("taskAvatar"), pct: 10, done: getFlag("avatar"), locked: false },
    { id: "shared", label: ngl("taskShare"), pct: 30, done: getFlag("shared"), locked: false },
    { id: "reply", label: ngl("taskReply"), pct: 20, done: replied > 0, locked: !hasMsgs },
    { id: "bio", label: ngl("taskBio"), pct: 10, done: getFlag("bio"), locked: false },
    { id: "game", label: "Confessions", pct: 30, done: getFlag("shared.confess"), locked: false },
  ];
  const total = tasks.filter((x) => x.done).reduce((a, x) => a + x.pct, 0);
  const link = cardLink(user.usernameLower, "ngl");
  const run = async (id: string) => {
    void tick;
    if (id === "avatar") { setPhotoDlg(true); return; }
    if (id === "shared") { nav("/app/me"); return; }
    if (id === "reply") { nav("/app/inbox"); return; }
    if (id === "game") { nav("/app/me?card=confess"); return; }
    if (id === "bio") {
      const ok = await copyText(link);
      setNote(ok ? ngl("bioHint") : t("play.copyFail"));
      if (ok) { setFlag("bio"); setTick((x) => x + 1); }
    }
  };
  return (
    <div className="ngl-profile">
      <header className="ngl-ptop">
        <button type="button" className="ngl-back" aria-label={ngl("back")} onClick={() => nav("/app/me")}>‹</button>
        <h1>{ngl("profile")}</h1>
        <Link to="/app/visitors" className="ngl-eye" aria-label={t("nav.visitors")}>👁</Link>
      </header>
      <div className="ngl-phead">
        <button type="button" className="ngl-av ngl-av--big" aria-label={t("profile.avatar")} onClick={() => setPhotoDlg(true)}><Avatar id={profile?.avatarId ?? "a01"} photo={profile?.photo} size={120} /><span className="ngl-pencil" aria-hidden="true">✎</span></button>
        <h2 data-testid="profile-name">@{user.username}</h2>
        <button type="button" className="ngl-linkpill" data-testid="profile-link" onClick={async () => { if (await copyText(link)) setNote(t("play.copyDone")); }}>🔗 {link.replace(/^https?:\/\//, "")}</button>
        {getRecovery() ? <p className="ngl-recovery" data-testid="recovery">Kurtarma kodun: <code>{getRecovery()}</code><br /><small>Başka cihazdan girmek için sakla. Kimseyle paylaşma.</small></p> : null}
        {account.premium ? <span className="sh-badge">{t("profile.premiumOn")}</span> : null}
      </div>
      <div className="ngl-stats">
        <Link to="/app/inbox" className="ngl-stat" aria-label={ngl("messages")}><b data-testid="stat-messages">{msgs?.length ?? 0}</b><span>{ngl("messages")} ›</span></Link>
        <Link to="/app/inbox?tab=replied" className="ngl-stat" aria-label={ngl("replies")}><b data-testid="stat-replies">{replied}</b><span>{ngl("replies")} ›</span></Link>
        <div><b data-testid="stat-views">{views}</b><span>{ngl("views")}</span></div>
      </div>
      {note ? <p className="ngl-note" role="status">{note}</p> : null}
      {photoDlg && profile ? <PhotoDialog avatarId={profile.avatarId} hasPhoto={!!profile.photo} onClose={() => setPhotoDlg(false)}
        onPhoto={async (d) => { await updateProfile(deps, account.uid, { photo: d }); setFlag("avatar"); await refresh(); }}
        onRemove={async () => { await updateProfile(deps, account.uid, { photo: null }); await refresh(); }}
        onAvatar={async (id) => { await updateProfile(deps, account.uid, { avatarId: id, photo: null }); setFlag("avatar"); await refresh(); }} /> : null}
      {editing && profile ? (
        <div className="ngl-edit"><EditProfile onClose={async (changed) => { setEditing(false); if (changed) await refresh(); }} /></div>
      ) : (
        <>
          <section className="ngl-progress" aria-label={ngl("moreTitle")}>
            <div>
              <h3>{ngl("moreTitle")}</h3>
              <div className="ngl-bar"><i style={{ width: `${total}%` }} /></div>
              <p>{ngl("moreSub")} ⬇</p>
            </div>
            <span className="ngl-pct" data-testid="progress-pct">{total}%</span>
          </section>
          <h4 className="ngl-sec">💡 {ngl("basics")}</h4>
          <ul className="ngl-tasks">
            {tasks.filter((x) => x.id !== "game").map((x) => (
              <li key={x.id}>
                <button type="button" className={`ngl-task${x.locked ? " lock" : ""}`} disabled={x.locked} data-testid={`task-${x.id}`} onClick={() => void run(x.id)}>
                  {x.done ? <Check /> : x.locked ? <Lock /> : <Ring />}
                  <span>{x.label}</span>
                  <b className="ngl-plus">+{x.pct}%</b><Chevron />
                </button>
              </li>
            ))}
          </ul>
          <h4 className="ngl-sec">↗ {ngl("levelUp")}</h4>
          <section className="ngl-game" style={{ ["--from" as string]: CARDS[1]!.from, ["--to" as string]: CARDS[1]!.to }}>
            <span className="ngl-plus">+30%</span>
            <span className="mk mk-confess">{CARDS[1]!.mark.tr}</span>
            <p>{ngl("gameSub")}</p>
            <Button type="button" onClick={() => void run("game")}>{ngl("gameShare")}</Button>
          </section>
          <button type="button" className="ngl-edit-btn" onClick={() => setEditing(true)}>{ngl("editProfile")}</button>
        </>
      )}
    </div>
  );
}
