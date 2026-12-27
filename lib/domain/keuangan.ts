/**
 * Domain keuangan (PURE): Saldo, pembatalan, ringkasan periode, rekap kategori, cashflow,
 * cek anggaran, dan anonimisasi iuran. Nominal dalam rupiah bulat positif.
 * Req 17.3, 17.5, 17.6, 18.5, 18.6, 20.1, 20.4, 20.5, 21.1.
 */
import { EntitasTidakValidError, ValidasiDomainError } from "./errors";
import { awalBulanWIB, kunciBulanWIB, tahunWIB, bulanWIB } from "./waktu";

export type JenisTransaksi = "Pemasukan" | "Pengeluaran";

export interface Transaksi {
  id: string;
  bukuKasId: string;
  tanggal: Date;
  jenis: JenisTransaksi;
  /** Rupiah, bilangan bulat > 0 (Req 17.1). */
  nominal: number;
  kategori: string;
  keterangan: string;
  kegiatanId?: string | null;
  buktiUrl?: string | null;
  /** Terisi bila Transaksi berasal dari pembayaran Iuran perorangan (Req 19.3). */
  iuranId?: string | null;
  dibatalkan: boolean;
  alasanUbah?: string | null;
}

/** Rentang periode setengah terbuka [mulai, selesai). */
export interface Periode {
  mulai: Date;
  selesai: Date;
}

export function cekNominal(nominal: number): void {
  if (!Number.isSafeInteger(nominal) || nominal <= 0) {
    throw new ValidasiDomainError("nominal", "Nominal harus bilangan bulat rupiah lebih dari 0.");
  }
}

function efek(t: Transaksi): number {
  return t.jenis === "Pemasukan" ? t.nominal : -t.nominal;
}

function aktif(t: Transaksi, bukuKasId?: string): boolean {
  return !t.dibatalkan && (bukuKasId === undefined || t.bukuKasId === bukuKasId);
}

/** Saldo = saldo awal + Σ Pemasukan − Σ Pengeluaran yang tidak dibatalkan (Req 17.3). */
export function hitungSaldo(saldoAwal: number, transaksi: readonly Transaksi[], bukuKasId?: string): number {
  let saldo = saldoAwal;
  for (const t of transaksi) if (aktif(t, bukuKasId)) saldo += efek(t);
  return saldo;
}

/** Tandai Transaksi dibatalkan dengan alasan wajib (Req 17.4, 17.6). Tidak memutasi masukan. */
export function batalkanTransaksi(transaksi: readonly Transaksi[], id: string, alasan: string): Transaksi[] {
  if (!alasan.trim()) throw new ValidasiDomainError("alasan", "Alasan pembatalan wajib diisi.");
  const idx = transaksi.findIndex((t) => t.id === id);
  if (idx < 0) throw new EntitasTidakValidError("transaksi", id, "Transaksi tidak ditemukan.");
  if (transaksi[idx]!.dibatalkan) throw new EntitasTidakValidError("transaksi", id, "Transaksi sudah dibatalkan.");
  const out = [...transaksi];
  out[idx] = { ...transaksi[idx]!, dibatalkan: true, alasanUbah: alasan.trim() };
  return out;
}

/** Apakah Pengeluaran ini membuat Saldo negatif sehingga butuh konfirmasi (Req 17.5). */
export function akanNegatif(saldoSaatIni: number, jenis: JenisTransaksi, nominal: number): boolean {
  return jenis === "Pengeluaran" && saldoSaatIni - nominal < 0;
}

export interface RingkasanPeriode {
  saldoAwal: number;
  pemasukan: number;
  pengeluaran: number;
  saldoAkhir: number;
}

function dalam(t: Transaksi, p: Periode): boolean {
  const w = t.tanggal.getTime();
  return w >= p.mulai.getTime() && w < p.selesai.getTime();
}

/**
 * Ringkasan satu Buku_Kas pada periode [mulai, selesai) (Req 20.5, 21.1). Saldo awal/akhir
 * dihitung dari seluruh transaksi sebelum batas, bukan dari pemasukan−pengeluaran periode.
 */
export function ringkasPeriode(
  saldoAwalBuku: number,
  transaksi: readonly Transaksi[],
  periode: Periode,
  bukuKasId?: string,
): RingkasanPeriode {
  const relevan = transaksi.filter((t) => aktif(t, bukuKasId));
  const sebelum = (batas: Date) => relevan.filter((t) => t.tanggal.getTime() < batas.getTime());
  let pemasukan = 0;
  let pengeluaran = 0;
  for (const t of relevan) {
    if (!dalam(t, periode)) continue;
    if (t.jenis === "Pemasukan") pemasukan += t.nominal;
    else pengeluaran += t.nominal;
  }
  return {
    saldoAwal: hitungSaldo(saldoAwalBuku, sebelum(periode.mulai)),
    pemasukan,
    pengeluaran,
    saldoAkhir: hitungSaldo(saldoAwalBuku, sebelum(periode.selesai)),
  };
}

export interface RekapKategori {
  jenis: JenisTransaksi;
  kategori: string;
  total: number;
  jumlah: number;
}

