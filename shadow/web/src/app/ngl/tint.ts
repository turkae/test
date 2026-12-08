import { useEffect } from "react";

/** Arayüz tonu: seçili kartın/temanın renkleri tüm ekranı boyar (NGL'deki gibi). `.phone` değil `:root` değişkenleri kullanılır. */
export function useTint(from: string | undefined, to: string | undefined): void {
  useEffect(() => {
    const r = document.documentElement.style;
    if (from && to) { r.setProperty("--t-from", from); r.setProperty("--t-to", to); document.documentElement.dataset["tint"] = "1"; }
    return () => { r.removeProperty("--t-from"); r.removeProperty("--t-to"); delete document.documentElement.dataset["tint"]; };
  }, [from, to]);
}

/** Varsayılan tema ekranı boyamaz (NGL'deki gibi sade lavanta zemin); diğer temalar boyar. */
export const tintOf = (th: { id: string; from: string; to: string }): [string | undefined, string | undefined] => (th.id === "t_default" ? [undefined, undefined] : [th.from, th.to]);
