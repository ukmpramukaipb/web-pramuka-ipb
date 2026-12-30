/**
 * Logika murni `PenjagaSesi` (components/patterns/PenjagaSesi.tsx): kapan halaman portal mengirim detak aktivitas
 * dan kapan layar harus ditinggalkan karena sesi sudah lewat batas idle (`IDLE_TIMEOUT_MS`, 30 menit).
 *
 * - Interaksi nyata (ketuk, ketik, gulir) dicatat di peramban dan dibagikan antartab lewat localStorage.
 * - Selama halaman terlihat dan ada interaksi sejak detak terakhir, detak dikirim paling sering tiap 4 menit ke
 *   `JALUR_DETAK`. Middleware memeriksa sesi seperti request portal biasa dan hanya memperpanjang sesi yang masih sah.
 * - Bila aktivitas terakhir (tab mana pun) sudah lewat batas, sesi diakhiri dan pengguna diarahkan ke halaman masuk.
 *
 * Modul ini tidak menyentuh DOM agar bisa diuji di Node.
 */
import { IDLE_TIMEOUT_MS, isIdleExpired } from "./session-tokens";

/** Ditangani seluruhnya oleh middleware (POST = detak, DELETE = akhiri sesi perangkat ini). Juga ada di `config.matcher`. */
export const JALUR_DETAK = "/api/sesi/aktif";
/** Header respons 401 dari `JALUR_DETAK`: alasan untuk pemberitahuan di halaman masuk (`sesi-berakhir`, `akun-nonaktif`). */
export const HEADER_ALASAN_SESI = "x-alasan-sesi";
/** Jarak minimum antardetak. Jauh di bawah batas idle sehingga orang yang terus mengetik tidak pernah keluar. */
export const SELANG_DETAK_MS = 4 * 60 * 1000;
/** Pemeriksaan berkala selama halaman terbuka. */
export const SELANG_PERIKSA_MS = 15 * 1000;
/** Tulis aktivitas ke localStorage paling sering sekali per selang ini (event `storage` di tab lain). */
export const SELANG_TULIS_BERSAMA_MS = 10 * 1000;
/** Kunci localStorage berisi waktu aktivitas terakhir (ms) dari tab mana pun. */
export const KUNCI_AKTIVITAS = "pramuka-ipb:aktivitas-terakhir";
/** Batas idle dalam menit untuk teks yang dibaca pengguna. */
export const MENIT_BATAS_IDLE = Math.round(IDLE_TIMEOUT_MS / 60_000);

export interface KeadaanPenjaga {
  sekarang: number;
  /** Aktivitas terakhir yang diketahui: interaksi tab ini, pemuatan halaman, atau aktivitas tab lain. */
  aktivitasTerakhir: number;
  /** Interaksi terakhir di tab ini (termasuk layar yang ditandai tetap aktif, mis. layar QR presensi). */
  interaksiTerakhir: number;
  /** Detak terakhir yang dikirim tab ini (atau saat halaman dimuat, karena request halaman sudah dihitung server). */
  detakTerakhir: number;
  terlihat: boolean;
}

export type Keputusan = "akhiri" | "detak" | "diam";

/** Murni: tinggalkan layar, kirim detak, atau tidak melakukan apa-apa. */
export function putuskanPenjaga(k: KeadaanPenjaga): Keputusan {
  if (isIdleExpired(k.aktivitasTerakhir, k.sekarang)) return "akhiri";
  if (k.terlihat && k.interaksiTerakhir > k.detakTerakhir && k.sekarang - k.detakTerakhir >= SELANG_DETAK_MS) return "detak";
  return "diam";
}

/** Nilai localStorage → ms, atau null bila kosong/rusak. Nilai dari masa depan (jam diubah) diabaikan. */
export function bacaAktivitasBersama(nilai: string | null | undefined, sekarang: number): number | null {
  if (!nilai) return null;
  const ms = Number(nilai);
  if (!Number.isFinite(ms) || ms <= 0 || ms > sekarang + 60_000) return null;
  return ms;
}

/** Alamat halaman masuk setelah sesi diakhiri; `next` hanya jalur di situs ini. */
export function urlMasukSetelahSesi(alasan: string | null, kembaliKe: string): string {
  const q = new URLSearchParams();
  if (kembaliKe.startsWith("/") && !kembaliKe.startsWith("//")) q.set("next", kembaliKe);
  if (alasan) q.set("alasan", alasan);
  const s = q.toString();
  return s ? `/login?${s}` : "/login";
}
