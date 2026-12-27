import type { KategoriBantuan } from "./types";

/** Ringkasan ringan untuk daftar dan pencarian di peramban (tanpa isi langkah). */
export interface RingkasPanduan {
  slug: string;
  judul: string;
  ringkasan: string;
  kategori: KategoriBantuan;
  siapa: string;
  jumlahLangkah: number;
  untukAnda: boolean;
  /** Seluruh teks panduan dalam huruf kecil, untuk dicocokkan dengan kueri. */
  cari: string;
}

/** Cocokkan kueri: setiap kata harus muncul di teks panduan. */
export function cocokKueri(teks: string, kueri: string): boolean {
  const kata = kueri.toLowerCase().trim().split(/\s+/).filter(Boolean);
  return kata.every((k) => teks.includes(k));
}
