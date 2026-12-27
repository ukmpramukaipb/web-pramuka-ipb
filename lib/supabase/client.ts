"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

let browserClient: SupabaseClient | null | undefined;

/**
 * Klien Supabase untuk peramban (kunci anon, tunduk pada RLS). Mengembalikan `null` bila
 * Supabase belum dikonfigurasi (mode demo) agar komponen dapat menampilkan state kosong.
 */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (browserClient !== undefined) return browserClient;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  browserClient = url && key ? createBrowserClient(url, key) : null;
  return browserClient;
}
