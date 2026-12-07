import { useEffect, useState } from "react";
import { Navigate } from "react-router-dom";
import type { Deps } from "../../shared/auth/accountService";
import { clearVisits, loadVisitStats, type Distribution, type StatsResult } from "../../shared/analytics/visitService";
import type { Account } from "../../shared/domain/types";
import { t, tf, type MessageKey } from "../../shared/i18n";
import { useAuth } from "../auth/AuthContext";
import { Alert, Button } from "../components/ui";

/** "Kim baktı?": kimlik GÖSTERMEZ; yalnızca kendi profilinin kaba, doğrulanmamış (istemci beyanı) ziyaret istatistikleri. */
export function VisitorsPage() {
  const { phase, account, deps } = useAuth();
  if (phase === "signedOut") return <Navigate to="/app/login" replace />;
  if (phase === "needsProfile") return <Navigate to="/app/me" replace />;
  if (phase !== "ready" || !account || !deps) return <p className="sh-muted">{t("common.loading")}</p>;
  const st = account.user.status;
  if (st === "suspended" || st === "banned" || st === "deleted") return <Navigate to="/app/me" replace />;
  return <Visitors deps={deps} account={account} />;
}

const label = (k: string) => { const key = `visitors.cat.${k}` as MessageKey; return t(key) === key ? k : t(key); };

function Bars({ title, rows, testid }: { title: string; rows: Distribution; testid: string }) {
  const max = Math.max(1, ...rows.map((r) => r.n));
  return (
    <div data-testid={testid}>
      <h4>{title}</h4>
      {rows.length === 0 ? <div className="sh-muted">–</div> : rows.map((r) => (
        <div key={r.key} className="row" style={{ gap: 8 }}>
          <span style={{ width: 110 }}>{label(r.key)}</span>
          <span style={{ background: "currentColor", opacity: 0.5, height: 8, width: `${Math.round((r.n / max) * 100)}%`, minWidth: 4, borderRadius: 4 }} />
          <span>{r.n}</span>
        </div>
      ))}
    </div>
  );
}

function Visitors({ deps, account }: { deps: Deps; account: Account }) {
  const [res, setRes] = useState<StatsResult | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const load = () => loadVisitStats(deps, account.uid).then(setRes);
  useEffect(() => { void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [deps, account.uid]);
  const trackingOff = account.profile?.privacy.trackVisits === false;

  return (
    <div className="stack">
      <section className="sh-card stack" data-testid="visitors">
        <h2 style={{ margin: 0 }}>{t("visitors.title")}</h2>
        <Alert kind="info">{t("visitors.untrusted")}</Alert>
        <div className="sh-muted">{t("visitors.noIdentity")}</div>
        {trackingOff ? <Alert kind="info">{t("visitors.trackingOff")}</Alert> : null}
        {res === null ? <p className="sh-muted">{t("common.loading")}</p> : null}
        {res?.status === "locked" ? <div data-testid="visitors-locked"><h3>{t("visitors.locked.title")}</h3><Alert kind="info">{t("visitors.locked.body")}</Alert></div> : null}
        {res?.status === "error" ? <Alert>{t("visitors.error")}</Alert> : null}
        {res?.status === "ok" ? (
          <>
            {res.truncated ? <Alert kind="info">{t("visitors.truncated")}</Alert> : null}
            {res.stats.total === 0 ? <div className="sh-muted" data-testid="visitors-empty">{t("visitors.empty")}</div> : null}
            <div className="row" style={{ flexWrap: "wrap", gap: 16 }} data-testid="visitors-numbers">
              {([["total", res.stats.total], ["today", res.stats.today], ["last7", res.stats.last7], ["last30", res.stats.last30]] as const).map(([k, n]) => (
                <div key={k}><div className="sh-muted">{t(`visitors.${k}` as MessageKey)}</div><strong data-testid={`v-${k}`}>{n}</strong></div>
              ))}
              <div><div className="sh-muted">{t("visitors.sessions")}</div><strong data-testid="v-sessions">{res.stats.uniqueSessions}</strong></div>
            </div>
            <Bars title={t("visitors.daily")} rows={res.stats.daily.map((d) => ({ key: String(d.dayKey).slice(4), n: d.n }))} testid="v-daily" />
            <Bars title={t("visitors.device")} rows={res.stats.device} testid="v-device" />
            <Bars title={t("visitors.os")} rows={res.stats.os} testid="v-os" />
            <Bars title={t("visitors.browser")} rows={res.stats.browser} testid="v-browser" />
            <Bars title={t("visitors.source")} rows={res.stats.source} testid="v-source" />
            <div className="sh-muted">{t("visitors.retention")}</div>
            {note ? <Alert kind="ok">{note}</Alert> : null}
            <Button variant="danger" onClick={() => { void clearVisits(deps, account.uid).then((n) => { setNote(tf("visitors.cleared", { n })); return load(); }); }}>{t("visitors.clear")}</Button>
          </>
        ) : null}
      </section>
    </div>
  );
}
