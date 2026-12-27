/**
 * Unit kerja untuk aksi tulis: perubahan data dan Log_Audit berhasil atau gagal bersama.
 *
 * - Mode `db`  : `db.transaction()`; `audit()` menulis lewat `tx` yang sama.
 * - Mode `demo`: `demoTransaction()` memulihkan data memori bila terjadi galat.
 *
 * Service memanggil `authorize()` SEBELUM `withTransaction()`, lalu membuat repositori dengan
 * `u.db` (lihat `lib/services/anggota/repo.ts`).
 */
import { type AuditEntry, writeAudit } from "@/lib/audit";
import { type Database, getDb } from "@/lib/db/client";
import { demoTransaction } from "./demo/store";
import { usesDatabase } from "./mode";

/** Eksekutor Drizzle: klien utama atau transaksi (keduanya punya select/insert/update/delete). */
export type DbExecutor = Pick<Database, "select" | "insert" | "update" | "delete">;

export interface UnitOfWork {
  /** Terisi hanya pada mode `db`. */
  db: DbExecutor | null;
  audit(entry: AuditEntry): Promise<void>;
}

export async function withTransaction<T>(fn: (u: UnitOfWork) => Promise<T>): Promise<T> {
  if (usesDatabase()) {
    return getDb().transaction(async (tx) => fn({ db: tx, audit: (entry) => writeAudit(entry, { tx }) }));
  }
  return demoTransaction(() => fn({ db: null, audit: (entry) => writeAudit(entry) }));
}

/** Eksekutor untuk pembacaan di luar transaksi (mode db). */
export function readExecutor(): DbExecutor | null {
  return usesDatabase() ? getDb() : null;
}
