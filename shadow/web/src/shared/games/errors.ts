import { mapFirebaseError } from "../auth/errors";

export type GameErrorCode =
  | "empty" | "too-long" | "profanity" | "link" | "contact" | "repeat"       // içerik denetimi
  | "need-choice" | "need-three-words"                                        // oyuna özgü biçim
  | "not-found" | "closed" | "already-answered" | "locked" | "owner-closed"
  | "denied" | "network" | "not-signed-in" | "unknown";

export class GameError extends Error {
  constructor(public readonly code: GameErrorCode, public readonly cause?: unknown) { super(code); this.name = "GameError"; }
}

export function mapGameError(e: unknown): GameError {
  if (e instanceof GameError) return e;
  const a = mapFirebaseError(e);
  if (a.code === "permission") return new GameError("denied", e);
  if (a.code === "network") return new GameError("network", e);
  if (a.code === "not-signed-in") return new GameError("not-signed-in", e);
  return new GameError("unknown", e);
}
