/**
 * Pengaturan Situs: teks dan kontak Portal Publik yang diubah pengurus (Admin_Sistem dan tim Huminfo)
 * tanpa developer. Disimpan di `pengaturan_sistem` dengan kunci `situs` (jsonb), satu objek per bagian.
 *
 * Modul murni (tanpa `server-only`): dipakai service, halaman publik, formulir klien, dan pengujian.
 * Teks bawaan = teks yang dulu tertulis di kode, sehingga tampilan tidak berubah sampai ada yang menyimpan.
 */

/** Kunci baris di tabel `pengaturan_sistem`. */
export const KUNCI_SITUS = "situs";

/** Jejak simpan per bagian. `diubahPada` null = bagian masih memakai teks bawaan (contoh). */
export interface Jejak {
  /** ISO 8601. */
  diubahPada: string | null;
  /** Nama pengurus yang terakhir menyimpan. */
  diubahOleh: string | null;
}

export interface SitusIdentitas {
  namaSitus: string;
  tagline: string;
  racanaPutra: string;
  racanaPutri: string;
  gugusdepan: string;
}

export interface SitusBeranda {
  judulHero: string;
  paragrafHero: string;
  tombolAjakan: string;
  judulAjakan: string;
  ajakanDibuka: string;
  ajakanDitutup: string;
  tamuLama: string;
  tamuIsi: string;
  calonLama: string;
  calonIsi: string;
  pandegaLama: string;
  pandegaIsi: string;
}

export interface SitusTentang {
  judul: string;
  ringkasan: string;
  artiPutra: string;
  artiPutri: string;
  keteranganStruktur: string;
}

export interface Tonggak {
  tahun: string;
  judul: string;
  keterangan: string;
}

export interface SitusSejarah {
  pengantar: string;
  tonggak: Tonggak[];
  kisah: string;
}

export interface SitusVisiMisi {
  pengantar: string;
  visi: string;
  misi: string[];
}

export interface UnsurLambang {
  nama: string;
  makna: string;
}

export interface SitusLambang {
  pengantar: string;
  uraianLogo: string;
  unsur: UnsurLambang[];
  uraianAdat: string;
}

export interface SitusKontak {
  alamatJalan: string;
  kota: string;
  provinsi: string;
  /** Sudah dinormalkan ke format internasional tanpa tanda plus, mis. `6281234567890`. Kosong = tidak ada. */
  whatsapp: string;
  telepon: string;
  jamLayanan: string;
  /** Tautan Google Maps (opsional). */
  tautanPeta: string;
  /** Tampilkan peta tersemat di halaman Kontak. */
  tampilkanPeta: boolean;
}

export interface SitusFooter {
  teks: string;
}

export interface SitusSeo {
  deskripsi: string;
}

export interface IsiSitus {
  identitas: SitusIdentitas;
  beranda: SitusBeranda;
  tentang: SitusTentang;
  sejarah: SitusSejarah;
  visiMisi: SitusVisiMisi;
  lambang: SitusLambang;
  kontak: SitusKontak;
  footer: SitusFooter;
  seo: SitusSeo;
}

export type BagianSitus = keyof IsiSitus;

export type PengaturanSitus = { [K in BagianSitus]: IsiSitus[K] & Jejak };

export interface InfoBagian {
  kunci: BagianSitus;
  /** Segmen URL di `/pengurus/situs/<slug>`. */
  slug: string;
  judul: string;
  keterangan: string;
  /** Halaman publik tempat bagian ini terlihat. */
  lihat: string;
  /** Path publik yang disegarkan saat bagian disimpan; `layout` = semua halaman publik. */
  segarkan: readonly string[] | "layout";
}

