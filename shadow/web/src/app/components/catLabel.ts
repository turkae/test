import { t, type MessageKey } from "../../shared/i18n";
/** Kaba kategori etiketi (cihaz/OS/tarayıcı/ekran/kaynak). Bilinmeyen değer olduğu gibi gösterilir. */
export function catLabel(k: string): string {
  const key = `visitors.cat.${k}` as MessageKey;
  const v = t(key);
  return v === key ? k : v;
}
