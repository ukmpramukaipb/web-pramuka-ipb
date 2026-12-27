/**
 * Data demo Keuangan: 4 Buku_Kas, cashflow realistis 12 bulan (termasuk pembayaran Iuran per Anggota),
 * Anggaran per Kegiatan, dan Pengajuan_Dana. Tanggal relatif terhadap saat server dimulai.
 *
 * Iuran memakai koleksi `demoAktivitas().iuran` (satu sumber kebenaran dengan Modul Keaktifan dan unduh data
 * pribadi); setiap Iuran Lunas dihubungkan ke Transaksi Pemasukan Kas Induk (Req 19.3).
 */
import { DEMO_USERS } from "@/lib/auth/demo-users";
import type { AnggaranRecord, BukuKasRecord, PengajuanDanaRecord, TransaksiRecord } from "@/lib/services/keuangan/types";
import { hariIni } from "@/lib/services/organisasi/types";
import { defineDemoCollection, demoId } from "../store";
import { demoAktivitas } from "./aktivitas";
import { DEMO_KEGIATAN } from "./kegiatan";
import { DEMO_BIDANG } from "./organisasi";

export const DEMO_BUKU_KAS = {
  induk: demoId(0x600, 1),
  dewan: demoId(0x600, 2),
  kegiatan: demoId(0x600, 3),
  sponsor: demoId(0x600, 4),
} as const;

export interface BerkasDemo {
  mime: string;
  /** Isi berkas yang diunggah pada mode demo (tidak ada storage sungguhan). */
  bytes: Uint8Array;
  nama: string;
}

export interface DemoKeuangan {
  bukuKas: BukuKasRecord[];
  transaksi: TransaksiRecord[];
  anggaran: AnggaranRecord[];
  pengajuan: PengajuanDanaRecord[];
  pengaturan: { nominalIuran: number };
  berkas: Map<string, BerkasDemo>;
}

const HARI = 86_400_000;
const userId = (awal: string) => DEMO_USERS.find((u) => u.email.startsWith(awal))!.id;

/** `YYYY-MM-DD` untuk tanggal `hari` di bulan yang `mundur` bulan sebelum bulan WIB saat ini. */
function tanggalBulan(sekarang: string, mundur: number, hari: number): string {
  const [y, m] = sekarang.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(y, m - 1 - mundur, hari));
  return d.toISOString().slice(0, 10);
}

function tanggalLalu(now: Date, hari: number): string {
  return hariIni(new Date(now.getTime() - hari * HARI));
}

type Pos = [jenis: "Pemasukan" | "Pengeluaran", buku: keyof typeof DEMO_BUKU_KAS, kategori: string, nominal: number, ket: string, kegiatanId?: string, bukti?: boolean];