export const DAFTAR_BAGIAN: readonly InfoBagian[] = [
  {
    kunci: "identitas",
    slug: "identitas",
    judul: "Identitas",
    keterangan: "Nama situs, nama kedua racana, nomor Gugusdepan, dan keterangan singkat di bawah nama.",
    lihat: "/",
    segarkan: "layout",
  },
  {
    kunci: "beranda",
    slug: "beranda",
    judul: "Beranda",
    keterangan: "Judul besar, paragraf pembuka, tombol, ajakan bergabung, dan penjelasan tiga jenjang.",
    lihat: "/",
    segarkan: ["/"],
  },
  {
    kunci: "tentang",
    slug: "tentang",
    judul: "Tentang Kami",
    keterangan: "Ringkasan organisasi, arti nama kedua racana, dan keterangan di halaman Struktur.",
    lihat: "/tentang",
    segarkan: ["/tentang", "/tentang/lambang-adat", "/tentang/struktur"],
  },
  {
    kunci: "sejarah",
    slug: "sejarah",
    judul: "Sejarah",
    keterangan: "Daftar tonggak sejarah (tahun dan peristiwa) serta kisah racana.",
    lihat: "/tentang/sejarah",
    segarkan: ["/tentang/sejarah"],
  },
  {
    kunci: "visiMisi",
    slug: "visi-misi",
    judul: "Visi & Misi",
    keterangan: "Rumusan visi dan butir-butir misi racana.",
    lihat: "/tentang/visi-misi",
    segarkan: ["/tentang/visi-misi"],
  },
  {
    kunci: "lambang",
    slug: "lambang",
    judul: "Makna Lambang",
    keterangan: "Unsur logo beserta maknanya dan uraian lambang menurut Adat.",
    lihat: "/tentang/lambang-adat",
    segarkan: ["/tentang/lambang-adat"],
  },
  {
    kunci: "kontak",
    slug: "kontak",
    judul: "Kontak",
    keterangan: "Alamat sekretariat, WhatsApp, telepon, jam layanan, peta, email, dan media sosial.",
    lihat: "/kontak",
    segarkan: "layout",
  },
  {
    kunci: "footer",
    slug: "kaki-halaman",
    judul: "Kaki halaman",
    keterangan: "Teks singkat di bagian paling bawah setiap halaman publik.",
    lihat: "/#kaki-halaman",
    segarkan: "layout",
  },
  {
    kunci: "seo",
    slug: "pratinjau-tautan",
    judul: "Google & WhatsApp",
    keterangan: "Deskripsi singkat yang muncul di hasil Google dan saat tautan situs dibagikan.",
    lihat: "/",
    segarkan: ["/"],
  },
];

export function infoBagian(kunci: BagianSitus): InfoBagian {
  return DAFTAR_BAGIAN.find((b) => b.kunci === kunci)!;
}

export function bagianDariSlug(slug: string): InfoBagian | undefined {
  return DAFTAR_BAGIAN.find((b) => b.slug === slug);
}

/** Batas panjang isian (karakter). Dipakai skema Zod dan penghitung karakter di formulir. */
export const BATAS = {
  namaSitus: 40,
  tagline: 80,
  racana: 60,
  gugusdepan: 60,
  judulHero: 110,
  paragrafHero: 500,
  tombolAjakan: 32,
  judulAjakan: 70,
  ajakan: 360,
  jenjangLama: 50,
  jenjangIsi: 220,
  judulHalaman: 70,
  pengantar: 300,
  ringkasan: 600,
  arti: 120,
  keteranganStruktur: 300,
  tahun: 20,
  judulTonggak: 100,
  keteranganTonggak: 600,
  kisah: 6000,
  jumlahTonggak: 40,
  visi: 400,
  butirMisi: 300,
  jumlahMisi: 15,
  uraian: 2000,
  namaUnsur: 60,
  maknaUnsur: 400,
  jumlahUnsur: 20,
  alamatJalan: 120,
  kota: 60,
  provinsi: 60,
  telepon: 30,
  jamLayanan: 200,
  tautanPeta: 600,
  footer: 300,
  seo: 300,
  /** Panjang yang masih tampil utuh di Google dan pratinjau WhatsApp. */
  seoSaran: 160,
} as const;

export const IDENTITAS_BAWAAN: SitusIdentitas = {
  namaSitus: "Pramuka IPB",
  tagline: "UKM Pramuka IPB University",
  racanaPutra: "Surya Tirta Kencana",
  racanaPutri: "Inggita Puspa Kirana",
  gugusdepan: "Kabupaten Bogor 30.091–30.092",
};

const JEJAK_KOSONG: Jejak = { diubahPada: null, diubahOleh: null };

/**
 * Teks bawaan seluruh bagian. Teks yang menyebut nama racana atau Gugusdepan mengikuti Identitas,
 * sehingga mengganti Identitas ikut mengganti teks bawaan bagian lain yang belum pernah disimpan.
 */
