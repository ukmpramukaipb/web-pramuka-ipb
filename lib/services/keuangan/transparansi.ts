/**
 * Modul_Transparansi (tugas 15.5, Req 20): arus kas racana untuk Anggota, hanya baca.
 *
 * Seluruh angka berasal dari fungsi domain `lib/domain/keuangan.ts` (`hitungSaldo`, `cashflowBulanan`,
 * `ringkasPeriode`, `anonimkanIuran`) sehingga selalu rekonsiliatif (Req 20.5). Pembayaran Iuran perorangan tidak
 * pernah keluar dari service ini: hanya agregat per Buku_Kas per bulan (Req 20.4).
 */
import "server-only";
import { authorize } from "@/lib/authz/guard";
import type { SessionUser } from "@/lib/authz/types";
import { anonimkanIuran, type CashflowBulan, cashflowBulanan, hitungSaldo, type JenisTransaksi, ringkasPeriode, type RingkasanPeriode, type TransaksiPublik } from "@/lib/domain/keuangan";
import { awalBulanWIB, bulanWIB, kunciBulanWIB, kunciTanggalWIB, tahunWIB } from "@/lib/domain/waktu";
import { fmtBulan } from "@/lib/format";
import type { FilterTransparansi } from "@/lib/validation/keuangan";
import { kegiatanRepo } from "../kegiatan/repo";
import { muatKonteks } from "./index";

export const UKURAN_HALAMAN_TRANSPARANSI = 20;

export interface TransaksiTampil {
  id: string;
  /** `YYYY-MM-DD` (WIB). */
  tanggal: string;
  jenis: JenisTransaksi;
  kategori: string;
  keterangan: string;
  nominal: number;
  bukuKasNama: string;
  kegiatanNama: string | null;
  /** True bila ada berkas bukti yang dapat dibuka (tidak pernah untuk agregat Iuran). */
  adaBukti: boolean;
  agregatIuran: boolean;
}

export interface TransparansiData {
  /** Waktu data dihitung (ISO); halaman memakai ini untuk label "diperbarui". */
  diperbarui: string;
  bukuKas: { id: string; nama: string; saldo: number }[];
  totalSaldo: number;
  /** Bulan ringkasan `YYYY-MM`; mengikuti saringan bulan, bila kosong bulan berjalan. */
  bulanRingkasan: string;
  labelBulanRingkasan: string;
  ringkasanBulan: RingkasanPeriode;
  /** 12 bulan terakhir; mengikuti saringan Buku_Kas. */
  cashflow: CashflowBulan[];
  transaksi: TransaksiTampil[];
  total: number;
  halaman: number;
  ukuranHalaman: number;
  /** Jumlah seluruh baris yang lolos saringan (bukan hanya halaman ini). */
  totalSaringan: { pemasukan: number; pengeluaran: number };
  opsi: {
    bulan: { value: string; label: string }[];
    kategori: string[];
    bukuKas: { value: string; label: string }[];
    kegiatan: { value: string; label: string }[];
  };
  saringanAktif: boolean;
}

const bulanKe = (now: Date, mundur: number) => kunciBulanWIB(awalBulanWIB(tahunWIB(now), bulanWIB(now) - mundur));

