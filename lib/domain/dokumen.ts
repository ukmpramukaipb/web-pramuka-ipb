/**
 * Domain Modul_Dokumen (PURE). Jenis dokumen, tingkat akses, dan aturan siapa boleh membaca dokumen
 * pada tingkat tertentu (Req 26.1–26.3). Aturan ini sama dengan kebijakan RLS `dokumen_select`
 * (migrasi 0001), sehingga pencarian di lapisan service tidak pernah lebih longgar dari basis data.
 */
import type { Role } from "@/lib/authz/roles";

export const JENIS_DOKUMEN = ["LPJ_Kegiatan", "LPJ_Delegasi", "Surat_Masuk", "Surat_Keluar", "Surat_Tugas", "Surat_Mandat", "Risalah_Rapat", "Adat_Racana", "Laporan_Akhir_Bidang", "Lainnya"] as const;
export type JenisDokumen = (typeof JENIS_DOKUMEN)[number];

export const LABEL_JENIS_DOKUMEN: Record<JenisDokumen, string> = {
  LPJ_Kegiatan: "LPJ Kegiatan",
  LPJ_Delegasi: "LPJ Delegasi",
  Surat_Masuk: "Surat Masuk",
  Surat_Keluar: "Surat Keluar",
  Surat_Tugas: "Surat Tugas",
  Surat_Mandat: "Surat Mandat",
  Risalah_Rapat: "Risalah Rapat",
  Adat_Racana: "Adat Racana",
  Laporan_Akhir_Bidang: "Laporan Akhir Bidang",
  Lainnya: "Lainnya",
};

export const TINGKAT_AKSES = ["Publik", "Anggota", "Pengurus", "BPH_Pembina"] as const;
export type TingkatAkses = (typeof TINGKAT_AKSES)[number];

/** Label tingkat akses sesuai Req 26.2. */
export const LABEL_TINGKAT_AKSES: Record<TingkatAkses, string> = {
  Publik: "Publik",
  Anggota: "Seluruh Anggota",
  Pengurus: "Pengurus",
  BPH_Pembina: "BPH dan Pembina",
};

/** Peran yang dihitung sebagai pengurus (`is_pengurus()` pada RLS) ditambah Pembina. */
const PERAN_PENGURUS: ReadonlySet<Role> = new Set<Role>(["Ketua_DR", "Pemangku_Adat", "Sekretaris", "Bendahara", "Kepala_Bidang", "Staf_Huminfo", "Admin_Sistem", "Pembina"]);
const PERAN_BPH_PEMBINA: ReadonlySet<Role> = new Set<Role>(["Ketua_DR", "Pemangku_Adat", "Sekretaris", "Bendahara", "Pembina"]);

/** Apakah pemegang `peran` boleh membaca dokumen bertingkat `tingkat`. Tanpa peran sama sekali: hanya Publik. */
export function bolehBacaDokumen(peran: readonly Role[], tingkat: TingkatAkses): boolean {
  switch (tingkat) {
    case "Publik":
      return true;
    case "Anggota":
      return peran.length > 0;
    case "Pengurus":
      return peran.some((r) => PERAN_PENGURUS.has(r));
    case "BPH_Pembina":
      return peran.some((r) => PERAN_BPH_PEMBINA.has(r));
  }
}

/** Tingkat akses yang terlihat bagi pemegang `peran`. */
export function tingkatTerlihat(peran: readonly Role[]): TingkatAkses[] {
  return TINGKAT_AKSES.filter((t) => bolehBacaDokumen(peran, t));
}

/** Pemetaan jenis LPJ untuk Tugas otomatis (Req 26.5); null bila judul bukan Tugas LPJ. */
export function jenisLpjDariJudulTugas(judul: string): "LPJ_Kegiatan" | "LPJ_Delegasi" | null {
  if (/^Unggah LPJ Kegiatan/i.test(judul)) return "LPJ_Kegiatan";
  if (/^Unggah LPJ Delegasi/i.test(judul)) return "LPJ_Delegasi";
  return null;
}

export interface BahanCari {
  judul: string;
  nomorSurat?: string | null;
  keterangan?: string | null;
  jenis: JenisDokumen;
  /** Nama Bidang, Kegiatan, dan Periode dokumen. */
  konteks?: readonly (string | null | undefined)[];
}

/** Normalisasi untuk perbandingan: huruf kecil, spasi tunggal. */
function norm(teks: string): string {
  return teks.toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * Apakah dokumen memuat setiap kata kunci (Req 26.3) pada judul atau metadata-nya: nomor surat,
 * keterangan, jenis, serta nama Bidang/Kegiatan/Periode. Kata kunci kosong cocok dengan semuanya.
 */
export function cocokKataKunci(bahan: BahanCari, kataKunci: string): boolean {
  const kata = norm(kataKunci).split(" ").filter(Boolean);
  if (kata.length === 0) return true;
  const gudang = norm([bahan.judul, bahan.nomorSurat, bahan.keterangan, LABEL_JENIS_DOKUMEN[bahan.jenis], bahan.jenis.replace(/_/g, " "), ...(bahan.konteks ?? [])].filter(Boolean).join(" "));
  return kata.every((k) => gudang.includes(k));
}
