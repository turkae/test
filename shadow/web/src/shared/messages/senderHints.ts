/**
 * Gönderen ipuçları (Premium). Veri modeli (message_hints): YALNIZCA kaba kategoriler + gönderim zamanı; hepsi gönderenin
 * tarayıcısının beyanıdır (trust = client_reported). Kimlik, isim, konum, IP YOKTUR. `senderSession` (ham anonim oturum UID'si)
 * bu katmandan DIŞARI ÇIKMAZ. Okuma Premium kapısı kurallardadır (message_hints get/list: sahip + isPremium).
 */
import { collection, onSnapshot, query, where, Timestamp } from "firebase/firestore";
import type { Deps } from "../auth/accountService";
import type { BrowserCat, DeviceCat, OsCat, ScreenCat, SourceCat } from "../domain/hints";

export interface SenderHintView {
  id: string;                       // = mesaj kimliği
  deviceCat: DeviceCat; osCat: OsCat; browserCat: BrowserCat; screenCat: ScreenCat; source: SourceCat;
  sentAt: Date | null;
  trust: "client_reported";
}
export type DayPart = "night" | "morning" | "afternoon" | "evening";
/** Gönderim anının, bu cihazın yerel saatine göre kaba zaman dilimi. */
export function dayPartOf(d: Date): DayPart {
  const h = d.getHours();
  return h < 6 ? "night" : h < 12 ? "morning" : h < 18 ? "afternoon" : "evening";
}

interface RawHint {
  deviceCat: DeviceCat; osCat: OsCat; browserCat: BrowserCat; screenCat: ScreenCat; source: SourceCat; sentAt?: Timestamp | null;
}
const HINT_LIMIT = 200;

/**
 * Alıcının ipuçlarını dinler. Premium değilse kurallar sorguyu reddeder → `onLocked()`.
 * Yeni görünüm nesneleri yalnızca izin verilen alanları kopyalar (senderSession/recipientUid kopyalanmaz).
 */
export function subscribeSenderHints(
  deps: Deps, uid: string, onData: (byId: Map<string, SenderHintView>) => void, onLocked: () => void, onError: () => void,
): () => void {
  return onSnapshot(
    query(collection(deps.db, "message_hints"), where("recipientUid", "==", uid)),
    (s) => {
      const m = new Map<string, SenderHintView>();
      s.docs.slice(0, HINT_LIMIT).forEach((x) => {
        const d = x.data({ serverTimestamps: "estimate" }) as RawHint;
        m.set(x.id, { id: x.id, deviceCat: d.deviceCat, osCat: d.osCat, browserCat: d.browserCat, screenCat: d.screenCat, source: d.source,
          sentAt: d.sentAt ? d.sentAt.toDate() : null, trust: "client_reported" });
      });
      onData(m);
    },
    (e) => ((e as { code?: string }).code === "permission-denied" ? onLocked() : onError()),
  );
}
