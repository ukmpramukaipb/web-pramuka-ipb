/**
 * Laporan keuangan (PURE, Req 21.1–21.3). Satu model menjadi satu `DokumenLaporan` tabel; layar, PDF, dan XLSX
 * semuanya dirender dari dokumen yang sama sehingga angkanya identik (Req 21.2).
 */
import { fmtRupiah } from "@/lib/format";
import { type RekapKategori, rekapPerKategori, ringkasPeriode, type Transaksi } from "./keuangan";
import { HARI_MS } from "./waktu";

export interface SelLaporan {
  /** Teks tampilan (angka sudah diformat Rupiah). */
  teks: string;
  /** Nilai numerik asli; dipakai XLSX sebagai sel angka. */
  angka?: number;
}

export type GayaBaris = "biasa" | "bagian" | "total";

export interface KolomLaporan {
  judul: string;
  /** Lebar kolom dalam karakter (PDF monospasi dan XLSX). */
  lebar: number;
  rata?: "kiri" | "kanan";
}

export interface BarisLaporan {
  sel: readonly SelLaporan[];
  gaya: GayaBaris;
}

export interface DokumenLaporan {
  judul: string;
  subjudul: string;
  kolom: readonly KolomLaporan[];
  baris: readonly BarisLaporan[];
}

const rp = (n: number): SelLaporan => ({ teks: fmtRupiah(n), angka: n });
const teks = (t: string): SelLaporan => ({ teks: t });

/** Tanggal `YYYY-MM-DD` → awal hari WIB. */
export function awalHariWIB(tanggal: string): Date {
  return new Date(`${tanggal}T00:00:00+07:00`);
}

/* ---------------- Laporan per Buku_Kas ---------------- */

export interface LaporanBukuKas {
  dari: string;
  sampai: string;
  bukuKasLabel: string;
  saldoAwal: number;
  pemasukan: RekapKategori[];
  totalPemasukan: number;
  pengeluaran: RekapKategori[];
  totalPengeluaran: number;
  saldoAkhir: number;
}

/**
 * Saldo awal, rincian per kategori, dan saldo akhir untuk rentang tanggal inklusif (Req 21.1).
 * `saldoAwalBuku` = saldo awal Buku_Kas terpilih (atau jumlah seluruh Buku_Kas bila `bukuKasId` kosong).
 */
export function susunLaporanBukuKas(input: { transaksi: readonly Transaksi[]; saldoAwalBuku: number; dari: string; sampai: string; bukuKasId?: string; bukuKasLabel: string }): LaporanBukuKas {
  const periode = { mulai: awalHariWIB(input.dari), selesai: new Date(awalHariWIB(input.sampai).getTime() + HARI_MS) };
  const ringkas = ringkasPeriode(input.saldoAwalBuku, input.transaksi, periode, input.bukuKasId);
  const rekap = rekapPerKategori(input.transaksi, periode, input.bukuKasId);
  return {
    dari: input.dari,
    sampai: input.sampai,
    bukuKasLabel: input.bukuKasLabel,
    saldoAwal: ringkas.saldoAwal,
    pemasukan: rekap.filter((r) => r.jenis === "Pemasukan"),
    totalPemasukan: ringkas.pemasukan,
    pengeluaran: rekap.filter((r) => r.jenis === "Pengeluaran"),
    totalPengeluaran: ringkas.pengeluaran,
    saldoAkhir: ringkas.saldoAkhir,
  };
}

const KOLOM_BUKU_KAS: readonly KolomLaporan[] = [
  { judul: "Uraian", lebar: 64 },
  { judul: "Transaksi", lebar: 10, rata: "kanan" },
  { judul: "Jumlah", lebar: 22, rata: "kanan" },
];

export function laporanBukuKasKeDokumen(l: LaporanBukuKas, tanggalCetak: string): DokumenLaporan {
  const baris: BarisLaporan[] = [];
  const tambah = (gaya: GayaBaris, a: string, b: string, c?: SelLaporan) => baris.push({ gaya, sel: [teks(a), teks(b), c ?? teks("")] });
  tambah("total", "Saldo awal", "", rp(l.saldoAwal));
  tambah("bagian", "PEMASUKAN", "");
  for (const r of l.pemasukan) tambah("biasa", `  ${r.kategori}`, String(r.jumlah), rp(r.total));
  if (l.pemasukan.length === 0) tambah("biasa", "  (tidak ada pemasukan)", "");
  tambah("total", "Total pemasukan", "", rp(l.totalPemasukan));
  tambah("bagian", "PENGELUARAN", "");
  for (const r of l.pengeluaran) tambah("biasa", `  ${r.kategori}`, String(r.jumlah), rp(r.total));
  if (l.pengeluaran.length === 0) tambah("biasa", "  (tidak ada pengeluaran)", "");
  tambah("total", "Total pengeluaran", "", rp(l.totalPengeluaran));
  tambah("total", "Selisih periode (pemasukan - pengeluaran)", "", rp(l.totalPemasukan - l.totalPengeluaran));
  tambah("total", "Saldo akhir", "", rp(l.saldoAkhir));
  return {
    judul: "Laporan Keuangan Racana",
    subjudul: `${l.bukuKasLabel} | ${l.dari} s.d. ${l.sampai} | dicetak ${tanggalCetak}`,
    kolom: KOLOM_BUKU_KAS,
    baris,
  };
}

