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

/** Sumber resmi katalog SKU Pandega; ditampilkan di bawah judul SKU. */
export const SUMBER_SKU = "Keputusan Kwarnas Gerakan Pramuka Nomor 198 Tahun 2011, Lampiran IV Golongan Pandega";

/**
 * Butir Syarat Kecakapan Umum (SKU) golongan Pandega, 24 butir sesuai urutan nomor di sumber resmi
 * (`SUMBER_SKU`). Teks butir menjadi kunci progres (`progres_sku_skk.butir`), jadi mengubah teks
 * memutus progres yang sudah tersimpan. Nomor urut ditampilkan UI, tidak ikut disimpan.
 */
export const BUTIR_SKU: readonly string[] = [
  "Menjalankan syarat keagamaan sesuai agama yang dianut",
  "Berani mengajukan saran dan kritik untuk membangun desanya kepada aparat pemerintah setempat",
  "Dapat mengikuti dan/atau memimpin diskusi Racana dan mampu mengambil keputusan",
  "Dapat membantu mengatasi suatu permasalahan atau perselisihan yang terjadi dalam masyarakat dengan bijak",
  "Mengikuti pertemuan di Racana sekurang-kurangnya 3 kali setiap bulan",
  "Setia membayar iuran kepada gugus depan dengan uang yang diperoleh dari usaha sendiri, dan membantu gugus depan mengelola administrasi keuangan",
  "Dapat membuat tulisan dengan Bahasa Indonesia yang baik serta memaparkannya di depan pertemuan",
  "Mampu membuat perencanaan dan melaksanakan kegiatan di tingkat Racana, gugus depan, dan kwartir",
  "Dapat merencanakan dan memimpin kerja bakti sesuai keperluan masyarakat serta menguasai manajemen penanggulangan bencana berbasis masyarakat",
  "Memahami makna dan toleransi upacara adat di masyarakat",
  "Memahami Undang-Undang RI Nomor 12 Tahun 2010 tentang Gerakan Pramuka dan dapat menjelaskan isi AD & ART Gerakan Pramuka",
  "Dapat menjelaskan sejarah kepramukaan Indonesia dan dunia",
  "Dapat menjelaskan penggunaan jam, kompas, tanda jejak, dan tanda-tanda alam serta tata cara pengembaraan kepada regu atau sangga",
  "Dapat menjelaskan peran pemuda dalam mengisi kemerdekaan dalam bentuk tulisan, serta menganalisis dan menulis simbol-simbol nasionalisme Indonesia (NKRI, Lambang Negara, lagu wajib nasional) sesuai UU Nomor 24 Tahun 2009",
  "Mampu menjelaskan fungsi dan peran Indonesia dalam organisasi ASEAN dan PBB dalam bentuk tulisan",
  "Dapat membuat proposal usaha mandiri dengan baik dan melakukan kegiatan wirausaha",
  "Dapat mengembangkan peralatan teknologi tepat guna",
  "Dapat memberikan penjelasan tentang tali-temali dan pioneering kepada Pramuka Penggalang atau Penegak",
  "Mengikuti Kursus Pembina Pramuka Mahir Tingkat Dasar (KMD)",
  "Mampu mengajarkan renang gaya bebas kepada orang lain, menguasai 2 cabang olahraga (salah satunya bela diri), serta dapat menjadi instruktur Senam Pramuka atau Senam Kesegaran Jasmani (SKJ)",
  "Dapat membahas dan menjelaskan tentang kesehatan reproduksi",
  "Dapat menjadi petugas upacara dan instruktur baris-berbaris",
  "Mampu melakukan penyuluhan tentang penyebab dan cara pencegahan penyakit infeksi, degeneratif, dan penyakit akibat perilaku tidak sehat, serta dapat melaksanakan Pertolongan Pertama Gawat Darurat (PPGD)",
  "Melakukan perencanaan dan pengelolaan perkemahan serta pengembaraan selama 3 hari berturut-turut",
];

