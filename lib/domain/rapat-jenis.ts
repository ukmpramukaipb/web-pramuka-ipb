/** Jenis rapat, label, dan aturan kuorum (PURE, ringan: aman diimpor Client Component). Req 5.2, 8.2. */
export const JENIS_RAPAT = [
  "Musyawarah_Racana",
  "Musyawarah_Racana_Istimewa",
  "Rapat_Kerja",
  "Rapat_BPH",
  "Rapat_Pimpinan",
  "Rapat_Bidang",
  "Rapat_Koordinasi",
  "Rapat_Adat",
  "Rapat_Reka_Kerja",
  "Rapat_Evaluasi_Reka_Kerja",
  "Latihan",
] as const;
export type JenisRapat = (typeof JENIS_RAPAT)[number];

export const LABEL_JENIS_RAPAT: Record<JenisRapat, string> = {
  Musyawarah_Racana: "Musyawarah Racana",
  Musyawarah_Racana_Istimewa: "Musyawarah Racana Istimewa",
  Rapat_Kerja: "Rapat Kerja",
  Rapat_BPH: "Rapat BPH",
  Rapat_Pimpinan: "Rapat Pimpinan",
  Rapat_Bidang: "Rapat Bidang",
  Rapat_Koordinasi: "Rapat Koordinasi",
  Rapat_Adat: "Rapat Adat",
  Rapat_Reka_Kerja: "Rapat Reka Kerja",
  Rapat_Evaluasi_Reka_Kerja: "Rapat Evaluasi Reka Kerja",
  Latihan: "Latihan",
};

/** Jenis rapat yang mensyaratkan Kuorum (Req 8.2). */
const JENIS_KUORUM: ReadonlySet<JenisRapat> = new Set(["Musyawarah_Racana", "Musyawarah_Racana_Istimewa", "Rapat_Kerja", "Rapat_BPH", "Rapat_Pimpinan"]);

export function mensyaratkanKuorum(jenis: JenisRapat): boolean {
  return JENIS_KUORUM.has(jenis);
}

/** Jenis yang wajib berbidang (Peserta_Wajib = anggota Bidang tersebut). */
export function butuhBidang(jenis: JenisRapat): boolean {
  return jenis === "Rapat_Bidang";
}

/** Penjelasan singkat siapa Peserta_Wajib per jenis (ditampilkan di formulir; Req 5.2). */
export const KETERANGAN_PESERTA: Record<JenisRapat, string> = {
  Musyawarah_Racana: "Seluruh Anggota aktif.",
  Musyawarah_Racana_Istimewa: "Seluruh Anggota aktif.",
  Rapat_Kerja: "Seluruh Anggota aktif.",
  Rapat_BPH: "Anggota Badan Pengurus Harian (BPH).",
  Rapat_Pimpinan: "Anggota BPH dan seluruh Kepala Bidang.",
  Rapat_Bidang: "Anggota bidang yang dipilih.",
  Rapat_Koordinasi: "Anggota BPH dan seluruh Kepala Bidang.",
  Rapat_Adat: "Anggota BPH (termasuk Pemangku Adat).",
  Rapat_Reka_Kerja: "Anggota bidang yang dipilih; bila bidang kosong, seluruh Anggota aktif.",
  Rapat_Evaluasi_Reka_Kerja: "Anggota bidang yang dipilih; bila bidang kosong, seluruh Anggota aktif.",
  Latihan: "Seluruh Anggota aktif.",
};

