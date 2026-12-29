/**
 * Aturan percobaan ulang outbox (PURE). Req 25.4: gagal kirim → coba ulang maksimal 3 kali dengan
 * jeda bertambah; setelah percobaan ulang ketiga gagal → status `gagal` (kegagalan akhir dicatat).
 * Kegagalan permanen (mis. email belum diatur) langsung berstatus `gagal` tanpa percobaan ulang.
 */
import type { OutboxRecord, PenyediaEmail } from "./types";

export const MAKS_PERCOBAAN_ULANG = 3;

/** Jeda sebelum percobaan ulang ke-n (1-based): 1 → 1 menit, 2 → 5 menit, 3 → 15 menit. */
export const JEDA_RETRY_MS = [60_000, 5 * 60_000, 15 * 60_000] as const;

/**
 * Teks galat outbox untuk email yang tidak dikirim karena layanan email belum diatur
 * (`BREVO_API_KEY` dan `RESEND_API_KEY` kosong). Dipakai juga untuk mengenali entri ini di halaman Status Sistem.
 */
export const PESAN_EMAIL_BELUM_DIATUR = "Tidak dikirim: email belum diatur";

export function jedaRetry(percobaanUlangKe: number): number {
  const idx = Math.min(Math.max(percobaanUlangKe, 1), JEDA_RETRY_MS.length) - 1;
  return JEDA_RETRY_MS[idx]!;
}

/**
 * Hasil satu percobaan kirim. `permanen` = mencoba ulang tidak akan berhasil sampai konfigurasi
 * atau data diperbaiki (mis. kunci API kosong, alamat penerima ditolak), sehingga entri langsung
 * ditandai gagal. Bila berhasil, `penyedia` menyebut layanan yang mengirim; `galatUtama` terisi
 * bila layanan utama (Brevo) gagal dan email dikirim lewat cadangan (Resend).
 */
export type HasilKirim = { ok: true; penyedia?: PenyediaEmail; galatUtama?: string } | { ok: false; error: string; permanen?: boolean };

/** true bila galat outbox berarti "tidak dikirim karena email belum diatur", bukan kegagalan kirim. */
export function emailBelumDiatur(errorTerakhir: string | null | undefined): boolean {
  return Boolean(errorTerakhir?.startsWith(PESAN_EMAIL_BELUM_DIATUR));
}

/** Keadaan outbox setelah satu percobaan kirim. */
export function langkahOutbox(
  entry: Pick<OutboxRecord, "retryCount" | "status" | "nextAttempt" | "errorTerakhir">,
  hasil: HasilKirim,
  now: Date,
): Pick<OutboxRecord, "retryCount" | "status" | "nextAttempt" | "errorTerakhir"> & { gagalAkhir: boolean } {
  if (hasil.ok) return { ...entry, status: "terkirim", errorTerakhir: null, gagalAkhir: false };
  if (hasil.permanen || entry.retryCount >= MAKS_PERCOBAAN_ULANG) {
    return { ...entry, status: "gagal", errorTerakhir: hasil.error, gagalAkhir: true };
  }
  const retryCount = entry.retryCount + 1;
  return { retryCount, status: "menunggu", nextAttempt: new Date(now.getTime() + jedaRetry(retryCount)), errorTerakhir: hasil.error, gagalAkhir: false };
}
