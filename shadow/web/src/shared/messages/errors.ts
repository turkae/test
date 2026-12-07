import { AccountError, mapFirebaseError } from "../auth/errors";

export type MessageErrorCode =
  | "empty" | "too-long" | "profanity" | "link" | "contact" | "repeat"      // içerik denetimi
  | "cooldown" | "daily-limit"                                               // istemci hız sınırı ön denetimi
  | "ip-banned"                                                               // yönetici bu IP'yi engellemiş (istemci beyanlı; bkz. SECURITY M)
  | "closed"                                                                  // alıcı mesaj kabul etmiyor / hesap görünmez
  | "denied"                                                                  // kurallar reddetti (engelli, sınır, vb. — ayrıntı VERİLMEZ)
  | "not-found" | "already-reported" | "invalid-reply" | "invalid-report"
  | "network" | "not-signed-in" | "unknown";

/** `retryAfterSec` yalnızca cooldown için anlamlıdır. */
export class MessageError extends Error {
  constructor(public readonly code: MessageErrorCode, public readonly retryAfterSec?: number, public readonly cause?: unknown) {
    super(code);
    this.name = "MessageError";
  }
}

export function mapMessageError(e: unknown): MessageError {
  if (e instanceof MessageError) return e;
  const a: AccountError = mapFirebaseError(e);
  if (a.code === "permission") return new MessageError("denied", undefined, e);
  if (a.code === "network") return new MessageError("network", undefined, e);
  if (a.code === "not-signed-in") return new MessageError("not-signed-in", undefined, e);
  return new MessageError("unknown", undefined, e);
}
