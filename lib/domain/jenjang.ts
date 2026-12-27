/**
 * Aturan masa jenjang keanggotaan (PURE). Req 3.3, 3.4.
 * Tamu Racana > 3 bulan → "Melewati masa Tamu Racana"; Calon Pandega > 2 tahun → "Melewati masa Calon Pandega".
 */
export type JenjangKode = "tamu" | "calon_pandega" | "pandega";
export type LabelMasa = "lewat_tamu" | "lewat_calon";

export const LABEL_JENJANG: Record<JenjangKode, string> = {
  tamu: "Tamu Racana",
  calon_pandega: "Calon Pandega",
  pandega: "Pandega",
};

export const LABEL_MASA: Record<LabelMasa, string> = {
  lewat_tamu: "Melewati masa Tamu Racana",
  lewat_calon: "Melewati masa Calon Pandega",
};

/** Tambah bulan kalender pada tanggal `YYYY-MM-DD`; tanggal dijepit ke akhir bulan (31 Jan + 1 bln = 28/29 Feb). */
export function tambahBulan(tanggal: string, bulan: number): string {
  const [y, m, d] = tanggal.split("-").map(Number) as [number, number, number];
  const target = new Date(Date.UTC(y, m - 1 + bulan, 1));
  const akhir = new Date(Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0)).getUTCDate();
  target.setUTCDate(Math.min(d, akhir));
  return target.toISOString().slice(0, 10);
}

/**
 * Label masa jenjang untuk `hariIni` (`YYYY-MM-DD`). `tanggalPelantikan` = tanggal masuk jenjang saat ini;
 * tanpa tanggal tidak dapat dinilai → null. "Lebih dari" = hariIni setelah tanggal batas.
 */
export function labelMasaJenjang(jenjang: JenjangKode, tanggalPelantikan: string | null, hariIni: string): LabelMasa | null {
  if (!tanggalPelantikan) return null;
  if (jenjang === "tamu" && hariIni > tambahBulan(tanggalPelantikan, 3)) return "lewat_tamu";
  if (jenjang === "calon_pandega" && hariIni > tambahBulan(tanggalPelantikan, 24)) return "lewat_calon";
  return null;
}

/** Kolom tanggal pelantikan untuk jenjang. */
export function kolomPelantikan(jenjang: JenjangKode): "tglPelantikanTamu" | "tglPelantikanCalon" | "tglPelantikanPandega" {
  return jenjang === "tamu" ? "tglPelantikanTamu" : jenjang === "calon_pandega" ? "tglPelantikanCalon" : "tglPelantikanPandega";
}

/** Butir SKU Pandega (katalog bawaan Racana IPB). */
export const BUTIR_SKU: readonly string[] = [
  "Taat menjalankan ibadah sesuai agamanya",
  "Memahami dan mengamalkan Pancasila",
  "Memahami sejarah, Tri Satya, dan Dasa Darma Pramuka",
  "Memimpin upacara pembukaan dan penutupan latihan",
  "Memahami organisasi Gerakan Pramuka dan Racana",
  "Menyusun dan melaksanakan program kerja Racana",
  "Memimpin kegiatan bakti masyarakat",
  "Menguasai teknik pertolongan pertama",
  "Mengelola perkemahan",
  "Menguasai navigasi darat dengan peta dan kompas",
  "Mengikuti pengabdian masyarakat minimal dua kali",
  "Membina golongan di bawahnya sebagai instruktur",
];

/** SKK yang tersedia; satu SKK = satu butir progres. */
export const BUTIR_SKK: readonly string[] = [
  "Pertolongan Pertama",
  "Pengatur Perkemahan",
  "Juru Masak",
  "Juru Peta",
  "Penyelamat di Air",
  "Juru Kamera",
  "Pecinta Alam",
  "Juru Komputer",
];
