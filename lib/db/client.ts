// Hanya untuk server. Tidak memakai `server-only` karena modul ini juga dipakai middleware
// (runtime Node.js) yang tidak dikompilasi dengan kondisi `react-server`.
import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;

export class DatabaseNotConfiguredError extends Error {
  constructor() {
    super("DATABASE_URL belum diatur. Lihat README bagian 'Variabel lingkungan'.");
    this.name = "DatabaseNotConfiguredError";
  }
}

export function isDatabaseConfigured(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

// Satu koneksi per proses; disimpan di globalThis agar HMR dev tidak membuka koneksi baru.
const globalForDb = globalThis as unknown as { __pramukaDb?: Database };

/**
 * Klien Drizzle yang dibuat lazy saat pertama dipakai. Mengimpor modul ini TIDAK membuka
 * koneksi, sehingga `next build` aman tanpa DATABASE_URL.
 */
export function getDb(): Database {
  if (globalForDb.__pramukaDb) return globalForDb.__pramukaDb;
  const url = process.env.DATABASE_URL;
  if (!url) throw new DatabaseNotConfiguredError();
  // Produksi memakai Supabase Transaction pooler (port 6543). Session pooler (5432) dibatasi 15 klien untuk
  // SEMUA fungsi Vercel sekaligus, jadi saat beberapa fungsi berjalan bersamaan muncul EMAXCONNSESSION.
  // Di Transaction pooler, postgres-js tidak boleh menumpuk (pipeline) beberapa kueri di satu koneksi:
  // kueri berikutnya bisa diteruskan ke koneksi server lain dan klien menggantung. `max_pipeline: 1`
  // mencegahnya; `prepare: false` wajib karena prepared statement tidak didukung di mode transaksi.
  // `max` kecil menjaga kuota koneksi paket Free; koneksi menganggur ditutup setelah 20 dtk.
  const client = postgres(url, { prepare: false, max: 3, max_pipeline: 1, idle_timeout: 20, connect_timeout: 15 });
  globalForDb.__pramukaDb = drizzle(client, { schema });
  return globalForDb.__pramukaDb;
}
