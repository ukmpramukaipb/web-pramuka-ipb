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
  // `prepare: false` wajib untuk Supabase Transaction pooler (pgbouncer, port 6543).
  const client = postgres(url, { prepare: false, max: 5 });
  globalForDb.__pramukaDb = drizzle(client, { schema });
  return globalForDb.__pramukaDb;
}
