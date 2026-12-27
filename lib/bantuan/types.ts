import type { Role } from "@/lib/authz/roles";

/** Kelompok panduan di pusat bantuan, urut sesuai tampilan. */
export const KATEGORI_BANTUAN = [
  "Mulai memakai",
  "Untuk semua anggota",
  "Rapat dan sekretariat",
  "Keuangan",
  "Huminfo dan situs",
  "Admin Sistem",
  "Kalau ada masalah",
] as const;

export type KategoriBantuan = (typeof KATEGORI_BANTUAN)[number];

/**
 * Satu langkah bernomor. Nama tombol atau menu ditulis di antara `**` agar dicetak tebal,
 * mis. "Tekan **Simpan**".
 */
export interface Langkah {
  teks: string;
  /** Penjelasan tambahan yang lebih kecil di bawah langkah. */
  catatan?: string;
}

export interface TanyaJawab {
  tanya: string;
  jawab: string;
}

export interface Panduan {
  /** Bagian alamat `/<portal>/bantuan/<slug>`; huruf kecil dan tanda hubung. */
  slug: string;
  /** Tugas yang ingin diselesaikan pembaca, mis. "Mencatat transaksi dan melampirkan bukti". */
  judul: string;
  /** Satu kalimat: apa hasilnya setelah mengikuti panduan. */
  ringkasan: string;
  kategori: KategoriBantuan;
  /** Peran yang bisa melakukan tugas ini (ditampilkan sebagai "Siapa yang bisa"). */
  peran: readonly Role[];
  /** Halaman tempat memulai; tombol hanya tampil bila pengguna boleh membukanya. */
  mulai?: { label: string; href: string };
  /** Bacaan lanjutan di dalam aplikasi (mis. Panduan Pengelola); tampil hanya bila pengguna boleh membukanya. */
  lanjutan?: { label: string; href: string; keterangan: string };
  langkah: readonly Langkah[];
  tips?: readonly string[];
  tanyaJawab?: readonly TanyaJawab[];
  /** Kata lain yang mungkin diketik di kolom cari. */
  kataKunci?: readonly string[];
  /** Slug panduan lain yang berkaitan. */
  terkait?: readonly string[];
  /**
   * Fitur sedang dibangun agen lain saat panduan ditulis; langkah disusun dari rencana dan wajib
   * dicocokkan dengan aplikasi sebelum diserahkan. Tidak ditampilkan kepada pengguna.
   */
  perluDicek?: boolean;
  /** Hal yang perlu dicocokkan, untuk pemeriksa. */
  catatanPemeriksa?: string;
}
