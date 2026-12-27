/**
 * Simpan otomatis tulisan editor di perangkat (localStorage) agar tidak hilang bila sinyal putus, sesi berakhir, atau
 * tab tertutup. Hanya peramban; semua akses dibungkus try/catch (mode privat Safari dapat menolak localStorage).
 */
import type { FotoKonten } from "@/lib/services/konten";
import type { JenisKonten } from "@/lib/validation/desain";

export interface DrafLokal {
  v: 1;
  id: string;
  jenis: JenisKonten;
  judul: string;
  isi: string;
  /** Hanya foto yang sudah selesai diunggah (punya rujukan server). */
  media: FotoKonten[];
  modeTanggal: "sekarang" | "pilih";
  tanggal: string;
  slug: string;
  /** Versi server yang menjadi dasar draf ini ("" untuk konten baru). */
  versi: string;
  /** ms sejak epoch. */
  disimpanPada: number;
}

const AWALAN = "pramuka-ipb:draf-konten:";

/** Kunci per konten; konten baru memakai satu kunci per jenis sehingga draf yang belum disimpan bisa dipulihkan. */
export const kunciDraf = (o: { baru: boolean; id: string; jenis: JenisKonten }) => `${AWALAN}${o.baru ? `baru-${o.jenis}` : o.id}`;

export function bacaDraf(kunci: string): DrafLokal | null {
  try {
    const mentah = window.localStorage.getItem(kunci);
    if (!mentah) return null;
    const d = JSON.parse(mentah) as Partial<DrafLokal>;
    if (d?.v !== 1 || typeof d.id !== "string" || typeof d.judul !== "string" || typeof d.isi !== "string" || !Array.isArray(d.media)) return null;
    return d as DrafLokal;
  } catch {
    return null;
  }
}

/** true bila tersimpan; false bila penyimpanan perangkat penuh atau ditolak. */
export function tulisDraf(kunci: string, d: DrafLokal): boolean {
  try {
    window.localStorage.setItem(kunci, JSON.stringify(d));
    return true;
  } catch {
    return false;
  }
}

export function hapusDraf(kunci: string): void {
  try {
    window.localStorage.removeItem(kunci);
  } catch {
    // abaikan
  }
}
