import { useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { isFirebaseConfigured } from "../shared/firebase/config";
import { getSenderAuth, getSenderDb } from "../shared/firebase/client";
import { ensureAnonymousSession } from "../shared/auth/accountService";
import { logEvent } from "../shared/telemetry/telemetryService";
import { useAuth } from "./auth/AuthContext";

/**
 * Her sayfa görüntülemesini telemetriye yazar (İSTEMCİ BEYANI; yalnızca admin okur, bkz. SECURITY M).
 * Giriş yapmış kullanıcı: kendi hesabıyla (role=user). Ziyaretçi: ayrı anonim gönderen oturumuyla (role=visitor).
 * Hiçbir hata kullanıcıya yansımaz.
 */
export function TelemetryTracker() {
  const loc = useLocation();
  const { phase, deps } = useAuth();
  const sender = useMemo(() => (isFirebaseConfigured() ? { auth: getSenderAuth(), db: getSenderDb() } : null), []);
  useEffect(() => {
    if (phase === "loading" || phase === "unconfigured") return;
    const path = loc.pathname.replace(/^\/(u\/)?[^/]+$/, (m) => (m.startsWith("/app") || m === "/" ? m : "/u/:profil")); // kullanıcı adı yola yazılmaz
    void (async () => {
      try {
        if (phase === "ready" && deps) { await logEvent(deps, "user", "page_view", path); return; }
        if (!sender) return;
        await ensureAnonymousSession(sender.auth);
        await logEvent(sender, "visitor", "page_view", path);
      } catch { /* yut */ }
    })();
  }, [loc.pathname, phase, deps, sender]);
  return null;
}
