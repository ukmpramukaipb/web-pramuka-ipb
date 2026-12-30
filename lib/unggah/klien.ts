/**
 * Unggah langsung dari peramban (lihat `lib/unggah/tiket.ts`): minta tiket lewat Server Action, lalu kirim isi
 * berkas mentah dengan `XMLHttpRequest` (agar kemajuan terbaca) ke URL tiket.
 *
 * Format permintaan sama dengan cabang badan mentah `uploadToSignedUrl` di `@supabase/storage-js`:
 * `PUT <SUPABASE_URL>/storage/v1/object/upload/sign/<bucket>/<path>?token=…` dengan header `content-type`,
 * `x-upsert: false`, dan `cache-control: max-age=3600`. URL bertanda tangan sudah memuat izinnya, jadi kunci API
 * tidak ikut dikirim. Content-Type diambil dari tiket (jenis menurut ekstensi) agar sama dengan hasil pemeriksaan
 * magic bytes di server.
 */
import { mintaTiketUnggah } from "@/lib/actions/unggah";
import type { HasilTiketUnggah } from "@/lib/unggah/tiket";
import { pesanTerlaluBesar, type UploadCategory } from "@/lib/validation/upload";

export const PESAN_TERPUTUS = "Unggahan terputus. Periksa koneksi lalu coba lagi.";
export const PESAN_DIBATALKAN = "Unggahan dibatalkan.";

/** Pesan Bahasa Indonesia untuk jawaban gagal dari Supabase Storage atau `/api/unggah/lokal`. */
export function pesanGagalUnggah(kategori: UploadCategory, status: number, teks: string): string {
  let isi: Record<string, unknown> = {};
  try {
    const j: unknown = JSON.parse(teks);
    if (j && typeof j === "object") isi = j as Record<string, unknown>;
  } catch {
    // Bukan JSON: cukup periksa teksnya.
  }
  const kode = String(isi.statusCode ?? "");
  if (status === 413 || kode === "413" || /payload too large|maximum allowed size|entity too large/i.test(teks)) return pesanTerlaluBesar(kategori);
  if (typeof isi.pesan === "string" && isi.pesan) return isi.pesan;
  if (status === 0) return PESAN_TERPUTUS;
  if (status === 401 || status === 403 || kode === "401" || kode === "403" || /jwt|signature|expired|unauthorized/i.test(teks)) {
    return "Izin unggah sudah tidak berlaku. Hapus berkasnya lalu pilih lagi.";
  }
  if (status === 409 || kode === "409" || /duplicate|already exists/i.test(teks)) return "Berkas ini sudah terunggah. Hapus berkasnya lalu pilih lagi bila ingin mengganti.";
  if (status >= 500) return "Penyimpanan berkas sedang bermasalah. Coba lagi beberapa saat lagi.";
  return `Unggahan gagal (kode ${status}). Coba lagi.`;
}

type Tujuan = Extract<HasilTiketUnggah, { ok: true }>["unggah"];

function kirimBerkas(tujuan: Tujuan, file: File, kategori: UploadCategory, onProgress?: (persen: number) => void, signal?: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) {
      reject(new Error(PESAN_DIBATALKAN));
      return;
    }
    const xhr = new XMLHttpRequest();
    xhr.open(tujuan.metode, tujuan.url);
    xhr.setRequestHeader("content-type", tujuan.jenis || file.type || "application/octet-stream");
    xhr.setRequestHeader("x-upsert", "false");
    xhr.setRequestHeader("cache-control", "max-age=3600");
    xhr.upload.onprogress = (e) => {
      // 100% baru setelah server menjawab.
      if (e.lengthComputable && e.total > 0) onProgress?.(Math.min(99, (e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) resolve();
      else reject(new Error(pesanGagalUnggah(kategori, xhr.status, xhr.responseText)));
    };
    xhr.onerror = () => reject(new Error(PESAN_TERPUTUS));
    xhr.ontimeout = () => reject(new Error(PESAN_TERPUTUS));
    xhr.onabort = () => reject(new Error(PESAN_DIBATALKAN));
    signal?.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.send(file);
  });
}

/**
 * Unggah satu berkas langsung ke penyimpanan. Selesai → tiket untuk dikirim bersama formulir (field berkas).
 * Gagal → Error dengan pesan yang bisa ditampilkan apa adanya.
 */
export async function unggahLangsung(kategori: UploadCategory, file: File, onProgress?: (persen: number) => void, opsi: { signal?: AbortSignal } = {}): Promise<string> {
  let hasil: HasilTiketUnggah;
  try {
    hasil = await mintaTiketUnggah({ kategori, nama: file.name, ukuran: file.size });
  } catch {
    throw new Error(PESAN_TERPUTUS);
  }
  if (!hasil.ok) throw new Error(hasil.pesan);
  await kirimBerkas(hasil.unggah, file, kategori, onProgress, opsi.signal);
  onProgress?.(100);
  return hasil.tiket;
}
