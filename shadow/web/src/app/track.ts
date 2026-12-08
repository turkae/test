import type { Deps } from "../shared/auth/accountService";
import { logEvent, type EventType } from "../shared/telemetry/telemetryService";

/** Geçerli telemetri aktörü: giriş yapmış kullanıcı (role=user) ya da anonim ziyaretçi oturumu (role=visitor). TelemetryTracker günceller. */
interface Actor { deps: Deps; role: "user" | "visitor"; username?: string }
let actor: Actor | null = null;
export const setActor = (a: Actor | null) => { actor = a; };
export const getActor = () => actor;

/** Hata fırlatmaz; aktör yoksa sessizce çıkar. `target`: bakılan profil / gönderilen alıcı gibi hedef (yalnızca admin görür). */
export function track(type: EventType, path: string, target?: string): void {
  if (!actor) return;
  void logEvent(actor.deps, actor.role, type, path, target, actor.username);
}