export function isiBawaan(identitas: SitusIdentitas = IDENTITAS_BAWAAN): IsiSitus {
  const { namaSitus, tagline, racanaPutra, racanaPutri, gugusdepan } = identitas;
  return {
    identitas: { ...identitas },
    beranda: {
      judulHero: "Mahasiswa IPB belajar mandiri dan kreatif lewat kepanduan",
      paragrafHero: `${namaSitus} menaungi dua racana: ${racanaPutra} untuk putra dan ${racanaPutri} untuk putri. Anggota dibina dari Tamu Racana hingga Pandega, dengan arah menjadi pusat pembinaan Pramuka pertanian.`,
      tombolAjakan: "Daftar Tamu Racana",
      judulAjakan: "Mulai dari Tamu Racana",
      ajakanDibuka:
        "Pendaftaran sedang dibuka untuk mahasiswa IPB University. Isi formulir, sekretariat akan menghubungi Anda untuk jadwal pelantikan Tamu Racana.",
      ajakanDitutup:
        "Pendaftaran sedang ditutup. Kabar gelombang berikutnya kami umumkan di media sosial, dan sekretariat siap menjawab pertanyaan Anda.",
      tamuLama: "Paling lama 3 bulan",
      tamuIsi: "Masa perkenalan di racana sebelum dilantik menjadi Calon Pandega.",
      calonLama: "6 bulan sampai 2 tahun",
      calonIsi: "Masa pembinaan lanjutan sebelum menuntaskan SKU Pandega.",
      pandegaLama: "Setelah SKU Pandega",
      pandegaIsi: "Jenjang yang dicapai setelah menuntaskan SKU Pandega.",
    },
    tentang: {
      judul: "Satu UKM, dua racana",
      ringkasan: `${namaSitus} adalah unit kegiatan mahasiswa IPB University yang berkegiatan di Gugusdepan Kabupaten Bogor. Anggotanya berhimpun dalam dua racana menurut jenis kelamin.`,
      artiPutra: "Matahari, air, dan emas.",
      artiPutri: "Akhlak, bunga, dan bulan.",
      keteranganStruktur: "Dewan Kehormatan Pandega diketuai Pemangku Adat. Reka Kerja dibentuk per kegiatan dan tidak ditampilkan di sini.",
    },
    sejarah: {
      pengantar: "Tonggak di bawah diambil dari Adat Racana 2025/2026, aturan resmi organisasi.",
      tonggak: [
        {
          tahun: "1998",
          judul: "Lambang racana disahkan",
          keterangan: "Lambang racana disahkan dalam Musyawarah Racana Istimewa. Bentuknya segi tujuh, mewakili tujuh fakultas IPB pada tahun itu.",
        },
        { tahun: "2019", judul: "Filosofi lambang disahkan", keterangan: "Filosofi lambang racana disahkan dalam Musyawarah Racana Istimewa." },
        {
          tahun: "2025/2026",
          judul: "Adat Racana 2025/2026 berlaku",
          keterangan: "Adat Racana 2025/2026 menjadi aturan resmi organisasi. Racana diarahkan menjadi Pusat Pembinaan Pramuka Pertanian.",
        },
      ],
      kisah: "",
    },
    visiMisi: {
      pengantar: "Arah racana sebagaimana tertuang dalam Adat Racana 2025/2026.",
      visi: "Wadah pengembangan diri yang mandiri dan kreatif melalui kepanduan, untuk berkarya di bidang pertanian dalam arti luas.",
      misi: [
        "Membina anggota secara berjenjang dari Tamu Racana, Calon Pandega, sampai Pandega.",
        "Menyelenggarakan kegiatan kepanduan yang melatih kemandirian dan kreativitas mahasiswa.",
        "Mengarahkan racana menjadi Pusat Pembinaan Pramuka Pertanian.",
        "Mengelola administrasi dan keuangan racana secara rapi, terbuka, dan sistematis.",
      ],
    },
    lambang: {
      pengantar: "Logo yang kami pakai sehari-hari, lambang racana dalam Adat, dan arti nama kedua racana.",
      uraianLogo: "Logo ini dipakai di situs, media sosial, dan materi publikasi. Warna situs diambil langsung darinya.",
      unsur: [
        { nama: "Roda gigi emas", makna: "Bingkai luar logo, berupa roda gigi bergigi persegi berwarna emas." },
        { nama: "Lingkaran magenta", makna: "Bidang utama di dalam roda gigi. Warnanya menjadi warna utama situs ini." },
        { nama: "Dua tunas kelapa", makna: "Dua tunas kuning terang yang saling berhadapan di tengah lingkaran." },
        { nama: "Bintang", makna: "Bintang kecil kuning di atas kedua tunas." },
      ],
      uraianAdat:
        "Adat Racana 2025/2026 menetapkan lambang berbentuk segi tujuh, mewakili tujuh fakultas IPB pada 1998. Bingkainya merah-putih: nama racana tertulis di bagian merah dan “Institut Pertanian Bogor” di bagian putih. Lambang disahkan pada Musyawarah Racana Istimewa 1998, dan filosofinya pada Musyawarah Racana Istimewa 2019.",
    },
    kontak: {
      alamatJalan: "Jalan Pinus No. 8, Dramaga",
      kota: "Bogor",
      provinsi: "Jawa Barat",
      whatsapp: "",
      telepon: "",
      jamLayanan: "",
      tautanPeta: "",
      tampilkanPeta: false,
    },
    footer: {
      teks: `Racana ${racanaPutra} (putra) dan ${racanaPutri} (putri), Gugusdepan ${gugusdepan}.`,
    },
    seo: {
      deskripsi: `${tagline} dengan Racana ${racanaPutra} (putra) dan ${racanaPutri} (putri). Kenali kegiatan, jenjang keanggotaan, dan cara bergabung sebagai Tamu Racana.`,
    },
  };
}

