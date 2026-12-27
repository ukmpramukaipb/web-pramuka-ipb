import "server-only";
import { eq, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { appUser } from "@/lib/db/schema";
import { INITIAL_LOCKOUT, type LockoutState } from "./lockout";

/**
 * Penyimpanan status penguncian login.
 * - Akun yang terdaftar (mode Supabase): kolom `login_fail_count`, `login_fail_window_start`,
 *   `locked_until` di `app_user`.
 * - Mode demo dan email yang TIDAK terdaftar: memori proses. Email tak dikenal ikut dihitung
 *   agar pesan penguncian tidak membocorkan apakah sebuah email terdaftar.
 */
export interface LoginAttemptStore {
  get(email: string): Promise<LockoutState>;
  save(email: string, state: LockoutState): Promise<void>;
}

const globalForAttempts = globalThis as unknown as { __pramukaLoginAttempts?: Map<string, LockoutState> };

function memoryMap(): Map<string, LockoutState> {
  globalForAttempts.__pramukaLoginAttempts ??= new Map();
  return globalForAttempts.__pramukaLoginAttempts;
}

export const memoryAttemptStore: LoginAttemptStore = {
  async get(email) {
    return memoryMap().get(email) ?? { ...INITIAL_LOCKOUT };
  },
  async save(email, state) {
    const map = memoryMap();
    if (state.failCount === 0 && state.lockedUntil === null) map.delete(email);
    else map.set(email, state);
    // Batasi ukuran agar tidak tumbuh tanpa batas.
    if (map.size > 10_000) map.delete(map.keys().next().value as string);
  },
};

const byEmail = (email: string) => eq(sql`lower(${appUser.email})`, email);

export const dbAttemptStore: LoginAttemptStore = {
  async get(email) {
    const [row] = await getDb()
      .select({ failCount: appUser.loginFailCount, windowStart: appUser.loginFailWindowStart, lockedUntil: appUser.lockedUntil })
      .from(appUser)
      .where(byEmail(email))
      .limit(1);
    return row ?? memoryAttemptStore.get(email);
  },
  async save(email, state) {
    const updated = await getDb()
      .update(appUser)
      .set({ loginFailCount: state.failCount, loginFailWindowStart: state.windowStart, lockedUntil: state.lockedUntil })
      .where(byEmail(email))
      .returning({ id: appUser.id });
    if (updated.length === 0) await memoryAttemptStore.save(email, state);
  },
};