/**
 * Rincian butir SKU nomor 1 (syarat keagamaan) per agama, dari sumber yang sama. Hanya bacaan:
 * pengesahan tetap satu butir (butir 1), bukan per rincian.
 */
export const RINCIAN_KEAGAMAAN_SKU: readonly { agama: string; butir: readonly string[] }[] = [
  {
    agama: "Islam",
    butir: [
      "Dapat menjelaskan makna Rukun Iman, Rukun Islam, dan Ihsan serta memberikan contohnya",
      "Memahami aturan dan dapat menjamak serta mengqasar salat, dan mampu menjadi imam salat berjamaah",
      "Mampu mengajak teman-teman melaksanakan puasa sunah",
      "Dapat mengurus jenazah",
      "Dapat menjelaskan dan melaksanakan zakat fitrah dan zakat mal, serta menghitung nisab zakat mal",
      "Dapat memahami ayat-ayat Al-Qur'an dan hadis serta menjelaskannya",
      "Dapat membantu calon Siaga atau calon Penggalang memenuhi SKU Siaga Mula atau Penggalang Ramu di bidang pendidikan agama Islam",
    ],
  },
  {
    agama: "Katolik",
    butir: [
      "Dapat menyebut dan menghayati 5 pondasi hidup menggereja: bersekutu, beribadah, mendalami iman, saling melayani, dan bersaksi",
      "Dapat menjelaskan dan mendeskripsikan hierarki Gereja dalam bentuk tulisan",
      "Dapat membantu calon Siaga atau calon Penggalang memenuhi SKU Siaga Mula atau Penggalang Ramu di bidang pendidikan agama Katolik",
    ],
  },
  {
    agama: "Protestan",
    butir: [
      "Dapat menyanyikan minimal 6 lagu gerejawi dan memimpin nyanyian gerejawi",
      "Dapat memimpin doa dalam pertemuan satuannya",
      "Dapat memimpin suatu kelompok dalam mempelajari Alkitab",
      "Dapat membantu calon Siaga atau calon Penggalang memenuhi SKU Siaga Mula atau Penggalang Ramu di bidang pendidikan agama Protestan",
    ],
  },
  {
    agama: "Hindu",
    butir: [
      "Dapat menjelaskan sejarah perkembangan agama Hindu di dunia",
      "Dapat menjelaskan korelasi konsep kepemimpinan Hindu dengan kepemimpinan modern dalam bentuk tulisan",
      "Dapat menjelaskan fungsi Dharma Gita sebagai pemantapan Sradha dan Bhakti umat dalam bentuk tulisan",
      "Berperan aktif dalam pengembangan Dharma Gita di masyarakat",
      "Berperan aktif dalam pengembangan ajaran yoga menuju masyarakat sehat secara fisik maupun mental",
      "Mampu menjelaskan konsep Catur Asrama dalam bentuk tulisan",
      "Aktif di masyarakat dalam pelaksanaan meditasi",
      "Berperan aktif meningkatkan pengetahuan keagamaan Hindu di tingkat Siaga dan Penggalang (konsep Brahmacari)",
    ],
  },
  {
    agama: "Buddha",
    butir: [
      "Menyebutkan bagian-bagian kitab suci Tripitaka, bagian Sutta dan Abhidhamma Pitaka",
      "Dapat menjelaskan pengertian sila dan manfaat melaksanakan sila",
      "Mempraktikkan latihan Atthasila setiap hari Uposatha",
      "Melatih meditasi Vipassana pagi dan sore",
      "Dapat memimpin dan mengorganisasi kebaktian (pagi dan sore) serta perayaan hari-hari besar agama Buddha",
      "Dapat membimbing Pramuka Penggalang membaca atau melafalkan paritta suci sampai mencapai Penggalang Ramu",
    ],
  },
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