/* ---------------- Laporan Kegiatan (LPJ) ---------------- */

export interface BarisBuktiKegiatan {
  tanggal: string;
  kategori: string;
  keterangan: string;
  nominal: number;
  adaBukti: boolean;
}

export interface LaporanKegiatan {
  namaKegiatan: string;
  status: string;
  anggaran: number | null;
  totalDisetujui: number;
  dicairkan: number;
  realisasi: number;
  /** Anggaran − realisasi; null bila Anggaran belum ditetapkan. */
  selisih: number | null;
  melebihiAnggaran: boolean;
  transaksi: BarisBuktiKegiatan[];
}

/** Anggaran, pengajuan, pencairan, dan realisasi satu Kegiatan beserta daftar bukti (Req 18.5, 21.3). */
export function susunLaporanKegiatan(input: {
  namaKegiatan: string;
  status: string;
  anggaran: number | null;
  pengajuan: readonly { total: number; status: string }[];
  transaksi: readonly (Transaksi & { kategori: string })[];
}): LaporanKegiatan {
  const aktif = input.transaksi.filter((t) => !t.dibatalkan && t.jenis === "Pengeluaran");
  const realisasi = aktif.reduce((s, t) => s + t.nominal, 0);
  const dicairkan = input.pengajuan.filter((p) => p.status === "Dicairkan").reduce((s, p) => s + p.total, 0);
  const totalDisetujui = input.pengajuan.filter((p) => p.status === "Disetujui" || p.status === "Dicairkan").reduce((s, p) => s + p.total, 0);
  return {
    namaKegiatan: input.namaKegiatan,
    status: input.status,
    anggaran: input.anggaran,
    totalDisetujui,
    dicairkan,
    realisasi,
    selisih: input.anggaran === null ? null : input.anggaran - realisasi,
    melebihiAnggaran: input.anggaran !== null && totalDisetujui > input.anggaran,
    transaksi: aktif
      .map((t) => ({ tanggal: t.tanggal.toISOString().slice(0, 10), kategori: t.kategori, keterangan: t.keterangan, nominal: t.nominal, adaBukti: Boolean(t.buktiUrl) }))
      .sort((a, b) => a.tanggal.localeCompare(b.tanggal)),
  };
}

const KOLOM_KEGIATAN: readonly KolomLaporan[] = [
  { judul: "Tanggal", lebar: 11 },
  { judul: "Uraian", lebar: 62 },
  { judul: "Bukti", lebar: 14 },
  { judul: "Jumlah", lebar: 22, rata: "kanan" },
];

export function laporanKegiatanKeDokumen(l: LaporanKegiatan, tanggalCetak: string): DokumenLaporan {
  const baris: BarisLaporan[] = [];
  const ringkas = (label: string, c: SelLaporan) => baris.push({ gaya: "total", sel: [teks(""), teks(label), teks(""), c] });
  ringkas("Anggaran kegiatan", l.anggaran === null ? teks("Belum ditetapkan") : rp(l.anggaran));
  ringkas("Total pengajuan dana disetujui", rp(l.totalDisetujui));
  ringkas("Dana dicairkan", rp(l.dicairkan));
  ringkas("Realisasi pengeluaran", rp(l.realisasi));
  ringkas("Selisih (anggaran - realisasi)", l.selisih === null ? teks("-") : rp(l.selisih));
  baris.push({ gaya: "bagian", sel: [teks(""), teks("DAFTAR PENGELUARAN DAN BUKTI"), teks(""), teks("")] });
  for (const t of l.transaksi) {
    baris.push({ gaya: "biasa", sel: [teks(t.tanggal), teks(`${t.kategori}: ${t.keterangan}`), teks(t.adaBukti ? "Ada" : "Belum lengkap"), rp(t.nominal)] });
  }
  if (l.transaksi.length === 0) baris.push({ gaya: "biasa", sel: [teks(""), teks("(belum ada pengeluaran tercatat)"), teks(""), teks("")] });
  return {
    judul: `Laporan Keuangan Kegiatan: ${l.namaKegiatan}`,
    subjudul: `Status ${l.status}${l.melebihiAnggaran ? " | Melebihi anggaran" : ""} | dicetak ${tanggalCetak}`,
    kolom: KOLOM_KEGIATAN,
    baris,
  };
}
