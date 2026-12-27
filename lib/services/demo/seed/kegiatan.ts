/**
 * Data demo Program Kerja, Kegiatan, Reka Kerja, laporan perkembangan, dan Delegasi_Racana.
 * Tanggal dihitung relatif terhadap saat server dimulai agar kegiatan "Berlangsung" selalu tampak terkini.
 * Kegiatan `DEMO_KEGIATAN_ID` dipimpin akun demo Ketua_Reka_Kerja (lihat `lib/auth/demo-users.ts`).
 */
import { DEMO_KEGIATAN_ID, DEMO_USERS } from "@/lib/auth/demo-users";
import { tanggalWIB } from "@/lib/domain/kegiatan";
import type { DelegasiRecord, KegiatanRecord, LaporanRecord, ProgramKerjaRecord, RekaAnggotaRecord, RekaKerjaRecord } from "@/lib/services/kegiatan/types";
import { defineDemoCollection, demoId } from "../store";
import { demoAnggota } from "./anggota";
import { DEMO_BIDANG } from "./organisasi";

export interface DemoKegiatan {
  program: ProgramKerjaRecord[];
  kegiatan: KegiatanRecord[];
  reka: RekaKerjaRecord[];
  rekaAnggota: RekaAnggotaRecord[];
  laporan: LaporanRecord[];
  delegasi: DelegasiRecord[];
  /** Salinan kegiatan dan delegasi saat seed (seed Tugas turunan memakainya agar tidak terpengaruh perubahan runtime). */
  awal: { kegiatan: KegiatanRecord[]; delegasi: DelegasiRecord[] };
}

const HARI = 86_400_000;
const userId = (awal: string) => DEMO_USERS.find((u) => u.email.startsWith(awal))!.id;

export const DEMO_PROGRAM_ID = {
  baktiDesa: demoId(0x500, 1),
  pelatihanDasar: demoId(0x500, 2),
  kampanye: demoId(0x500, 3),
  sekretariat: demoId(0x500, 4),
  musyawarah: demoId(0x500, 5),
  dies: demoId(0x500, 6),
} as const;

export const DEMO_KEGIATAN = {
  baktiDesa: DEMO_KEGIATAN_ID,
  pelatihanDasar: demoId(0x501, 2),
  latihanGabungan: demoId(0x501, 3),
  dies: demoId(0x501, 4),
  pendakian: demoId(0x501, 5),
  kemah: demoId(0x501, 6),
} as const;

