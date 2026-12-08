import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { onAuthStateChanged, type User } from "firebase/auth";
import { isFirebaseConfigured } from "../../shared/firebase/config";
import { getDb, getFirebaseAuth } from "../../shared/firebase/client";
import { ensureEmailIndex, loadAccount, type Deps } from "../../shared/auth/accountService";
import type { Account } from "../../shared/domain/types";
import { setLocale } from "../../shared/i18n";

/**
 * loading        : oturum durumu çözülüyor
 * unconfigured   : Firebase yapılandırması yok → hiçbir Firebase çağrısı yapılmaz
 * signedOut      : oturum yok
 * needsProfile   : Auth hesabı var ama users belgesi yok (kayıt yarıda kalmış)
 * ready          : hesap yüklendi (status herhangi bir değer olabilir: frozen/suspended...)
 */
export type AuthPhase = "loading" | "unconfigured" | "signedOut" | "needsProfile" | "ready";

export interface AuthState {
  phase: AuthPhase;
  user: User | null;
  account: Account | null;
  deps: Deps | null;
  refresh: () => Promise<void>;
}

export const AuthContext = createContext<AuthState>({ phase: "loading", user: null, account: null, deps: null, refresh: async () => {} });
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }: { children: ReactNode }) {
  const configured = isFirebaseConfigured();
  const [phase, setPhase] = useState<AuthPhase>(configured ? "loading" : "unconfigured");
  const [user, setUser] = useState<User | null>(null);
  const [account, setAccount] = useState<Account | null>(null);
  const deps = useMemo<Deps | null>(() => (configured ? { auth: getFirebaseAuth(), db: getDb() } : null), [configured]);
  const depsRef = useRef(deps);
  depsRef.current = deps;

  const load = useCallback(async (u: User | null) => {
    const d = depsRef.current;
    if (!d) return;
    setUser(u);
    if (!u) { setAccount(null); setPhase("signedOut"); return; }
    try {
      const acc = await loadAccount(d, u.uid);
      setAccount(acc);
      if (acc) setLocale(acc.user.locale);
      setPhase(acc ? "ready" : "needsProfile");
      if (acc) void ensureEmailIndex(d, u);
    } catch {
      setAccount(null); setPhase("needsProfile");
    }
  }, []);

  useEffect(() => {
    if (!deps) return;
    return onAuthStateChanged(deps.auth, (u) => { void load(u); });
  }, [deps, load]);

  const refresh = useCallback(async () => { await load(depsRef.current?.auth.currentUser ?? null); }, [load]);
  const value = useMemo(() => ({ phase, user, account, deps, refresh }), [phase, user, account, deps, refresh]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}
