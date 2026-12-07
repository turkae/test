import { en } from "./en";
import { tr, type MessageKey } from "./tr";

export type Locale = "tr" | "en";
export type { MessageKey };

const catalogs: Record<Locale, Record<MessageKey, string>> = { tr, en };

export const DEFAULT_LOCALE: Locale = "tr";
let current: Locale = DEFAULT_LOCALE;

export function setLocale(locale: Locale): void {
  current = locale;
  if (typeof document !== "undefined") document.documentElement.lang = locale;
}

export function getLocale(): Locale {
  return current;
}

export function t(key: MessageKey): string {
  return catalogs[current][key] ?? catalogs[DEFAULT_LOCALE][key];
}

export const catalogsForTest = catalogs;

/** `{ad}` yer tutucularını doldurur. */
export function tf(key: MessageKey, vars: Record<string, string | number>): string {
  return t(key).replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));
}
