export type AccountErrorCode =
  | "invalid-email" | "weak-password" | "email-in-use" | "username-taken" | "username-empty" | "username-format"
  | "username-reserved" | "invalid-display-name" | "invalid-bio" | "invalid-avatar" | "invalid-credentials"
  | "too-many-requests" | "network" | "requires-recent-login" | "cooldown" | "premium-required"
  | "registrations-closed" | "account-blocked" | "profile-missing" | "not-signed-in" | "permission" | "unknown";

export class AccountError extends Error {
  constructor(public readonly code: AccountErrorCode, message?: string, public readonly cause?: unknown) {
    super(message ?? code);
    this.name = "AccountError";
  }
}

/** Firebase hata kodlarını (auth/*, permission-denied...) uygulama hata kodlarına çevirir. */
export function mapFirebaseError(e: unknown): AccountError {
  if (e instanceof AccountError) return e;
  const code = typeof e === "object" && e && "code" in e ? String((e as { code: unknown }).code) : "";
  switch (code) {
    case "auth/invalid-email": return new AccountError("invalid-email", undefined, e);
    case "auth/weak-password": return new AccountError("weak-password", undefined, e);
    case "auth/email-already-in-use": return new AccountError("email-in-use", undefined, e);
    case "auth/invalid-credential":
    case "auth/wrong-password":
    case "auth/user-not-found":
    case "auth/invalid-login-credentials": return new AccountError("invalid-credentials", undefined, e);
    case "auth/too-many-requests": return new AccountError("too-many-requests", undefined, e);
    case "auth/network-request-failed": return new AccountError("network", undefined, e);
    case "auth/requires-recent-login": return new AccountError("requires-recent-login", undefined, e);
    case "permission-denied": return new AccountError("permission", undefined, e);
    default: return new AccountError("unknown", e instanceof Error ? e.message : String(e), e);
  }
}
