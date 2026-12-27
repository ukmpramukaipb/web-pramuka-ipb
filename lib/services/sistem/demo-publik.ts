/**
 * Deteksi "situs demonstrasi publik" (PURE, hanya membaca `process.env`; aman untuk robots, sitemap,
 * metadata, dan Client Component lewat props).
 *
 * true bila aplikasi berjalan pada mode demo DAN sengaja dibuka sebagai build produksi
 * (`ALLOW_DEMO_MODE=true`, mis. https://pramuka-ipb.vercel.app) atau dijalankan produksi. Mode
 * sungguhan (Supabase) tidak pernah terpengaruh.
 */
import { authMode } from "@/lib/env";

export function modeDemoPublik(): boolean {
  if (authMode() !== "demo") return false;
  return process.env.NODE_ENV === "production" || process.env.ALLOW_DEMO_MODE === "true";
}

/** Teks spanduk situs demonstrasi (sama di halaman publik dan halaman masuk). */
export const TEKS_SPANDUK_DEMO = "Situs demonstrasi — data tidak disimpan. Jangan isi data pribadi asli.";