/** Data halaman Transparansi Keuangan untuk Anggota (Req 20.1–20.5). */
export async function dataTransparansi(user: SessionUser, f: FilterTransparansi, now = new Date()): Promise<TransparansiData> {
  await authorize(user, "keuangan.transparansi");
  const [k, kegiatan] = await Promise.all([muatKonteks(), kegiatanRepo().listKegiatan()]);
  const namaKegiatan = new Map(kegiatan.map((g) => [g.id, g.nama]));
  const namaBuku = new Map(k.bukuKas.map((b) => [b.id, b.nama]));
  const bukuTerpilih = f.bukuKas && namaBuku.has(f.bukuKas) ? f.bukuKas : undefined;

  const bukuKas = k.bukuKas.map((b) => ({ id: b.id, nama: b.nama, saldo: hitungSaldo(b.saldoAwal, k.domain, b.id) }));
  const saldoAwalDipilih = bukuTerpilih ? (k.bukuKas.find((b) => b.id === bukuTerpilih)?.saldoAwal ?? 0) : k.bukuKas.reduce((s, b) => s + b.saldoAwal, 0);

  const bulanRingkasan = f.bulan ?? kunciBulanWIB(now);
  const [tahun, bulan] = bulanRingkasan.split("-").map(Number) as [number, number];
  const ringkasanBulan = ringkasPeriode(saldoAwalDipilih, k.domain, { mulai: awalBulanWIB(tahun, bulan), selesai: awalBulanWIB(tahun, bulan + 1) }, bukuTerpilih);

  const publik = anonimkanIuran(k.domain);
  // Bukti bayar Tagihan dikirim Anggota perorangan (bisa memuat nama/rekening), jadi tidak dibuka di transparansi.
  const buktiPribadi = new Set(k.transaksi.filter((t) => t.tagihanAnggotaId).map((t) => t.id));
  const tampil = (t: TransaksiPublik): TransaksiTampil => ({
    id: t.id,
    tanggal: kunciTanggalWIB(t.tanggal),
    jenis: t.jenis,
    kategori: t.kategori,
    keterangan: t.agregatIuran ? `Total iuran anggota ${fmtBulan(`${kunciBulanWIB(t.tanggal)}-01`)}` : t.keterangan,
    nominal: t.nominal,
    bukuKasNama: namaBuku.get(t.bukuKasId) ?? "Buku kas",
    kegiatanNama: t.kegiatanId ? (namaKegiatan.get(t.kegiatanId) ?? null) : null,
    adaBukti: !t.agregatIuran && Boolean(t.buktiUrl) && !buktiPribadi.has(t.id),
    agregatIuran: t.agregatIuran,
  });
  const lolos = publik.filter(
    (t) =>
      (!f.bulan || kunciBulanWIB(t.tanggal) === f.bulan) &&
      (!f.kategori || t.kategori === f.kategori) &&
      (!bukuTerpilih || t.bukuKasId === bukuTerpilih) &&
      (!f.kegiatan || t.kegiatanId === f.kegiatan),
  );
  const urut = lolos.sort((a, b) => b.tanggal.getTime() - a.tanggal.getTime() || a.id.localeCompare(b.id));
  const halaman = Math.max(1, f.halaman);
  const totalSaringan = { pemasukan: 0, pengeluaran: 0 };
  for (const t of urut) totalSaringan[t.jenis === "Pemasukan" ? "pemasukan" : "pengeluaran"] += t.nominal;

  const kategoriAda = [...new Set(publik.map((t) => t.kategori))].sort((a, b) => a.localeCompare(b, "id"));
  const kegiatanAda = [...new Set(publik.map((t) => t.kegiatanId).filter((x): x is string => Boolean(x)))];
  const opsiBulan = Array.from({ length: 12 }, (_, i) => bulanKe(now, i)).map((v) => ({ value: v, label: fmtBulan(`${v}-01`) }));

  return {
    diperbarui: now.toISOString(),
    bukuKas,
    totalSaldo: bukuKas.reduce((s, b) => s + b.saldo, 0),
    bulanRingkasan,
    labelBulanRingkasan: fmtBulan(`${bulanRingkasan}-01`),
    ringkasanBulan,
    cashflow: cashflowBulanan(k.domain, now, 12, bukuTerpilih),
    transaksi: urut.slice((halaman - 1) * UKURAN_HALAMAN_TRANSPARANSI, halaman * UKURAN_HALAMAN_TRANSPARANSI).map(tampil),
    total: urut.length,
    halaman,
    ukuranHalaman: UKURAN_HALAMAN_TRANSPARANSI,
    totalSaringan,
    opsi: {
      bulan: opsiBulan,
      kategori: kategoriAda,
      bukuKas: k.bukuKas.map((b) => ({ value: b.id, label: b.nama })),
      kegiatan: kegiatanAda.map((id) => ({ value: id, label: namaKegiatan.get(id) ?? "Kegiatan" })).sort((a, b) => a.label.localeCompare(b.label, "id")),
    },
    saringanAktif: Boolean(f.bulan || f.kategori || bukuTerpilih || f.kegiatan),
  };
}
