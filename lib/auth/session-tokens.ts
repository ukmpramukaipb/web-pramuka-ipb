import { signToken, verifyToken } from "./signed-token";

/**
 * Sesi berakhir setelah 30 menit tanpa aktivitas (Req 1.5). Umur cookie aktivitas dan penanda masuk sama dengan
 * batas ini. Aktivitas = membuka halaman portal, atau detak dari `PenjagaSesi` saat pengguna benar-benar memakai
 * halaman (lihat lib/auth/penjaga-sesi.ts).
 */
export const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
/** Cookie aktivitas ditulis ulang paling sering sekali per menit. */
export const ACTIVITY_REFRESH_MS = 60 * 1000;

export const ACTIVITY_COOKIE = "rp_aktif";
export const DEMO_SESSION_COOKIE = "rp_demo";
export const RESET_SESSION_COOKIE = "rp_reset";

/** Opsi cookie sesi: httpOnly, SameSite=Lax, Secure di produksi, umur = batas idle. */
export function sessionCookieOptions(maxAgeMs: number = IDLE_TIMEOUT_MS) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: Math.floor(maxAgeMs / 1000),
  };
}

/**
 * Opsi cookie penanda "sedang masuk" (`PENANDA_MASUK`, lihat lib/auth/sesi-publik.ts). Sengaja terbaca
 * peramban agar halaman publik tahu perlu mengakhiri sesi; isinya hanya "1" dan tidak memberi akses.
 */
export function markerCookieOptions(maxAgeMs: number = IDLE_TIMEOUT_MS) {
  return { ...sessionCookieOptions(maxAgeMs), httpOnly: false };
}
/** Murni: apakah aktivitas terakhir sudah melewati batas idle. */
export function isIdleExpired(lastActiveMs: number, nowMs: number): boolean {
  return nowMs - lastActiveMs > IDLE_TIMEOUT_MS;
}

export function needsActivityRefresh(lastActiveMs: number, nowMs: number): boolean {
  return nowMs - lastActiveMs >= ACTIVITY_REFRESH_MS;
}

/* ---------- Cookie aktivitas (dipakai kedua mode) ---------- */

interface ActivityPayload extends Record<string, unknown> {
  sub: string;
  t: number;
}

export function createActivityToken(userId: string, nowMs: number, secret: string): Promise<string> {
  return signToken({ sub: userId, t: nowMs } satisfies ActivityPayload, secret);
}

export type ActivityCheck = { status: "valid"; lastActiveMs: number } | { status: "expired" } | { status: "invalid" };

/**
 * Cookie aktivitas wajib ada, sah, milik `userId`, dan belum melewati batas idle.
 * Cookie hilang/rusak/milik akun lain dianggap tidak sah → sesi diakhiri (gagal tertutup).
 */
export async function checkActivityToken(token: string | undefined, userId: string, nowMs: number, secret: string): Promise<ActivityCheck> {
  const payload = await verifyToken<ActivityPayload>(token, secret);
  if (!payload || payload.sub !== userId || typeof payload.t !== "number") return { status: "invalid" };
  if (payload.t > nowMs + 60_000) return { status: "invalid" };
  if (isIdleExpired(payload.t, nowMs)) return { status: "expired" };
  return { status: "valid", lastActiveMs: payload.t };
}

/* ---------- Cookie sesi demo ---------- */

interface DemoSessionPayload extends Record<string, unknown> {
  demo: string;
  iat: number;
}

export function createDemoSessionToken(demoUserId: string, nowMs: number, secret: string): Promise<string> {
  return signToken({ demo: demoUserId, iat: nowMs } satisfies DemoSessionPayload, secret);
}

export async function readDemoSessionToken(token: string | undefined, secret: string): Promise<string | null> {
  const payload = await verifyToken<DemoSessionPayload>(token, secret);
  return payload && typeof payload.demo === "string" ? payload.demo : null;
}