/** Rincian Pemasukan dan Pengeluaran per kategori (Req 21.1), urut jenis lalu kategori. */
export function rekapPerKategori(transaksi: readonly Transaksi[], periode?: Periode, bukuKasId?: string): RekapKategori[] {
  const peta = new Map<string, RekapKategori>();
  for (const t of transaksi) {
    if (!aktif(t, bukuKasId) || (periode && !dalam(t, periode))) continue;
    const kunci = `${t.jenis}\u0000${t.kategori}`;
    const r = peta.get(kunci) ?? { jenis: t.jenis, kategori: t.kategori, total: 0, jumlah: 0 };
    r.total += t.nominal;
    r.jumlah += 1;
    peta.set(kunci, r);
  }
  return [...peta.values()].sort((a, b) => a.jenis.localeCompare(b.jenis) || a.kategori.localeCompare(b.kategori));
}

export interface CashflowBulan {
  /** `YYYY-MM` dalam WIB. */
  bulan: string;
  pemasukan: number;
  pengeluaran: number;
  selisih: number;
}

/** Cashflow N bulan terakhir (bawaan 12) yang berakhir di bulan `acuan` (WIB), urut naik (Req 20.1). */
export function cashflowBulanan(
  transaksi: readonly Transaksi[],
  acuan: Date,
  jumlahBulan = 12,
  bukuKasId?: string,
): CashflowBulan[] {
  const tahun = tahunWIB(acuan);
  const bulan = bulanWIB(acuan);
  const hasil: CashflowBulan[] = [];
  const indeks = new Map<string, CashflowBulan>();
  for (let i = jumlahBulan - 1; i >= 0; i--) {
    const b = { bulan: kunciBulanWIB(awalBulanWIB(tahun, bulan - i)), pemasukan: 0, pengeluaran: 0, selisih: 0 };
    hasil.push(b);
    indeks.set(b.bulan, b);
  }
  for (const t of transaksi) {
    if (!aktif(t, bukuKasId)) continue;
    const b = indeks.get(kunciBulanWIB(t.tanggal));
    if (!b) continue;
    if (t.jenis === "Pemasukan") b.pemasukan += t.nominal;
    else b.pengeluaran += t.nominal;
    b.selisih = b.pemasukan - b.pengeluaran;
  }
  return hasil;
}

export type StatusPengajuanDana = "Diajukan" | "Disetujui" | "Ditolak" | "Dicairkan";

export interface CekAnggaran {
  anggaran: number;
  totalDisetujui: number;
  melebihi: boolean;
}

/** Label "Melebihi anggaran" bila total pengajuan Disetujui/Dicairkan > Anggaran (Req 18.6). */
export function cekMelebihiAnggaran(
  anggaran: number,
  pengajuan: readonly { total: number; status: StatusPengajuanDana }[],
): CekAnggaran {
  const totalDisetujui = pengajuan
    .filter((p) => p.status === "Disetujui" || p.status === "Dicairkan")
    .reduce((s, p) => s + p.total, 0);
  return { anggaran, totalDisetujui, melebihi: totalDisetujui > anggaran };
}

/** Transaksi yang boleh dilihat Anggota di Modul_Transparansi (tanpa identitas pembayar Iuran). */
export interface TransaksiPublik {
  id: string;
  bukuKasId: string;
  tanggal: Date;
  jenis: JenisTransaksi;
  nominal: number;
  kategori: string;
  keterangan: string;
  kegiatanId: string | null;
  buktiUrl: string | null;
  /** True bila baris ini adalah agregat Iuran satu bulan. */
  agregatIuran: boolean;
}

export const KATEGORI_IURAN = "Iuran";

/**
 * Sembunyikan Iuran perorangan (Req 20.4): Transaksi ber-`iuranId` digabung menjadi satu baris
 * per Buku_Kas per bulan WIB. Total nominal tetap sama sehingga konsistensi Req 20.5 terjaga.
 */
export function anonimkanIuran(transaksi: readonly Transaksi[]): TransaksiPublik[] {
  const biasa: TransaksiPublik[] = [];
  const agregat = new Map<string, TransaksiPublik>();
  for (const t of transaksi) {
    if (t.dibatalkan) continue;
    if (!t.iuranId) {
      biasa.push({
        id: t.id,
        bukuKasId: t.bukuKasId,
        tanggal: t.tanggal,
        jenis: t.jenis,
        nominal: t.nominal,
        kategori: t.kategori,
        keterangan: t.keterangan,
        kegiatanId: t.kegiatanId ?? null,
        buktiUrl: t.buktiUrl ?? null,
        agregatIuran: false,
      });
      continue;
    }
    const bulan = kunciBulanWIB(t.tanggal);
    const kunci = `${t.bukuKasId}|${t.jenis}|${bulan}`;
    const a = agregat.get(kunci);
    if (a) {
      a.nominal += t.nominal;
      continue;
    }
    agregat.set(kunci, {
      id: `iuran:${t.bukuKasId}:${t.jenis}:${bulan}`,
      bukuKasId: t.bukuKasId,
      tanggal: awalBulanWIB(tahunWIB(t.tanggal), bulanWIB(t.tanggal)),
      jenis: t.jenis,
      nominal: t.nominal,
      kategori: KATEGORI_IURAN,
      keterangan: `Total iuran anggota ${bulan}`,
      kegiatanId: null,
      buktiUrl: null,
      agregatIuran: true,
    });
  }
  return [...biasa, ...agregat.values()].sort((a, b) => a.tanggal.getTime() - b.tanggal.getTime());
}
