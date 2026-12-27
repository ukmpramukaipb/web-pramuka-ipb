/**
 * Data demo inventaris racana (Req 27): tenda, tali, kompas, dan perlengkapan lain beserta peminjamannya.
 * Tanggal relatif terhadap saat server mulai; satu peminjaman sudah lewat tenggat agar cron harian menandainya Terlambat.
 */
import { kunciTanggalWIB } from "@/lib/domain/waktu";
import type { BarangRecord, PeminjamanRecord } from "@/lib/services/inventaris/types";
import type { StatusPeminjaman } from "@/lib/domain/inventaris";
import { defineDemoCollection, demoId } from "../store";
import { demoAnggota } from "./anggota";

export interface DemoInventaris {
  barang: BarangRecord[];
  peminjaman: PeminjamanRecord[];
}

const HARI = 86_400_000;

export const DEMO_BARANG = {
  tendaDome: demoId(0x710, 1),
  tendaPleton: demoId(0x710, 2),
  taliTambang: demoId(0x710, 3),
  taliKernmantle: demoId(0x710, 4),
  kompas: demoId(0x710, 5),
  peta: demoId(0x710, 6),
  bendera: demoId(0x710, 7),
  kompor: demoId(0x710, 8),
  nesting: demoId(0x710, 9),
  tendaRusak: demoId(0x710, 10),
  speaker: demoId(0x710, 11),
  p3k: demoId(0x710, 12),
} as const;

export const demoInventaris = defineDemoCollection<DemoInventaris>("inventaris", () => {
  const now = Date.now();
  const tgl = (offsetHari: number) => kunciTanggalWIB(new Date(now + offsetHari * HARI));
  const { anggota } = demoAnggota();
  const A = (nama: string) => anggota.find((a) => a.nama === nama)!.id;

  const dibuat = new Date(now - 200 * HARI);
  const b = (id: string, kode: string, nama: string, kategori: string, jumlahTotal: number, kondisi: BarangRecord["kondisi"], lokasi: string): BarangRecord => ({
    id,
    kode,
    nama,
    kategori,
    jumlahTotal,
    kondisi,
    lokasi,
    fotoPath: null,
    createdAt: dibuat,
  });
  const barang: BarangRecord[] = [
    b(DEMO_BARANG.tendaDome, "TND-001", "Tenda dome 4 orang", "Perkemahan", 6, "Baik", "Gudang sekretariat, rak A"),
    b(DEMO_BARANG.tendaPleton, "TND-002", "Tenda pleton", "Perkemahan", 2, "Rusak_Ringan", "Gudang sekretariat, rak A"),
    b(DEMO_BARANG.tendaRusak, "TND-003", "Tenda regu (tiang patah)", "Perkemahan", 1, "Rusak_Berat", "Gudang sekretariat, pojok belakang"),
    b(DEMO_BARANG.taliTambang, "TLI-001", "Tali tambang pramuka 10 m", "Tali-temali", 12, "Baik", "Gudang sekretariat, rak B"),
    b(DEMO_BARANG.taliKernmantle, "TLI-002", "Tali kernmantle 30 m", "Tali-temali", 4, "Baik", "Lemari peralatan, laci 2"),
    b(DEMO_BARANG.kompas, "KMP-001", "Kompas bidik", "Navigasi", 8, "Baik", "Lemari peralatan, laci 1"),
    b(DEMO_BARANG.peta, "KMP-002", "Peta topografi Bogor–Cianjur", "Navigasi", 5, "Baik", "Lemari peralatan, laci 1"),
    b(DEMO_BARANG.bendera, "UPC-001", "Bendera Merah Putih dan tiang", "Upacara", 2, "Baik", "Ruang sekretariat"),
    b(DEMO_BARANG.kompor, "DPR-001", "Kompor lapangan", "Dapur lapangan", 4, "Rusak_Ringan", "Gudang sekretariat, rak C"),
    b(DEMO_BARANG.nesting, "DPR-002", "Nesting set 6 orang", "Dapur lapangan", 6, "Baik", "Gudang sekretariat, rak C"),
    b(DEMO_BARANG.speaker, "ACR-001", "Pengeras suara portabel", "Perlengkapan acara", 1, "Baik", "Ruang sekretariat"),
    b(DEMO_BARANG.p3k, "KSH-001", "Kotak P3K", "Kesehatan", 3, "Baik", "Ruang sekretariat"),
  ];

  let n = 0;
  const p = (peminjam: string, barangId: string, jumlah: number, mulai: number, selesai: number, keperluan: string, status: StatusPeminjaman, kembaliPada: number | null = null): PeminjamanRecord => ({
    id: demoId(0x711, ++n),
    barangId,
    peminjamId: A(peminjam),
    jumlah,
    tglPinjam: tgl(mulai),
    tglKembali: tgl(selesai),
    tglDikembalikan: kembaliPada === null ? null : tgl(kembaliPada),
    keperluan,
    status,
    createdAt: new Date(now + (mulai - 2) * HARI),
  });
  const peminjaman: PeminjamanRecord[] = [
    p("Dewi Kartika Sari", DEMO_BARANG.tendaDome, 2, -5, 2, "Bakti Desa Cibanteng: posko tim survei", "Dipinjam"),
    p("Bayu Anggara", DEMO_BARANG.taliTambang, 4, -12, -3, "Latihan simpul dan jembatan tali Bidang Diklat", "Dipinjam"),
    p("Galih Ramadhan", DEMO_BARANG.kompas, 3, -20, -8, "Praktik navigasi darat Calon Pandega", "Terlambat"),
    p("Citra Anindya", DEMO_BARANG.kompas, 2, 3, 5, "Latihan navigasi darat angkatan 2025", "Diajukan"),
    p("Yoga Pratama Putra", DEMO_BARANG.tendaPleton, 1, -30, -24, "Kemah bakti Bidang Rumah Tangga", "Dikembalikan", -24),
    p("Citra Anindya", DEMO_BARANG.taliTambang, 2, -18, -14, "Praktik tali-temali Tamu Racana", "Dikembalikan", -14),
    p("Anisa Fitriani", DEMO_BARANG.tendaDome, 10, 4, 6, "Perkemahan akhir pekan", "Ditolak"),
    p("Arif Hidayatullah", DEMO_BARANG.nesting, 3, 7, 9, "Memasak bersama peserta Pelatihan Dasar", "Diajukan"),
  ];
  return { barang, peminjaman };
});
