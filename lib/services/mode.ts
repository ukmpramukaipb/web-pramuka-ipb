/**
 * Penentuan sumber data lapisan service.
 *
 * - `db`   : Supabase aktif (mode autentikasi `supabase`) DAN `DATABASE_URL` terisi → Drizzle.
 * - `demo` : selain itu → repositori memori (`lib/services/demo`), diisi data contoh realistis
 *            dan bertahan selama proses server hidup.
 *
 * Syarat `supabase` disamakan dengan penulis Log_Audit: pada mode demo, ID akun berasal dari
 * akun demo statis yang tidak ada di tabel `app_user`, sehingga menulis ke basis data sungguhan
 * akan melanggar foreign key.
 */
import { isDatabaseConfigured } from "@/lib/db/client";
import { authMode } from "@/lib/env";

export type DataMode = "db" | "demo";

export function dataMode(): DataMode {
  return authMode() === "supabase" && isDatabaseConfigured() ? "db" : "demo";
}

export function usesDatabase(): boolean {
  return dataMode() === "db";
}
