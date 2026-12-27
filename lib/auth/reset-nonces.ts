import "server-only";

/** Nonce tautan reset yang sudah dipakai (mode demo; memori proses). */
const globalForReset = globalThis as unknown as { __pramukaUsedResetNonces?: Set<string> };

export function usedResetNonces(): Set<string> {
  globalForReset.__pramukaUsedResetNonces ??= new Set();
  return globalForReset.__pramukaUsedResetNonces;
}
