/**
 * Penentuan mode autentikasi dari variabel lingkungan.
 *
 * - `supabase`     : NEXT_PUBLIC_SUPABASE_URL + NEXT_PUBLIC_SUPABASE_ANON_KEY terisi.
 * - `demo`         : Supabase belum dikonfigurasi DAN (bukan produksi ATAU ALLOW_DEMO_MODE=true).
 *                    Login memakai akun demo bawaan dengan cookie bertanda tangan.
 * - `unconfigured` : produksi tanpa Supabase dan tanpa izin demo → login ditolak (aman bawaan).
 *
 * Modul ini murni membaca `process.env`; aman dipakai di middleware, server, dan build.
 */
import { siteKeyTurnstileValid } from "@/lib/auth/captcha";
export type AuthMode = "supabase" | "demo" | "unconfigured";

export function supabaseUrl(): string | undefined {
  return process.env.NEXT_PUBLIC_SUPABASE_URL || undefined;
}

export function supabaseAnonKey(): string | undefined {
  return process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || undefined;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(supabaseUrl() && supabaseAnonKey());
}

export function authMode(): AuthMode {
  if (isSupabaseConfigured()) return "supabase";
  if (process.env.NODE_ENV !== "production" || process.env.ALLOW_DEMO_MODE === "true") return "demo";
  return "unconfigured";
}

/** Rahasia khusus mode demo. Tidak pernah dipakai saat Supabase aktif. */
const DEMO_ONLY_SECRET = "mode-demo-racana-ipb-bukan-untuk-produksi-0123456789";

/**
 * Rahasia HMAC untuk cookie aktivitas (batas idle 30 menit) dan cookie sesi demo.
 * Wajib `AUTH_SECRET` (≥32 karakter) pada mode Supabase; mode demo memakai rahasia bawaan.
 */
export function authSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (secret && secret.length >= 32) return secret;
  if (authMode() === "demo") return DEMO_ONLY_SECRET;
  throw new Error("AUTH_SECRET (min. 32 karakter) wajib diatur saat Supabase aktif.");
}

const DEMO_ONLY_PRESENSI_SECRET = "presensi-demo-racana-ipb-bukan-untuk-produksi-9876543210";

/**
 * Rahasia HMAC Kode_Presensi. Wajib `PRESENSI_HMAC_SECRET` (≥16 karakter) di luar mode demo;
 * mode demo memakai rahasia bawaan agar presensi dapat dicoba tanpa konfigurasi.
 */
export function presensiSecret(): string {
  const secret = process.env.PRESENSI_HMAC_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (authMode() === "demo") return DEMO_ONLY_PRESENSI_SECRET;
  throw new Error("PRESENSI_HMAC_SECRET (min. 16 karakter) wajib diatur.");
}

/** Origin aplikasi untuk tautan email (reset sandi). */
export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}

/**
 * Site key Cloudflare Turnstile (`NEXT_PUBLIC_TURNSTILE_SITE_KEY`) untuk CAPTCHA formulir Masuk dan Lupa sandi.
 * Hanya pada mode Supabase; kosong atau tidak valid = tanpa CAPTCHA. Lihat lib/auth/captcha.ts.
 */
export function turnstileSiteKey(): string | undefined {
  if (authMode() !== "supabase") return undefined;
  const nilai = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY?.trim();
  return siteKeyTurnstileValid(nilai) ? nilai : undefined;
}
