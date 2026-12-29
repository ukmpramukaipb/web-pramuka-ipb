/**
 * CAPTCHA Cloudflare Turnstile pada formulir Masuk dan Lupa kata sandi (murni, dipakai klien dan server).
 *
 * Tokennya diperiksa oleh Supabase Auth, bukan oleh server aplikasi: CAPTCHA diaktifkan di Supabase >
 * Authentication > Attack Protection (penyedia Turnstile + secret key), sehingga tebakan kata sandi langsung ke
 * API Supabase (tanpa lewat situs) juga wajib lolos CAPTCHA. Token hanya berlaku sekali; server tidak boleh
 * memverifikasinya sendiri lebih dulu karena itu akan menghabiskan token sebelum sampai ke Supabase.
 *
 * Widget hanya tampil pada mode Supabase bila `NEXT_PUBLIC_TURNSTILE_SITE_KEY` terisi. Mode demo tanpa CAPTCHA.
 */

/** Nama field formulir yang membawa token Turnstile. */
export const FIELD_CAPTCHA = "captchaToken";

/** Token Turnstile berukuran sekitar 2 KB; batas ini hanya pengaman masukan. */
const PANJANG_MAKS_TOKEN = 4096;

/** Token dari FormData, atau undefined bila kosong. */
export function tokenCaptcha(formData: Pick<FormData, "get">): string | undefined {
  const nilai = formData.get(FIELD_CAPTCHA);
  if (typeof nilai !== "string") return undefined;
  const token = nilai.trim().slice(0, PANJANG_MAKS_TOKEN);
  return token || undefined;
}

/** Galat Supabase karena CAPTCHA tidak ada, kedaluwarsa, atau tidak lolos. */
export function galatCaptcha(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return error.code === "captcha_failed" || /captcha protection/i.test(error.message ?? "");
}

export const PESAN_CAPTCHA =
  "Pemeriksaan keamanan belum selesai atau sudah kedaluwarsa. Tunggu sampai kotak pemeriksaan di atas tombol menampilkan tanda centang, lalu coba lagi.";

/** Site key Turnstile yang diizinkan: diawali `0x4` (kunci produksi) atau `1x`/`2x`/`3x` (kunci uji Cloudflare). */
export function siteKeyTurnstileValid(nilai: string | undefined): nilai is string {
  return Boolean(nilai && /^[0-3]x[A-Za-z0-9_-]{10,64}$/.test(nilai));
}
