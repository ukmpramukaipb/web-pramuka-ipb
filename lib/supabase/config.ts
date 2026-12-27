export class SupabaseNotConfiguredError extends Error {
  constructor(what = "NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY") {
    super(`Supabase belum dikonfigurasi: ${what} kosong. Lihat README.`);
    this.name = "SupabaseNotConfiguredError";
  }
}