/* ---------------- Penggabungan simpanan dengan bawaan ---------------- */

type Mentah = Record<string, unknown>;

const isObjek = (v: unknown): v is Mentah => typeof v === "object" && v !== null && !Array.isArray(v);
const teksAtau = (v: unknown, d: string) => (typeof v === "string" ? v : d);
const teksAtauNull = (v: unknown) => (typeof v === "string" && v !== "" ? v : null);

/** Ambil field datar (teks/boolean) dari simpanan bila tipenya cocok dengan bawaan. */
function gabungDatar<T extends object>(bawaan: T, simpanan: Mentah): T {
  const out = { ...bawaan } as Record<string, unknown>;
  for (const [k, d] of Object.entries(bawaan)) {
    const v = simpanan[k];
    if (typeof d === "string" && typeof v === "string") out[k] = v;
    else if (typeof d === "boolean" && typeof v === "boolean") out[k] = v;
  }
  return out as T;
}

function daftarTonggak(v: unknown): Tonggak[] | null {
  if (!Array.isArray(v)) return null;
  return v.filter(isObjek).map((t) => ({ tahun: teksAtau(t.tahun, ""), judul: teksAtau(t.judul, ""), keterangan: teksAtau(t.keterangan, "") }));
}

function daftarUnsur(v: unknown): UnsurLambang[] | null {
  if (!Array.isArray(v)) return null;
  return v.filter(isObjek).map((u) => ({ nama: teksAtau(u.nama, ""), makna: teksAtau(u.makna, "") }));
}

function daftarTeks(v: unknown): string[] | null {
  if (!Array.isArray(v)) return null;
  return v.filter((x): x is string => typeof x === "string");
}

/**
 * Gabungkan nilai jsonb `situs` (boleh kosong, rusak, atau dari versi lama) dengan teks bawaan.
 * Bagian yang belum pernah disimpan memakai bawaan dan `diubahPada: null`.
 */
export function gabungSitus(mentah: unknown): PengaturanSitus {
  const akar = isObjek(mentah) ? mentah : {};
  const bagian = (k: BagianSitus): Mentah | null => (isObjek(akar[k]) ? (akar[k] as Mentah) : null);
  const jejak = (s: Mentah | null): Jejak => (s ? { diubahPada: teksAtauNull(s.diubahPada), diubahOleh: teksAtauNull(s.diubahOleh) } : { ...JEJAK_KOSONG });

  const sId = bagian("identitas");
  const identitas = sId ? gabungDatar(IDENTITAS_BAWAAN, sId) : { ...IDENTITAS_BAWAAN };
  const b = isiBawaan(identitas);

  const sSejarah = bagian("sejarah");
  const sVisi = bagian("visiMisi");
  const sLambang = bagian("lambang");
  const datar = <K extends "beranda" | "tentang" | "kontak" | "footer" | "seo">(k: K) => {
    const s = bagian(k);
    return { ...(s ? gabungDatar(b[k], s) : b[k]), ...jejak(s) } as IsiSitus[K] & Jejak;
  };

  return {
    identitas: { ...identitas, ...jejak(sId) },
    beranda: datar("beranda"),
    tentang: datar("tentang"),
    sejarah: {
      ...(sSejarah ? gabungDatar({ pengantar: b.sejarah.pengantar, kisah: b.sejarah.kisah }, sSejarah) : { pengantar: b.sejarah.pengantar, kisah: b.sejarah.kisah }),
      tonggak: (sSejarah && daftarTonggak(sSejarah.tonggak)) ?? b.sejarah.tonggak,
      ...jejak(sSejarah),
    },
    visiMisi: {
      ...(sVisi ? gabungDatar({ pengantar: b.visiMisi.pengantar, visi: b.visiMisi.visi }, sVisi) : { pengantar: b.visiMisi.pengantar, visi: b.visiMisi.visi }),
      misi: (sVisi && daftarTeks(sVisi.misi)) ?? b.visiMisi.misi,
      ...jejak(sVisi),
    },
    lambang: {
      ...(sLambang
        ? gabungDatar({ pengantar: b.lambang.pengantar, uraianLogo: b.lambang.uraianLogo, uraianAdat: b.lambang.uraianAdat }, sLambang)
        : { pengantar: b.lambang.pengantar, uraianLogo: b.lambang.uraianLogo, uraianAdat: b.lambang.uraianAdat }),
      unsur: (sLambang && daftarUnsur(sLambang.unsur)) ?? b.lambang.unsur,
      ...jejak(sLambang),
    },
    kontak: datar("kontak"),
    footer: datar("footer"),
    seo: datar("seo"),
  };
}

/** Bagian masih memakai teks bawaan (belum pernah disimpan pengurus). */
export function masihBawaan(j: Jejak): boolean {
  return j.diubahPada === null;
}
