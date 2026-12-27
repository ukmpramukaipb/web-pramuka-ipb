import { createServerClient } from "@supabase/ssr";
import { type NextRequest, NextResponse } from "next/server";
import { supabaseAnonKey, supabaseUrl } from "@/lib/env";
import { SupabaseNotConfiguredError } from "./config";

/**
 * Klien Supabase untuk middleware (pola @supabase/ssr). Token yang disegarkan ditulis ke
 * request dan ke `response()`; gunakan `copyCookies` saat mengembalikan redirect/rewrite.
 */
export function createSupabaseMiddlewareClient(request: NextRequest) {
  const url = supabaseUrl();
  const key = supabaseAnonKey();
  if (!url || !key) throw new SupabaseNotConfiguredError();
  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll(list) {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
      },
    },
  });
  return { supabase, response: () => response };
}

/** Salin seluruh Set-Cookie dari `from` ke `to` (agar sesi yang disegarkan tidak hilang). */
export function copyCookies(from: NextResponse, to: NextResponse): NextResponse {
  for (const cookie of from.cookies.getAll()) to.cookies.set(cookie);
  return to;
}
