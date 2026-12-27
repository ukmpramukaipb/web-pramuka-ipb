import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { supabaseAnonKey, supabaseUrl } from "@/lib/env";
import { SupabaseNotConfiguredError } from "./config";

/**
 * Klien Supabase untuk Server Component, Server Action, dan Route Handler (kunci anon +
 * cookie sesi pengguna; tunduk pada RLS). Dibuat per request.
 */
export async function createSupabaseServerClient() {
  const url = supabaseUrl();
  const key = supabaseAnonKey();
  if (!url || !key) throw new SupabaseNotConfiguredError();
  const store = await cookies();
  return createServerClient(url, key, {
    cookies: {
      getAll: () => store.getAll(),
      setAll(list) {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Dipanggil dari Server Component (cookie read-only); middleware yang menyegarkan sesi.
        }
      },
    },
  });
}
