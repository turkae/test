/**
 * Aşama 7 için kilit/erişim altyapısı: oyun / soru paketi katalog okuması.
 * Kurallar sorguya göre değerlendirilir: Premium olmayan kullanıcı sorguda `tier == 'free'` kısıtı OLMADAN okuyamaz;
 * Premium kullanıcı `enabled == true` ile her ikisini okur. Bu işlev doğru kısıtları kurar; kilit asıl kurallardadır.
 * Not: Premium olmayan kullanıcı Premium içeriğin başlığını/sorularını OKUYAMAZ; vitrin için ayrı, herkese açık bir "tanıtım"
 * metni Aşama 7'de (ürün kararı) eklenmelidir.
 */
import { collection, getDocs, query, where } from "firebase/firestore";
import type { Deps } from "../auth/accountService";

export interface GameInfo { slug: string; kind: "game" | "pack"; titleTr: string; titleEn: string; tier: "free" | "premium"; order: number }

export async function listGames(deps: Deps, premium: boolean): Promise<GameInfo[]> {
  const base = collection(deps.db, "games");
  const q = premium ? query(base, where("enabled", "==", true)) : query(base, where("enabled", "==", true), where("tier", "==", "free"));
  const s = await getDocs(q);
  return s.docs.map((d) => { const g = d.data() as GameInfo; return { slug: d.id, kind: g.kind, titleTr: g.titleTr, titleEn: g.titleEn, tier: g.tier, order: g.order }; }).sort((a, b) => a.order - b.order);
}
