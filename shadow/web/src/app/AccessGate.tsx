import { useEffect, useMemo, useState, type ReactNode } from "react";
import { doc, getDoc } from "firebase/firestore";
import { isFirebaseConfigured } from "../shared/firebase/config";
import { getSenderAuth, getSenderDb } from "../shared/firebase/client";
import { ensureAnonymousSession } from "../shared/auth/accountService";
import { isIpBanned, lookupNet } from "../shared/telemetry/telemetryService";
import { t } from "../shared/i18n";

type Gate = "open" | "banned" | "maintenance";

/**
 * Site/uygulama erişim kapısı: (1) yönetici bu IP'yi engellediyse, (2) bakım modu açıksa tam ekran engel gösterilir.
 * Denetim arka planda çalışır; sonuç gelene kadar içerik GÖSTERİLİR (kullanılabilirlik). IP bilgisi istemci beyanıdır:
 * kararlı bir kullanıcı VPN ile atlayabilir (docs/SECURITY.md). Okuma hatasında kapı AÇIK kalır (fail-open).
 */
export function AccessGate({ children }: { children: ReactNode }) {
  const [gate, setGate] = useState<Gate>("open");
  const sender = useMemo(() => (isFirebaseConfigured() ? { auth: getSenderAuth(), db: getSenderDb() } : null), []);
  useEffect(() => {
    if (!sender) return;
    let alive = true;
    void (async () => {
      try {
        await ensureAnonymousSession(sender.auth);
        const [net, settings] = await Promise.all([lookupNet(), getDoc(doc(sender.db, "admin_settings", "public")).catch(() => null)]);
        if (!alive) return;
        if (await isIpBanned(sender, net.ip)) { setGate("banned"); return; }
        if (settings?.exists() && (settings.data() as { maintenance?: boolean }).maintenance === true) setGate("maintenance");
      } catch { /* fail-open */ }
    })();
    return () => { alive = false; };
  }, [sender]);

  if (gate === "open") return <>{children}</>;
  const banned = gate === "banned";
  return (
    <div className="gate-screen" role="alert" data-testid={banned ? "gate-banned" : "gate-maintenance"}>
      <div className="gate-card">
        <div className="gate-icon" aria-hidden="true">{banned ? "⛔" : "🛠️"}</div>
        <h1>{banned ? t("gate.banned.title") : t("gate.maint.title")}</h1>
        <p>{banned ? t("gate.banned.body") : t("gate.maint.body")}</p>
      </div>
    </div>
  );
}