export const demoKeuangan = defineDemoCollection<DemoKeuangan>("keuangan", () => {
  const now = new Date();
  const sekarang = hariIni(now);
  const hariKe = Number(sekarang.slice(8, 10));
  const bendahara = userId("bendahara@");
  const ketua = userId("ketua@");
  const reka = userId("reka@");
  const kabid = userId("kabid.huminfo@");

  const bukuKas: BukuKasRecord[] = [
    { id: DEMO_BUKU_KAS.induk, nama: "Kas Induk", saldoAwal: 3_500_000 },
    { id: DEMO_BUKU_KAS.dewan, nama: "Kas Dewan Racana", saldoAwal: 2_000_000 },
    { id: DEMO_BUKU_KAS.kegiatan, nama: "Kas Kegiatan", saldoAwal: 3_000_000 },
    { id: DEMO_BUKU_KAS.sponsor, nama: "Sponsorship", saldoAwal: 0 },
  ];

  const transaksi: TransaksiRecord[] = [];
  let n = 0;
  const tambah = (v: Partial<TransaksiRecord> & Pick<TransaksiRecord, "bukuKasId" | "tanggal" | "jenis" | "nominal" | "kategori">) => {
    const id = demoId(0x601, ++n);
    const adaBukti = v.buktiPath !== undefined ? v.buktiPath !== null : true;
    transaksi.push({
      keterangan: null,
      kegiatanId: null,
      pengajuanDanaId: null,
      iuranId: null,
      buktiPath: adaBukti ? `demo/bukti/${id}.pdf` : null,
      buktiStatus: "lengkap",
      dibatalkan: false,
      alasanUbah: null,
      dicatatOleh: bendahara,
      createdAt: new Date(`${v.tanggal}T09:00:00+07:00`),
      ...v,
      id,
    });
    const t = transaksi.at(-1)!;
    // Pemasukan tidak mensyaratkan bukti; hanya Pengeluaran tanpa bukti ditandai belum lengkap (Req 17.2).
    t.buktiStatus = t.jenis === "Pengeluaran" && !t.buktiPath ? "belum" : "lengkap";
    return t;
  };

  // ---- Iuran: tiap pembayaran Lunas menjadi Pemasukan Kas Induk bertaut Iuran ----
  const iuran = demoAktivitas().iuran;
  const urut = [...iuran].sort((a, b) => a.bulan.localeCompare(b.bulan));
  urut.forEach((iu, i) => {
    if (iu.status !== "Lunas") return;
    const [y, m] = iu.bulan.split("-").map(Number) as [number, number];
    // Tersebar 2–25 tiap bulan, tidak melampaui hari ini.
    let hari = 2 + ((i * 7) % 24);
    let tanggal = new Date(Date.UTC(y, m - 1, hari)).toISOString().slice(0, 10);
    if (tanggal > sekarang) {
      hari = Math.max(1, Math.min(hari, hariKe));
      tanggal = new Date(Date.UTC(y, m - 1, hari)).toISOString().slice(0, 10);
    }
    const t = tambah({ bukuKasId: DEMO_BUKU_KAS.induk, tanggal, jenis: "Pemasukan", nominal: iu.nominal, kategori: "Iuran", keterangan: "Pembayaran iuran bulanan", iuranId: iu.id, buktiPath: null });
    iu.transaksiId = t.id;
    iu.diverifikasiPada = t.createdAt;
    iu.buktiPath ??= null;
  });
  for (const iu of iuran) {
    iu.transaksiId ??= null;
    iu.buktiPath ??= iu.status === "Menunggu Verifikasi" ? `demo/bukti-iuran/${iu.id}.png` : null;
    iu.diverifikasiPada ??= null;
  }

  // ---- Pos rutin dan musiman per bulan (indeks 11 = 11 bulan lalu, 0 = bulan ini) ----
  const rutin = (m: number): Pos[] => {
    const v = (m * 37) % 5;
    return [
      ["Pengeluaran", "induk", "Konsumsi", 180_000 + v * 15_000, "Snack latihan rutin Sabtu"],
      ["Pengeluaran", "induk", "ATK & Cetak", 65_000 + v * 10_000, "Fotokopi presensi dan modul latihan"],
      ["Pengeluaran", "dewan", "Sewa & Utilitas", 250_000, "Iuran listrik dan kebersihan sekretariat"],
      ["Pengeluaran", "dewan", "Langganan & Domain", 99_000, "Langganan layanan desain dan domain situs"],
    ];
  };
  const musiman: Record<number, Pos[]> = {
    11: [
      ["Pemasukan", "dewan", "Hibah", 3_000_000, "Dana pembinaan kegiatan kemahasiswaan semester ganjil"],
      ["Pengeluaran", "induk", "Perlengkapan", 540_000, "Tali pramuka, bendera semaphore, dan peluit"],
      ["Pengeluaran", "kegiatan", "Akomodasi", 1_150_000, "Penginapan peserta Latihan Gabungan semester lalu"],
      ["Pemasukan", "kegiatan", "Pendaftaran Kegiatan", 1_800_000, "Pendaftaran 24 peserta Latihan Gabungan"],
    ],
    10: [
      ["Pemasukan", "kegiatan", "Hibah", 6_000_000, "Dana kegiatan semester ganjil dari Direktorat Kemahasiswaan"],
      ["Pemasukan", "induk", "Donasi", 750_000, "Donasi alumni untuk perlengkapan racana"],
      ["Pengeluaran", "dewan", "Rapat", 320_000, "Konsumsi Musyawarah Kerja"],
    ],
    9: [
      ["Pemasukan", "sponsor", "Sponsor", 4_000_000, "Sponsor kegiatan dari mitra penerbit buku"],
      ["Pengeluaran", "sponsor", "Publikasi", 780_000, "Cetak banner dan x-banner kegiatan"],
      ["Pengeluaran", "induk", "Transport", 350_000, "Transport delegasi Raimuna cabang"],
    ],
    8: [["Pengeluaran", "induk", "Perlengkapan", 425_000, "Perbaikan tenda dan terpal latihan"]],
    7: [
      ["Pemasukan", "kegiatan", "Pendaftaran Kegiatan", 2_250_000, "Pendaftaran 30 peserta Seminar Kepramukaan"],
      ["Pengeluaran", "kegiatan", "Akomodasi", 1_300_000, "Sewa aula dan sound system seminar"],
      ["Pengeluaran", "kegiatan", "Konsumsi", 950_000, "Konsumsi peserta dan narasumber seminar"],
    ],
    6: [
      ["Pemasukan", "induk", "Donasi", 500_000, "Donasi anggota luar biasa"],
      ["Pengeluaran", "induk", "Transport", 280_000, "Transport survei lokasi kemah"],
    ],
    5: [
      ["Pemasukan", "dewan", "Hibah", 3_500_000, "Dana pembinaan kegiatan kemahasiswaan semester genap"],
      ["Pengeluaran", "induk", "Perlengkapan", 690_000, "Pembelian P3K dan alat masak lapangan"],
      ["Pengeluaran", "dewan", "Publikasi", 260_000, "Perpanjangan hosting dan cetak stiker"],
    ],
    4: [
      ["Pemasukan", "sponsor", "Sponsor", 2_500_000, "Sponsor produk outdoor untuk kegiatan semester genap"],
      ["Pengeluaran", "kegiatan", "Akomodasi", 1_600_000, "Sewa lokasi dan transport Kemah Bhakti"],
      ["Pengeluaran", "kegiatan", "Konsumsi", 1_200_000, "Konsumsi 40 peserta Kemah Bhakti"],
      ["Pemasukan", "kegiatan", "Pendaftaran Kegiatan", 3_000_000, "Pendaftaran 40 peserta Kemah Bhakti"],
    ],
    3: [
      ["Pemasukan", "kegiatan", "Hibah", 6_000_000, "Dana kegiatan semester genap dari Direktorat Kemahasiswaan"],
      ["Pengeluaran", "induk", "Transport", 420_000, "Transport peserta lomba tingkat wilayah"],
      ["Pengeluaran", "induk", "Perlengkapan", 310_000, "Seragam latihan anggota baru"],
    ],
    2: [
      ["Pemasukan", "sponsor", "Sponsor", 3_000_000, "Sponsor Dies Natalis dari koperasi mahasiswa"],
      ["Pemasukan", "induk", "Donasi", 1_000_000, "Donasi alumni untuk Dies Natalis"],
    ],
    1: [["Pengeluaran", "induk", "Rapat", 275_000, "Konsumsi rapat evaluasi bulanan"]],
    0: [["Pengeluaran", "dewan", "Perlengkapan", 380_000, "Pita nama dan lencana anggota baru"]],
  };
  for (let m = 11; m >= 0; m--) {
    [...rutin(m), ...(musiman[m] ?? [])].forEach(([jenis, buku, kategori, nominal, ket, kegiatanId], i) => {
      const hari = 3 + ((i * 5 + m * 3) % 22);
      let tanggal = tanggalBulan(sekarang, m, hari);
      if (tanggal > sekarang) tanggal = tanggalBulan(sekarang, m, Math.max(1, hariKe));
      tambah({ bukuKasId: DEMO_BUKU_KAS[buku], tanggal, jenis, nominal, kategori, keterangan: ket, kegiatanId });
    });
  }

  // ---- Kegiatan berkode (Anggaran vs realisasi) ----
  const kasKegiatan = DEMO_BUKU_KAS.kegiatan;
  // Dies Natalis (selesai ±2 bulan lalu): memakai Sponsorship dan Kas Kegiatan.
  tambah({ bukuKasId: DEMO_BUKU_KAS.sponsor, tanggal: tanggalLalu(now, 66), jenis: "Pengeluaran", nominal: 1_150_000, kategori: "Publikasi", keterangan: "Cetak backdrop, spanduk, dan undangan Dies Natalis", kegiatanId: DEMO_KEGIATAN.dies });
  tambah({ bukuKasId: kasKegiatan, tanggal: tanggalLalu(now, 63), jenis: "Pengeluaran", nominal: 1_675_000, kategori: "Konsumsi", keterangan: "Konsumsi 60 peserta upacara dan api unggun", kegiatanId: DEMO_KEGIATAN.dies });
  tambah({ bukuKasId: kasKegiatan, tanggal: tanggalLalu(now, 62), jenis: "Pengeluaran", nominal: 820_000, kategori: "Perlengkapan", keterangan: "Kayu bakar, obor, dan perlengkapan api unggun", kegiatanId: DEMO_KEGIATAN.dies });
  tambah({ bukuKasId: kasKegiatan, tanggal: tanggalLalu(now, 60), jenis: "Pengeluaran", nominal: 640_000, kategori: "Transport", keterangan: "Transport tamu undangan dan alumni", kegiatanId: DEMO_KEGIATAN.dies });
  // Pelatihan Dasar (selesai ±9 hari lalu).
  tambah({ bukuKasId: kasKegiatan, tanggal: tanggalLalu(now, 30), jenis: "Pemasukan", nominal: 2_100_000, kategori: "Pendaftaran Kegiatan", keterangan: "Pendaftaran 28 peserta Pelatihan Dasar (Rp75.000/peserta)", kegiatanId: DEMO_KEGIATAN.pelatihanDasar });
  tambah({ bukuKasId: kasKegiatan, tanggal: tanggalLalu(now, 14), jenis: "Pengeluaran", nominal: 1_240_000, kategori: "Akomodasi", keterangan: "Sewa lahan perkemahan dan fasilitas kamar mandi", kegiatanId: DEMO_KEGIATAN.pelatihanDasar });
  tambah({ bukuKasId: kasKegiatan, tanggal: tanggalLalu(now, 12), jenis: "Pengeluaran", nominal: 1_460_000, kategori: "Konsumsi", keterangan: "Konsumsi 3 hari untuk 28 peserta dan 8 panitia", kegiatanId: DEMO_KEGIATAN.pelatihanDasar });
  tambah({ bukuKasId: kasKegiatan, tanggal: tanggalLalu(now, 11), jenis: "Pengeluaran", nominal: 385_000, kategori: "Perlengkapan", keterangan: "Tali, tiang pancang, dan perlengkapan uji simpul", kegiatanId: DEMO_KEGIATAN.pelatihanDasar });
  tambah({ bukuKasId: kasKegiatan, tanggal: tanggalLalu(now, 9), jenis: "Pengeluaran", nominal: 420_000, kategori: "ATK & Cetak", keterangan: "Cetak sertifikat dan modul peserta", kegiatanId: DEMO_KEGIATAN.pelatihanDasar, buktiPath: null });
  // Bakti Desa Cibanteng (berlangsung).
  const pengajuanDicairkan = demoId(0x602, 2);
  tambah({ bukuKasId: kasKegiatan, tanggal: tanggalLalu(now, 8), jenis: "Pengeluaran", nominal: 3_000_000, kategori: "Pencairan Dana", keterangan: "Pencairan pengajuan: konsumsi dan transport Bakti Desa", kegiatanId: DEMO_KEGIATAN.baktiDesa, pengajuanDanaId: pengajuanDicairkan });
  tambah({ bukuKasId: kasKegiatan, tanggal: tanggalLalu(now, 4), jenis: "Pengeluaran", nominal: 1_325_000, kategori: "Perlengkapan", keterangan: "Cat tembok, kuas, dan semen untuk renovasi taman baca", kegiatanId: DEMO_KEGIATAN.baktiDesa });
  tambah({ bukuKasId: kasKegiatan, tanggal: tanggalLalu(now, 3), jenis: "Pengeluaran", nominal: 560_000, kategori: "Transport", keterangan: "Sewa mobil bak pengangkut material", kegiatanId: DEMO_KEGIATAN.baktiDesa, buktiPath: null });
  tambah({ bukuKasId: DEMO_BUKU_KAS.sponsor, tanggal: tanggalLalu(now, 20), jenis: "Pemasukan", nominal: 1_500_000, kategori: "Sponsor", keterangan: "Sponsor Bakti Desa dari perusahaan agribisnis lokal", kegiatanId: DEMO_KEGIATAN.baktiDesa });
  // Kemah Bakti Konservasi (persiapan): uang muka lokasi.
  tambah({ bukuKasId: kasKegiatan, tanggal: tanggalLalu(now, 6), jenis: "Pengeluaran", nominal: 900_000, kategori: "Akomodasi", keterangan: "Uang muka izin masuk dan lokasi kemah", kegiatanId: DEMO_KEGIATAN.kemah, buktiPath: null });

  const anggaran: AnggaranRecord[] = [
    { id: demoId(0x603, 1), kegiatanId: DEMO_KEGIATAN.baktiDesa, bidangId: null, nominal: 6_500_000 },
    { id: demoId(0x603, 2), kegiatanId: DEMO_KEGIATAN.pelatihanDasar, bidangId: null, nominal: 4_200_000 },
    { id: demoId(0x603, 3), kegiatanId: DEMO_KEGIATAN.dies, bidangId: null, nominal: 5_000_000 },
    { id: demoId(0x603, 4), kegiatanId: DEMO_KEGIATAN.kemah, bidangId: null, nominal: 3_500_000 },
    { id: demoId(0x603, 5), kegiatanId: DEMO_KEGIATAN.latihanGabungan, bidangId: null, nominal: 1_200_000 },
  ];

  const pengajuan: PengajuanDanaRecord[] = [
    {
      id: demoId(0x602, 1),
      kegiatanId: DEMO_KEGIATAN.baktiDesa,
      bidangId: DEMO_BIDANG.ppm,
      diajukanOleh: reka,
      posBiaya: [
        { pos: "Cat dan kuas tambahan", nominal: 850_000 },
        { pos: "Semen dan pasir", nominal: 400_000 },
      ],
      total: 1_250_000,
      tanggalDibutuhkan: tanggalLalu(now, -2),
      status: "Diajukan",
      disetujuiBendaharaOleh: bendahara,
      disetujuiKetuaOleh: null,
      alasanTolak: null,
      createdAt: new Date(now.getTime() - 20 * 3_600_000),
    },
    {
      id: pengajuanDicairkan,
      kegiatanId: DEMO_KEGIATAN.baktiDesa,
      bidangId: DEMO_BIDANG.ppm,
      diajukanOleh: reka,
      posBiaya: [
        { pos: "Konsumsi 6 hari", nominal: 1_800_000 },
        { pos: "Transport tim", nominal: 1_200_000 },
      ],
      total: 3_000_000,
      tanggalDibutuhkan: tanggalLalu(now, 9),
      status: "Dicairkan",
      disetujuiBendaharaOleh: bendahara,
      disetujuiKetuaOleh: ketua,
      alasanTolak: null,
      createdAt: new Date(now.getTime() - 15 * HARI),
    },
    {
      id: demoId(0x602, 3),
      kegiatanId: DEMO_KEGIATAN.kemah,
      bidangId: DEMO_BIDANG.ppm,
      diajukanOleh: ketua,
      posBiaya: [
        { pos: "Tiket masuk dan izin kawasan", nominal: 1_400_000 },
        { pos: "Konsumsi peserta", nominal: 1_000_000 },
      ],
      total: 2_400_000,
      tanggalDibutuhkan: tanggalLalu(now, -10),
      status: "Disetujui",
      disetujuiBendaharaOleh: bendahara,
      disetujuiKetuaOleh: ketua,
      alasanTolak: null,
      createdAt: new Date(now.getTime() - 5 * HARI),
    },
    {
      id: demoId(0x602, 4),
      kegiatanId: DEMO_KEGIATAN.kemah,
      bidangId: DEMO_BIDANG.ppm,
      diajukanOleh: ketua,
      posBiaya: [
        { pos: "Sewa tenda tambahan", nominal: 900_000 },
        { pos: "Transport perlengkapan", nominal: 600_000 },
      ],
      total: 1_500_000,
      tanggalDibutuhkan: tanggalLalu(now, -12),
      status: "Disetujui",
      disetujuiBendaharaOleh: bendahara,
      disetujuiKetuaOleh: ketua,
      alasanTolak: null,
      createdAt: new Date(now.getTime() - 3 * HARI),
    },
    {
      id: demoId(0x602, 5),
      kegiatanId: DEMO_KEGIATAN.latihanGabungan,
      bidangId: DEMO_BIDANG.diklat,
      diajukanOleh: kabid,
      posBiaya: [{ pos: "Sound system dan genset", nominal: 2_500_000 }],
      total: 2_500_000,
      tanggalDibutuhkan: tanggalLalu(now, -25),
      status: "Ditolak",
      disetujuiBendaharaOleh: null,
      disetujuiKetuaOleh: null,
      alasanTolak: "Sound system dapat dipinjam dari Student Center; ajukan ulang hanya untuk biaya genset.",
      createdAt: new Date(now.getTime() - 6 * HARI),
    },
  ];

  return { bukuKas, transaksi, anggaran, pengajuan, pengaturan: { nominalIuran: 10_000 }, berkas: new Map() };
});
