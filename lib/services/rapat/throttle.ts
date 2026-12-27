/**
 * Pembatas percobaan kode presensi yang salah (mitigasi tebak-kode 6 karakter). Memori proses;
 * di lingkungan serverless batasnya per instans, cukup sebagai lapisan tambahan di atas masa
 * berlaku kode 60 detik dan HMAC.
 */
export const MAKS_GAGAL = 8;
export const JENDELA_MS = 60_000;

interface Catatan {
  n: number;
  mulai: number;
}

const globalForThrottle = globalThis as unknown as { __pramukaPresensiGagal?: Map<string, Catatan> };

function peta(): Map<string, Catatan> {
  globalForThrottle.__pramukaPresensiGagal ??= new Map();
  return globalForThrottle.__pramukaPresensiGagal;
}

/** true bila pengguna sudah terlalu sering salah dalam jendela berjalan. */
export function terlaluBanyakGagal(kunci: string, now: number): boolean {
  const c = peta().get(kunci);
  if (!c) return false;
  if (now - c.mulai >= JENDELA_MS) {
    peta().delete(kunci);
    return false;
  }
  return c.n >= MAKS_GAGAL;
}

export function catatGagal(kunci: string, now: number): void {
  const c = peta().get(kunci);
  if (!c || now - c.mulai >= JENDELA_MS) peta().set(kunci, { n: 1, mulai: now });
  else c.n++;
}

export function resetGagal(kunci?: string): void {
  if (kunci) peta().delete(kunci);
  else peta().clear();
}
