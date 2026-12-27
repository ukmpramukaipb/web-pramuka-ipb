import { signToken, verifyToken } from "./signed-token";

/** Tautan pengaturan ulang sandi berlaku 60 menit dan sekali pakai (Req 1.4). */
export const RESET_TTL_MS = 60 * 60 * 1000;

interface ResetPayload extends Record<string, unknown> {
  p: "reset";
  sub: string;
  exp: number;
  n: string;
}

export function createResetToken(userId: string, nowMs: number, secret: string, nonce: string): Promise<string> {
  return signToken({ p: "reset", sub: userId, exp: nowMs + RESET_TTL_MS, n: nonce } satisfies ResetPayload, secret);
}

export type ResetCheck = { ok: true; userId: string; nonce: string } | { ok: false; reason: "invalid" | "expired" | "used" };

export async function verifyResetToken(
  token: string | undefined | null,
  nowMs: number,
  secret: string,
  isNonceUsed: (nonce: string) => boolean,
): Promise<ResetCheck> {
  const payload = await verifyToken<ResetPayload>(token, secret);
  if (!payload || payload.p !== "reset" || typeof payload.sub !== "string" || typeof payload.exp !== "number" || typeof payload.n !== "string") {
    return { ok: false, reason: "invalid" };
  }
  if (nowMs > payload.exp) return { ok: false, reason: "expired" };
  if (isNonceUsed(payload.n)) return { ok: false, reason: "used" };
  return { ok: true, userId: payload.sub, nonce: payload.n };
}