export const demoKegiatan = defineDemoCollection<DemoKegiatan>("kegiatan", () => {
  const now = new Date();
  const tgl = (offsetHari: number) => tanggalWIB(new Date(now.getTime() + offsetHari * HARI));
  const { anggota } = demoAnggota();
  const A = (nama: string) => anggota.find((a) => a.nama === nama)!.id;
  const reka = userId("reka@");

  const program: ProgramKerjaRecord[] = [
    {
      id: DEMO_PROGRAM_ID.baktiDesa,
      bidangId: DEMO_BIDANG.ppm,
      nama: "Bakti Desa Cibanteng",
      tujuan: "Membantu warga Desa Cibanteng menata taman baca dan sanitasi sekolah dasar.",
      sasaran: "120 warga dan 2 sekolah dasar binaan",
      perkiraanWaktu: "Triwulan IV",
      perkiraanAnggaran: 6_500_000,
      disahkan: true,
      tanggalSah: tgl(-75),
      createdAt: new Date(now.getTime() - 90 * HARI),
    },
    {
      id: DEMO_PROGRAM_ID.pelatihanDasar,
      bidangId: DEMO_BIDANG.diklat,
      nama: "Pelatihan Dasar Calon Pandega",
      tujuan: "Membekali Tamu Racana dengan keterampilan kepramukaan dasar sebelum pelantikan.",
      sasaran: "28 Tamu Racana angkatan 2026",
      perkiraanWaktu: "Triwulan III",
      perkiraanAnggaran: 4_200_000,
      disahkan: true,
      tanggalSah: tgl(-100),
      createdAt: new Date(now.getTime() - 120 * HARI),
    },
    {
      id: DEMO_PROGRAM_ID.kampanye,
      bidangId: DEMO_BIDANG.huminfo,
      nama: "Kampanye Media Sosial Hari Pramuka",
      tujuan: "Meningkatkan jangkauan konten Pramuka IPB dan menarik calon Tamu Racana.",
      sasaran: "Pengikut Instagram naik 20%",
      perkiraanWaktu: "Agustus",
      perkiraanAnggaran: 1_800_000,
      disahkan: false,
      tanggalSah: null,
      createdAt: new Date(now.getTime() - 20 * HARI),
    },
    {
      id: DEMO_PROGRAM_ID.sekretariat,
      bidangId: DEMO_BIDANG.rumah_tangga,
      nama: "Penataan Sekretariat dan Inventaris",
      tujuan: "Menertibkan inventaris dan ruang sekretariat agar nyaman dipakai latihan.",
      sasaran: "Seluruh peralatan terdata dan berlabel",
      perkiraanWaktu: "Semester genap",
      perkiraanAnggaran: 2_300_000,
      disahkan: false,
      tanggalSah: null,
      createdAt: new Date(now.getTime() - 12 * HARI),
    },
    {
      id: DEMO_PROGRAM_ID.musyawarah,
      bidangId: DEMO_BIDANG.bph,
      nama: "Musyawarah Racana Akhir Periode",
      tujuan: "Mempertanggungjawabkan kinerja Dewan Racana dan memilih pengurus periode berikutnya.",
      sasaran: "Seluruh Anggota aktif hadir",
      perkiraanWaktu: "Desember",
      perkiraanAnggaran: 3_000_000,
      disahkan: true,
      tanggalSah: tgl(-70),
      createdAt: new Date(now.getTime() - 95 * HARI),
    },
    {
      id: DEMO_PROGRAM_ID.dies,
      bidangId: DEMO_BIDANG.bph,
      nama: "Dies Natalis Racana",
      tujuan: "Merayakan hari jadi racana dan mempererat hubungan dengan alumni.",
      sasaran: "Anggota aktif dan alumni",
      perkiraanWaktu: "September",
      perkiraanAnggaran: 5_000_000,
      disahkan: true,
      tanggalSah: tgl(-180),
      createdAt: new Date(now.getTime() - 200 * HARI),
    },
  ];

  const kegiatan: KegiatanRecord[] = [
    { id: DEMO_KEGIATAN.baktiDesa, programKerjaId: DEMO_PROGRAM_ID.baktiDesa, bidangId: DEMO_BIDANG.ppm, nama: "Bakti Desa Cibanteng", mulai: tgl(-3), selesai: tgl(2), lokasi: "Desa Cibanteng, Kecamatan Ciampea, Bogor", ketuaRekaId: reka, status: "Berlangsung", createdAt: new Date(now.getTime() - 40 * HARI) },
    { id: DEMO_KEGIATAN.pelatihanDasar, programKerjaId: DEMO_PROGRAM_ID.pelatihanDasar, bidangId: DEMO_BIDANG.diklat, nama: "Pelatihan Dasar Calon Pandega", mulai: tgl(-12), selesai: tgl(-9), lokasi: "Bumi Perkemahan Cibubur, Jakarta Timur", ketuaRekaId: A("Putri Ayuningtyas"), status: "Selesai", createdAt: new Date(now.getTime() - 60 * HARI) },
    { id: DEMO_KEGIATAN.latihanGabungan, programKerjaId: null, bidangId: DEMO_BIDANG.diklat, nama: "Latihan Gabungan Racana se-Bogor", mulai: tgl(30), selesai: tgl(31), lokasi: "Lapangan Rektorat IPB", ketuaRekaId: A("Yoga Pratama Putra"), status: "Direncanakan", createdAt: new Date(now.getTime() - 5 * HARI) },
    { id: DEMO_KEGIATAN.dies, programKerjaId: DEMO_PROGRAM_ID.dies, bidangId: DEMO_BIDANG.bph, nama: "Dies Natalis Racana: Upacara dan Api Unggun", mulai: tgl(-62), selesai: tgl(-61), lokasi: "Lapangan Rektorat IPB", ketuaRekaId: A("Andika Saputra"), status: "Selesai", createdAt: new Date(now.getTime() - 110 * HARI) },
    { id: DEMO_KEGIATAN.pendakian, programKerjaId: null, bidangId: DEMO_BIDANG.diklat, nama: "Pendakian Gunung Salak", mulai: tgl(-25), selesai: tgl(-23), lokasi: "Gunung Salak via Cidahu", ketuaRekaId: A("Rizky Firmansyah"), status: "Dibatalkan", createdAt: new Date(now.getTime() - 50 * HARI) },
    { id: DEMO_KEGIATAN.kemah, programKerjaId: null, bidangId: DEMO_BIDANG.ppm, nama: "Kemah Bakti Konservasi Cibodas", mulai: tgl(14), selesai: tgl(16), lokasi: "Taman Nasional Gunung Gede Pangrango", ketuaRekaId: A("Dewi Kartika Sari"), status: "Persiapan", createdAt: new Date(now.getTime() - 14 * HARI) },
  ];

  const susunan: Record<string, { nama: string; anggota: [string, string | null][] }> = {
    [DEMO_KEGIATAN.baktiDesa]: {
      nama: "Reka Kerja Bakti Desa Cibanteng",
      anggota: [["Dimas Arya Wicaksana", "Ketua"], ["Andika Saputra", "Sie Acara"], ["Dewi Kartika Sari", "Sie Humas"], ["Bayu Anggara", "Sie Logistik"], ["Anisa Fitriani", "Sie Dokumentasi"], ["Nurul Hidayah", "Sie Konsumsi"]],
    },
    [DEMO_KEGIATAN.pelatihanDasar]: {
      nama: "Reka Kerja Pelatihan Dasar",
      anggota: [["Putri Ayuningtyas", "Ketua"], ["Arif Hidayatullah", "Sie Materi"], ["Galih Ramadhan", "Sie Perlengkapan"], ["Citra Anindya", "Sie Dokumentasi"], ["Bima Satria", "Sie Dokumentasi"]],
    },
    [DEMO_KEGIATAN.latihanGabungan]: { nama: "Reka Kerja Latihan Gabungan", anggota: [["Yoga Pratama Putra", "Ketua"], ["Clara Oktaviani", "Sie Acara"]] },
    [DEMO_KEGIATAN.dies]: {
      nama: "Reka Kerja Dies Natalis",
      anggota: [["Andika Saputra", "Ketua"], ["Laras Kinanti", "Sie Adat"], ["Sekar Ayu Lestari", "Sie Publikasi"], ["Citra Anindya", "Sie Acara"], ["Salsabila Rahmawati", "Sie Konsumsi"]],
    },
    [DEMO_KEGIATAN.pendakian]: { nama: "Reka Kerja Pendakian Salak", anggota: [["Rizky Firmansyah", "Ketua"], ["Intan Permatasari", "Sie Perlengkapan"]] },
    [DEMO_KEGIATAN.kemah]: { nama: "Reka Kerja Kemah Bakti Konservasi", anggota: [["Dewi Kartika Sari", "Ketua"], ["Bayu Anggara", "Sie Logistik"], ["Anisa Fitriani", "Sie Acara"]] },
  };
  const rekaKerja: RekaKerjaRecord[] = [];
  const rekaAnggota: RekaAnggotaRecord[] = [];
  let n = 0;
  for (const k of kegiatan) {
    const s = susunan[k.id]!;
    const rk: RekaKerjaRecord = { id: demoId(0x502, ++n), kegiatanId: k.id, nama: s.nama, createdAt: k.createdAt };
    rekaKerja.push(rk);
    for (const [nama, jabatan] of s.anggota) rekaAnggota.push({ rekaKerjaId: rk.id, anggotaId: A(nama), jabatan });
  }

  const laporan: LaporanRecord[] = [
    { id: demoId(0x503, 1), kegiatanId: DEMO_KEGIATAN.baktiDesa, teks: "Tim advance tiba di Desa Cibanteng. Koordinasi dengan kepala desa selesai dan tempat menginap disiapkan di balai warga.", fotoPath: "demo/laporan/tim-advance.jpg", olehId: reka, waktu: new Date(now.getTime() - 3 * HARI + 4 * 3_600_000) },
    { id: demoId(0x503, 2), kegiatanId: DEMO_KEGIATAN.baktiDesa, teks: "Hari kedua: renovasi taman baca dan pengecatan dua ruang kelas berjalan sesuai rencana. Warga ikut membantu sejak pagi.", fotoPath: "demo/laporan/renovasi-taman-baca.jpg", olehId: reka, waktu: new Date(now.getTime() - 2 * HARI + 9 * 3_600_000) },
    { id: demoId(0x503, 3), kegiatanId: DEMO_KEGIATAN.baktiDesa, teks: "Penyuluhan sanitasi untuk 60 siswa selesai. Kendala: cat habis lebih cepat dari perkiraan, tambahan dana sedang diajukan ke Bendahara.", fotoPath: null, olehId: reka, waktu: new Date(now.getTime() - 20 * 3_600_000) },
    { id: demoId(0x503, 4), kegiatanId: DEMO_KEGIATAN.pelatihanDasar, teks: "Pelatihan Dasar selesai. 26 dari 28 peserta menuntaskan seluruh materi dan uji simpul.", fotoPath: "demo/laporan/pelatihan-dasar.jpg", olehId: userId("anggota@"), waktu: new Date(now.getTime() - 9 * HARI) },
  ];

  const delegasi: DelegasiRecord[] = [
    { id: demoId(0x504, 1), kegiatanId: null, namaKegiatanLuar: "Jambore Nasional Pramuka Penegak dan Pandega", anggotaId: A("Bayu Anggara"), suratTugasPath: null, tanggalSelesai: tgl(10), createdAt: new Date(now.getTime() - 12 * HARI) },
    { id: demoId(0x504, 2), kegiatanId: null, namaKegiatanLuar: "Raimuna Daerah Jawa Barat", anggotaId: A("Dewi Kartika Sari"), suratTugasPath: null, tanggalSelesai: tgl(-32), createdAt: new Date(now.getTime() - 50 * HARI) },
  ];

  return { program, kegiatan, reka: rekaKerja, rekaAnggota, laporan, delegasi, awal: structuredClone({ kegiatan, delegasi }) };
});
