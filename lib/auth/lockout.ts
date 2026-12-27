/**
 * Logika penguncian login (Req 1.3) — fungsi murni.
 * 5 kegagalan dalam jendela 15 menit → login dikunci 15 menit.
 */
export const MAX_FAILURES = 5;
export const FAILURE_WINDOW_MS = 15 * 60 * 1000;
export const LOCK_DURATION_MS = 15 * 60 * 1000;

export interface LockoutState {
  failCount: number;
  /** Waktu kegagalan pertama dalam jendela berjalan. */
  windowStart: Date | null;
  lockedUntil: Date | null;
}

export const INITIAL_LOCKOUT: LockoutState = { failCount: 0, windowStart: null, lockedUntil: null };

export function isLocked(state: LockoutState, now: Date): boolean {
  return state.lockedUntil !== null && now.getTime() < state.lockedUntil.getTime();
}

/** Sisa waktu kunci dalam menit (dibulatkan ke atas), 0 bila tidak terkunci. */
export function remainingLockMinutes(state: LockoutState, now: Date): number {
  if (!isLocked(state, now) || !state.lockedUntil) return 0;
  return Math.ceil((state.lockedUntil.getTime() - now.getTime()) / 60_000);
}

/**
 * Catat satu kegagalan. Jendela dimulai ulang bila kegagalan sebelumnya > 15 menit lalu
 * atau kunci sebelumnya sudah habis. Kegagalan ke-5 dalam jendela memasang kunci 15 menit
 * dan mengosongkan penghitung.
 */
export function recordFailure(state: LockoutState, now: Date): LockoutState {
  if (isLocked(state, now)) return state;
  const windowExpired = state.windowStart === null || now.getTime() - state.windowStart.getTime() > FAILURE_WINDOW_MS;
  const base = windowExpired || state.lockedUntil !== null ? { failCount: 0, windowStart: now } : { failCount: state.failCount, windowStart: state.windowStart };
  const failCount = base.failCount + 1;
  if (failCount >= MAX_FAILURES) {
    return { failCount: 0, windowStart: null, lockedUntil: new Date(now.getTime() + LOCK_DURATION_MS) };
  }
  return { failCount, windowStart: base.windowStart, lockedUntil: null };
}

/** Login berhasil mengosongkan seluruh status. */
export function recordSuccess(): LockoutState {
  return { ...INITIAL_LOCKOUT };
}
