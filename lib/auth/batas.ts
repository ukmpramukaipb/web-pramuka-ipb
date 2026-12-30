import { createHmac } from "node:crypto";

/**
 * Pembatasan percobaan (Req 1.3 + pengerasan keamanan) — logika murni.
 *
 * Setiap permintaan dicatat LEBIH DULU, baru dihitung (lihat `PenyimpanBatas.catat`), sehingga permintaan
 * serentak tidak bisa menembus batas: permintaan ke-k selalu melihat paling sedikit k-1 catatan lain.
 * Jendela bergeser: diizinkan bila catatan lain dalam `jendelaMs` terakhir kurang dari `maks`.
 * Kunci dihitung untuk SETIAP email yang diketik (terdaftar atau tidak) agar pesan tidak membocorkan
 * apakah sebuah email terdaftar.
 */
export interface AturanBatas {
  readonly maks: number;
  readonly jendelaMs: number;
}

const MENIT = 60_000;

export const ATURAN = {
  /** Tiket unggah berkas langsung ke Storage per akun (`lib/services/unggah.ts`). */
  unggah: { maks: 60, jendelaMs: 60 * MENIT },
  /** Salah kata sandi per akun: 5 kali dalam 15 menit, lalu dikunci sementara. */
  masukAkun: { maks: 5, jendelaMs: 15 * MENIT },
  /** Salah kata sandi per jaringan (IP): longgar karena Wi-Fi kampus dipakai banyak anggota. */
  masukJaringan: { maks: 30, jendelaMs: 15 * MENIT },
  /** Permintaan tautan atur ulang sandi per email. */
  resetEmail: { maks: 3, jendelaMs: 60 * MENIT },
  /** Permintaan tautan atur ulang sandi per jaringan (IP). */
  resetJaringan: { maks: 10, jendelaMs: 60 * MENIT },
} as const satisfies Record<string, AturanBatas>;

export interface HasilBatas {
  diizinkan: boolean;
  /** Sisa jatah SETELAH permintaan ini (0 berarti permintaan ini yang terakhir dalam jendela). */
  sisa: number;
  /** Lama menunggu sampai permintaan berikutnya diizinkan (0 bila diizinkan). */
  tungguMs: number;
}

/**
 * Nilai satu permintaan. `sebelumnya` = waktu (ms) catatan lain untuk kunci yang sama, TIDAK termasuk
 * permintaan ini. Catatan di luar jendela diabaikan.
 */
export function nilaiBatas(sebelumnya: readonly number[], aturan: AturanBatas, nowMs: number): HasilBatas {
  const dalam = sebelumnya.filter((t) => t > nowMs - aturan.jendelaMs).sort((a, b) => b - a);
  if (dalam.length < aturan.maks) return { diizinkan: true, sisa: aturan.maks - dalam.length - 1, tungguMs: 0 };
  // Diizinkan lagi setelah catatan ke-`maks` terbaru keluar dari jendela.
  const bebasPada = dalam[aturan.maks - 1]! + aturan.jendelaMs;
  return { diizinkan: false, sisa: 0, tungguMs: Math.max(1, bebasPada - nowMs) };
}

/** Menit tunggu untuk pesan (dibulatkan ke atas, minimal 1). */
export function menitTunggu(ms: number): number {
  return Math.max(1, Math.ceil(ms / MENIT));
}

/**
 * Kunci penyimpanan: jenis + HMAC nilai (email/IP), agar email dan alamat IP tidak tersimpan mentah.
 */
export function kunciBatas(jenis: string, nilai: string, rahasia: string): string {
  const sidik = createHmac("sha256", rahasia).update(nilai.trim().toLowerCase()).digest("base64url").slice(0, 32);
  return `${jenis}:${sidik}`;
}

/**
 * Alamat IP klien. Di Vercel `x-real-ip` dan `x-forwarded-for` diisi ulang oleh platform (tidak bisa dipalsukan
 * pengirim); di tempat lain nilai ini hanya petunjuk, maka batas per akun tetap menjadi pertahanan utama.
 */
export function alamatKlien(h: Pick<Headers, "get">): string {
  const nyata = h.get("x-real-ip")?.trim();
  const diteruskan = h.get("x-forwarded-for")?.split(",")[0]?.trim();
  return (nyata || diteruskan || "tanpa-ip").slice(0, 64);
}
