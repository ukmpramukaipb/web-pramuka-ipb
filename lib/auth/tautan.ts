/**
 * Metode masuk pada access token Supabase (klaim `amr`). Sesi dari tautan email bermetode `otp`,
 * `recovery`, `invite`, atau `magiclink`; sesi dari login kata sandi bermetode `password`.
 * Token sudah diverifikasi Supabase sebelum fungsi ini dipanggil; di sini hanya dibaca.
 */
export function metodeMasuk(accessToken: string): string[] {
  const bagian = accessToken.split(".")[1];
  if (!bagian) return [];
  try {
    const klaim = JSON.parse(Buffer.from(bagian, "base64url").toString("utf8")) as { amr?: unknown };
    if (!Array.isArray(klaim.amr)) return [];
    return klaim.amr
      .map((a) => (typeof a === "string" ? a : a && typeof a === "object" && "method" in a ? String((a as { method: unknown }).method) : ""))
      .filter(Boolean);
  } catch {
    return [];
  }
}

/**
 * Halaman /tautan hanya menerima sesi yang lahir dari tautan email. Sesi hasil login kata sandi ditolak:
 * tanpa aturan ini, orang yang menebak sandi langsung ke API Supabase bisa melewati pembatasan login
 * aplikasi dengan menyerahkan token hasil tebakannya ke /tautan.
 */
export function sesiDariTautanEmail(accessToken: string): boolean {
  const metode = metodeMasuk(accessToken);
  return metode.length > 0 && !metode.includes("password");
}
