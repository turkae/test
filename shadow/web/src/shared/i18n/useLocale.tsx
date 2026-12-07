import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from "react";
import { DEFAULT_LOCALE, getLocale, setLocale as setGlobalLocale, type Locale } from "./index";

interface Ctx { locale: Locale; setLocale: (l: Locale) => void }
const LocaleContext = createContext<Ctx>({ locale: DEFAULT_LOCALE, setLocale: () => {} });

const KEY = "shadow.locale";
function initial(): Locale {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "tr" || v === "en") { setGlobalLocale(v); return v; }
  } catch { /* depolama kapalı */ }
  return getLocale();
}

/** Dil değişince alt ağaç yeniden oluşturulur (t() global katalogdan okur). */
export function LocaleProvider({ children }: { children: ReactNode }) {
  const [locale, setState] = useState<Locale>(initial);
  const setLocale = useCallback((l: Locale) => {
    setGlobalLocale(l);
    try { localStorage.setItem(KEY, l); } catch { /* yoksay */ }
    setState(l);
  }, []);
  const value = useMemo(() => ({ locale, setLocale }), [locale, setLocale]);
  return <LocaleContext.Provider value={value}><div key={locale}>{children}</div></LocaleContext.Provider>;
}
export const useLocale = () => useContext(LocaleContext);
