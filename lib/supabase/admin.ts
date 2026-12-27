import "server-only";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { SupabaseNotConfiguredError } from "./config";

let adminClient: SupabaseClient | undefined;

export function isSupabaseAdminConfigured(): boolean {
  return Boolean((process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL) && process.env.SUPABASE_SERVICE_ROLE_KEY);
}

/**
 * Klien service role — MELEWATI RLS. Hanya untuk server (cron, storage bertanda tangan,
 * administrasi akun). `server-only` membuat build gagal bila modul ini terimpor ke klien.
 */
export function getSupabaseAdmin(): SupabaseClient {
  if (adminClient) return adminClient;
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new SupabaseNotConfiguredError("SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY");
  adminClient = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  return adminClient;
}
