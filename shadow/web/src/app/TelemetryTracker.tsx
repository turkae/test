import { useEffect, useMemo } from "react";
import { useLocation } from "react-router-dom";
import { isFirebaseConfigured } from "../shared/firebase/config";
import { getSenderAuth, getSenderDb } from "../shared/firebase/client";
import { ensureAnonymousSession } from "../shared/auth/accountService";
import { heartbeat } from "../shared/telemetry/telemetryService";
import { useAuth } from "./auth/AuthContext";
import { getActor, setActor, track } from "./track";

const HEARTBEAT_MS = 120_000;      // Spark yazma kotasını korumak için seyrek
const IDLE_STOP_MS = 20 * 60_000;  // 20 dk etkileşim yoksa kalp atışı durur → "Pasif"

/** Yolu anonimleştirir: kullanıcı adı yola yazılmaz (`/u/ad` → `/u/:profil`). */
export const normalizePath = (p: string) => p.replace(/^\/(u\/)?[^/]+$/, (m) => (m.startsWith("/app") || m === "/" ? m : "/u/:profil"));

/**
 * Girdiği saniyeden itibaren HERKES (kayıtlı olsun olmasın) için oturum + sayfa olayı yazar (İSTEMCİ BEYANI; yalnızca admin okur).
 * Giriş yapmış kullanıcı: kendi hesabıyla (role=user). Ziyaretçi: ayrı anonim gönderen oturumuyla (role=visitor).
 * Görünür sekmede ≥2 dk arayla `lastSeen` güncellenir (çevrimiçi göstergesi). Hiçbir hata kullanıcıya yansımaz.
 */
export function TelemetryTracker() {
  const loc = useLocation();
  const { phase, deps, account } = useAuth();
  const sender = useMemo(() => (isFirebaseConfigured() ? { auth: getSenderAuth(), db: getSenderDb() } : null), []);
  const username = account?.user.username;

  useEffect(() => {
    if (phase === "loading" || phase === "unconfigured") return;
    const path = normalizePath(loc.pathname);
    void (async () => {
      try {
        if (phase === "ready" && deps) { setActor({ deps, role: "user", ...(username ? { username } : {}) }); track("page_view", path); return; }
        if (!sender) return;
        await ensureAnonymousSession(sender.auth);
        setActor({ deps: sender, role: "visitor" });
        track("page_view", path);
      } catch { /* yut */ }
    })();
  }, [loc.pathname, phase, deps, sender, username]);

  useEffect(() => {
    let lastInput = Date.now();
    const bump = () => { lastInput = Date.now(); };
    const timer = setInterval(() => {
      const a = getActor();
      if (!a || document.visibilityState !== "visible" || Date.now() - lastInput > IDLE_STOP_MS) return;
      void heartbeat(a.deps);
    }, HEARTBEAT_MS);
    window.addEventListener("pointerdown", bump, { passive: true });
    window.addEventListener("keydown", bump);
    return () => { clearInterval(timer); window.removeEventListener("pointerdown", bump); window.removeEventListener("keydown", bump); };
  }, []);
  return null;
}
