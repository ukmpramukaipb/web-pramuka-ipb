/**
 * Service Modul Keuangan (tugas 15.1–15.4, Req 17–19, 21): pencatatan Transaksi, Anggaran dan Pengajuan_Dana,
 * Iuran, dan laporan. Perhitungan murni ada di `lib/domain/keuangan.ts` dan `lib/domain/laporan-keuangan.ts`;
 * berkas ini mengumpulkan data, menegakkan otorisasi, menyimpan perubahan + Log_Audit, dan mengirim notifikasi.
 */
import "server-only";
import { can } from "@/lib/authz/can";
import { authorize } from "@/lib/authz/guard";
import type { Role } from "@/lib/authz/roles";
import type { SessionUser } from "@/lib/authz/types";
import type { BerkasMasuk } from "@/lib/supabase/storage";
import {
  akanNegatif,
  batalkanTransaksi as batalkanDomain,
  cekMelebihiAnggaran,
  hitungSaldo,
  type JenisTransaksi,
  ringkasPeriode,
  type StatusPengajuanDana,
  type Transaksi,
} from "@/lib/domain/keuangan";
import {
  type DokumenLaporan,
  laporanBukuKasKeDokumen,
  laporanKegiatanKeDokumen,
  type LaporanBukuKas,
  type LaporanKegiatan,
  susunLaporanBukuKas,
  susunLaporanKegiatan,
} from "@/lib/domain/laporan-keuangan";
import { awalBulanWIB, kunciBulanWIB, tahunWIB, bulanWIB } from "@/lib/domain/waktu";
import { fmtBulan, fmtRupiah } from "@/lib/format";
import { kirimNotifikasi } from "@/lib/notif";
import {
  anggaranSchema,
  bayarIuranSchema,
  batalTransaksiSchema,
  buktiIuranSchema,
  buktiTransaksiSchema,
  cairkanPengajuanSchema,
  laporanKegiatanQuerySchema,
  laporanQuerySchema,
  nominalIuranSchema,
  pengajuanBaruSchema,
  putusPengajuanSchema,
  transaksiBaruSchema,
  ubahTransaksiSchema,
  verifikasiIuranSchema,
} from "@/lib/validation/keuangan";
import { anggotaRepo } from "../anggota/repo";
import { AksiDitolakError, parseInput, TidakDitemukanError } from "../errors";
import { kegiatanRepo } from "../kegiatan/repo";
import { organisasiRepo } from "../organisasi/repo";
import { hariIni, peranBerlaku } from "../organisasi/types";
import { petaAnggota } from "../rapat/konteks";
import { withTransaction } from "../tx";
import { simpanBukti } from "./berkas";
import { keuanganRepo } from "./repo";
import type { AnggaranRecord, BukuKasRecord, IuranRekaman, PengajuanDanaRecord, TransaksiRecord } from "./types";

export * from "./types";

type Actor = SessionUser;

/* ---------------- Konversi dan pembantu ---------------- */

/** Transaksi disimpan sebagai tanggal WIB; dihitung domain pada tengah hari WIB agar pengelompokan bulan tidak bergeser. */
export function keDomain(t: TransaksiRecord): Transaksi {
  return {
    id: t.id,
    bukuKasId: t.bukuKasId,
    tanggal: new Date(`${t.tanggal}T12:00:00+07:00`),
    jenis: t.jenis,
    nominal: t.nominal,
    kategori: t.kategori,
    keterangan: t.keterangan ?? "",
    kegiatanId: t.kegiatanId,
    buktiUrl: t.buktiPath,
    iuranId: t.iuranId,
    dibatalkan: t.dibatalkan,
    alasanUbah: t.alasanUbah,
  };
}

export interface KonteksKeuangan {
  bukuKas: BukuKasRecord[];
  transaksi: TransaksiRecord[];
  domain: Transaksi[];
}

export async function muatKonteks(): Promise<KonteksKeuangan> {
  const repo = keuanganRepo();
  const [bukuKas, transaksi] = await Promise.all([repo.listBukuKas(), repo.listTransaksi()]);
  return { bukuKas, transaksi, domain: transaksi.map(keDomain) };
}

export function saldoBuku(k: KonteksKeuangan, bukuKasId: string): number {
  const buku = k.bukuKas.find((b) => b.id === bukuKasId);
  return buku ? hitungSaldo(buku.saldoAwal, k.domain, bukuKasId) : 0;
}

async function petaKegiatan() {
  return new Map((await kegiatanRepo().listKegiatan()).map((k) => [k.id, k]));
}

/** Akun yang memegang salah satu Peran pada hari ini (penerima notifikasi). */
export async function userIdsPeran(roles: readonly Role[]): Promise<string[]> {
  const tanggal = hariIni();
  return [...new Set((await organisasiRepo().listPeran()).filter((p) => roles.includes(p.role) && peranBerlaku(p, tanggal)).map((p) => p.userId))];
}

const namaBuku = (k: KonteksKeuangan, id: string) => k.bukuKas.find((b) => b.id === id)?.nama ?? "Buku kas";

function pesanSaldoNegatif(nama: string, saldoSesudah: number): string {
  return `Saldo ${nama} akan menjadi ${fmtRupiah(saldoSesudah)} (negatif). Centang konfirmasi untuk tetap menyimpan.`;
}

/** Transaksi tertaut modul lain (Iuran, Tagihan, pencairan) hanya diubah dari modul asalnya. */
const tidakAktifIuran = (t: TransaksiRecord) => Boolean(t.iuranId || t.tagihanAnggotaId || t.pengajuanDanaId);

/* ---------------- Pembacaan: Transaksi dan Buku_Kas ---------------- */

export interface TransaksiItem {
  id: string;
  tanggal: string;
  jenis: JenisTransaksi;
  nominal: number;
  kategori: string;
  keterangan: string;
  bukuKasId: string;
  bukuKasNama: string;
  kegiatanId: string | null;
  kegiatanNama: string | null;
  buktiStatus: "lengkap" | "belum";
  adaBukti: boolean;
  dibatalkan: boolean;
  alasanUbah: string | null;
  dariIuran: boolean;
  dariTagihan: boolean;
  dariPencairan: boolean;
  /** Transaksi biasa yang belum dibatalkan dan dapat diubah oleh Bendahara. */
  bolehUbah: boolean;
}

export interface FilterTransaksi {
  bulan?: string;
  bukuKasId?: string;
  jenis?: string;
  halaman?: number;
}

export const UKURAN_HALAMAN = 15;

function keItem(t: TransaksiRecord, k: KonteksKeuangan, kegiatan: ReadonlyMap<string, { nama: string }>, bolehKelola: boolean): TransaksiItem {
  return {
    id: t.id,
    tanggal: t.tanggal,
    jenis: t.jenis,
    nominal: t.nominal,
    kategori: t.kategori,
    keterangan: t.keterangan ?? "",
    bukuKasId: t.bukuKasId,
    bukuKasNama: namaBuku(k, t.bukuKasId),
    kegiatanId: t.kegiatanId,
    kegiatanNama: t.kegiatanId ? (kegiatan.get(t.kegiatanId)?.nama ?? null) : null,
    buktiStatus: t.buktiStatus,
    adaBukti: Boolean(t.buktiPath),
    dibatalkan: t.dibatalkan,
    alasanUbah: t.alasanUbah,
    dariIuran: Boolean(t.iuranId),
    dariTagihan: Boolean(t.tagihanAnggotaId),
    dariPencairan: Boolean(t.pengajuanDanaId),
    bolehUbah: bolehKelola && !t.dibatalkan && !tidakAktifIuran(t),
  };
}

/** Halaman Transaksi Bendahara: saldo per Buku_Kas, daftar bertahap, dan tunggakan bukti (Req 17.2, 17.3). */
export async function daftarTransaksi(user: Actor, f: FilterTransaksi = {}) {
  await authorize(user, "keuangan.baca");
  const [k, kegiatan] = await Promise.all([muatKonteks(), petaKegiatan()]);
  const bolehKelola = can(user, "keuangan.kelola");
  const cocok = (t: TransaksiRecord) => (!f.bulan || t.tanggal.slice(0, 7) === f.bulan) && (!f.bukuKasId || t.bukuKasId === f.bukuKasId) && (!f.jenis || t.jenis === f.jenis);
  const semua = k.transaksi.filter(cocok).sort((a, b) => b.tanggal.localeCompare(a.tanggal) || b.createdAt.getTime() - a.createdAt.getTime());
  const halaman = Math.max(1, f.halaman ?? 1);
  const items = semua.slice((halaman - 1) * UKURAN_HALAMAN, halaman * UKURAN_HALAMAN).map((t) => keItem(t, k, kegiatan, bolehKelola));
  const tunggakan = k.transaksi
    .filter((t) => t.jenis === "Pengeluaran" && !t.dibatalkan && t.buktiStatus === "belum")
    .sort((a, b) => a.tanggal.localeCompare(b.tanggal))
    .map((t) => keItem(t, k, kegiatan, bolehKelola));
  const bulan = new Set(k.transaksi.map((t) => t.tanggal.slice(0, 7)));
  return {
    bolehKelola,
    bukuKas: k.bukuKas.map((b) => ({ id: b.id, nama: b.nama, saldo: hitungSaldo(b.saldoAwal, k.domain, b.id) })),
    items,
    total: semua.length,
    halaman,
    tunggakan,
    opsiBulan: [...bulan].sort().reverse().slice(0, 13).map((v) => ({ value: v, label: fmtBulan(`${v}-01`) })),
    opsiKegiatan: [...kegiatan.values()].filter((g) => g.status !== "Dibatalkan").map((g) => ({ id: g.id, nama: g.nama })),
  };
}

/** Ringkasan Buku_Kas (saldo awal, total, saldo) dan mutasi terbaru per buku. */
export async function ringkasanBukuKas(user: Actor, now = new Date()) {
  await authorize(user, "keuangan.baca");
  const [k, kegiatan] = await Promise.all([muatKonteks(), petaKegiatan()]);
  const bulanIni = { mulai: awalBulanWIB(tahunWIB(now), bulanWIB(now)), selesai: awalBulanWIB(tahunWIB(now), bulanWIB(now) + 1) };
  const bolehKelola = can(user, "keuangan.kelola");
  return {
    bukuKas: k.bukuKas.map((b) => {
      const aktif = k.domain.filter((t) => !t.dibatalkan && t.bukuKasId === b.id);
      const pemasukan = aktif.filter((t) => t.jenis === "Pemasukan").reduce((s, t) => s + t.nominal, 0);
      const pengeluaran = aktif.filter((t) => t.jenis === "Pengeluaran").reduce((s, t) => s + t.nominal, 0);
      const bulan = ringkasPeriode(b.saldoAwal, k.domain, bulanIni, b.id);
      const terbaru = k.transaksi
        .filter((t) => t.bukuKasId === b.id && !t.dibatalkan)
        .sort((x, y) => y.tanggal.localeCompare(x.tanggal) || y.createdAt.getTime() - x.createdAt.getTime())
        .slice(0, 5)
        .map((t) => keItem(t, k, kegiatan, bolehKelola));
      return { id: b.id, nama: b.nama, saldoAwal: b.saldoAwal, pemasukan, pengeluaran, saldo: hitungSaldo(b.saldoAwal, k.domain, b.id), bulanIni: bulan, terbaru };
    }),
    labelBulan: fmtBulan(`${kunciBulanWIB(now)}-01`),
  };
}

/** Opsi formulir Transaksi: Buku_Kas dan Kegiatan. */
export async function opsiFormTransaksi(user: Actor) {
  await authorize(user, "keuangan.baca");
  const [bukuKas, kegiatan] = await Promise.all([keuanganRepo().listBukuKas(), kegiatanRepo().listKegiatan()]);
  return {
    bolehKelola: can(user, "keuangan.kelola"),
    bukuKas: bukuKas.map((b) => ({ id: b.id, nama: b.nama })),
    kegiatan: kegiatan.filter((g) => g.status !== "Dibatalkan").map((g) => ({ id: g.id, nama: g.nama })),
  };
}

/* ---------------- Tulis: Transaksi (Req 17) ---------------- */

/** Simpan Transaksi; Pengeluaran tanpa bukti ditandai "Bukti belum lengkap" (Req 17.2); saldo negatif perlu konfirmasi (Req 17.5). */
export async function catatTransaksi(user: Actor, input: unknown, bukti: BerkasMasuk | null = null) {
  await authorize(user, "keuangan.kelola");
  const v = parseInput(transaksiBaruSchema, input);
  const k = await muatKonteks();
  const buku = k.bukuKas.find((b) => b.id === v.bukuKasId);
  if (!buku) throw new AksiDitolakError("Buku kas tidak ditemukan.", "bukuKasId");
  if (v.kegiatanId && !(await kegiatanRepo().getKegiatan(v.kegiatanId))) throw new AksiDitolakError("Kegiatan tidak ditemukan.", "kegiatanId");
  const saldo = saldoBuku(k, buku.id);
  if (akanNegatif(saldo, v.jenis, v.nominal) && !v.konfirmasiNegatif) throw new AksiDitolakError(pesanSaldoNegatif(buku.nama, saldo - v.nominal), "konfirmasiNegatif");
  const buktiPath = await simpanBukti(bukti, ["transaksi", buku.id]);
  return withTransaction(async (u) => {
    const rec = await keuanganRepo(u.db).insertTransaksi({
      bukuKasId: buku.id,
      tanggal: v.tanggal,
      jenis: v.jenis,
      nominal: v.nominal,
      kategori: v.kategori,
      keterangan: v.keterangan,
      kegiatanId: v.kegiatanId,
      pengajuanDanaId: null,
      iuranId: null,
      buktiPath,
      buktiStatus: v.jenis === "Pengeluaran" && !buktiPath ? "belum" : "lengkap",
      dibatalkan: false,
      alasanUbah: null,
      dicatatOleh: user.id,
    });
    await u.audit({ pelakuId: user.id, aksi: "transaksi_dicatat", entitas: "transaksi", entitasId: rec.id, sesudah: { ...rec, saldoSebelum: saldo, melewatiSaldoNegatif: akanNegatif(saldo, v.jenis, v.nominal) } });
    return rec;
  });
}

const bagianUbah = (t: TransaksiRecord) => ({ tanggal: t.tanggal, nominal: t.nominal, kategori: t.kategori, keterangan: t.keterangan, kegiatanId: t.kegiatanId, alasanUbah: t.alasanUbah });

async function muatTransaksi(id: string): Promise<TransaksiRecord> {
  const t = await keuanganRepo().getTransaksi(id);
  if (!t) throw new TidakDitemukanError("Transaksi tidak ditemukan.");
  return t;
}

/** Ubah Transaksi: alasan wajib; nilai sebelum dan sesudah masuk Log_Audit (Req 17.4). */
export async function ubahTransaksi(user: Actor, input: unknown) {
  await authorize(user, "keuangan.kelola");
  const v = parseInput(ubahTransaksiSchema, input);
  const sebelum = await muatTransaksi(v.id);
  if (sebelum.dibatalkan) throw new AksiDitolakError("Transaksi yang sudah dibatalkan tidak dapat diubah.");
  if (tidakAktifIuran(sebelum)) throw new AksiDitolakError("Transaksi ini tertaut ke Iuran, Tagihan, atau Pengajuan Dana, sehingga tidak dapat diubah langsung. Batalkan dari modul asalnya.");
  if (v.kegiatanId && !(await kegiatanRepo().getKegiatan(v.kegiatanId))) throw new AksiDitolakError("Kegiatan tidak ditemukan.", "kegiatanId");
  const k = await muatKonteks();
  const saldo = saldoBuku(k, sebelum.bukuKasId);
  const efek = (jenis: JenisTransaksi, n: number) => (jenis === "Pemasukan" ? n : -n);
  const saldoSesudah = saldo - efek(sebelum.jenis, sebelum.nominal) + efek(sebelum.jenis, v.nominal);
  if (sebelum.jenis === "Pengeluaran" && saldoSesudah < 0 && saldoSesudah < saldo && !v.konfirmasiNegatif) {
    throw new AksiDitolakError(pesanSaldoNegatif(namaBuku(k, sebelum.bukuKasId), saldoSesudah), "konfirmasiNegatif");
  }
  const patch = { tanggal: v.tanggal, nominal: v.nominal, kategori: v.kategori, keterangan: v.keterangan, kegiatanId: v.kegiatanId, alasanUbah: v.alasan };
  await withTransaction(async (u) => {
    await keuanganRepo(u.db).updateTransaksi(v.id, patch);
    await u.audit({ pelakuId: user.id, aksi: "transaksi_diubah", entitas: "transaksi", entitasId: v.id, sebelum: bagianUbah(sebelum), sesudah: patch });
  });
}

/** Batalkan Transaksi: alasan wajib; saldo kembali seperti sebelum disimpan (Req 17.6). */
export async function batalkanTransaksi(user: Actor, input: unknown) {
  await authorize(user, "keuangan.kelola");
  const v = parseInput(batalTransaksiSchema, input);
  const sebelum = await muatTransaksi(v.id);
  if (tidakAktifIuran(sebelum)) throw new AksiDitolakError("Transaksi ini tertaut ke Iuran, Tagihan, atau Pengajuan Dana, sehingga tidak dapat dibatalkan langsung.");
  const { domain } = await muatKonteks();
  const hasil = batalkanDomain(domain, v.id, v.alasan); // melempar bila sudah dibatalkan
  const sesudah = hasil.find((t) => t.id === v.id)!;
  await withTransaction(async (u) => {
    await keuanganRepo(u.db).updateTransaksi(v.id, { dibatalkan: true, alasanUbah: sesudah.alasanUbah ?? v.alasan });
    await u.audit({ pelakuId: user.id, aksi: "transaksi_dibatalkan", entitas: "transaksi", entitasId: v.id, sebelum: { ...bagianUbah(sebelum), dibatalkan: false }, sesudah: { dibatalkan: true, alasanUbah: sesudah.alasanUbah } });
  });
}

/** Lampirkan bukti pada Transaksi yang bukti belum lengkap (daftar tunggakan bukti, Req 17.2, 17.7). */
export async function lampirkanBukti(user: Actor, input: unknown, bukti: BerkasMasuk | null) {
  await authorize(user, "keuangan.kelola");
  const v = parseInput(buktiTransaksiSchema, input);
  const t = await muatTransaksi(v.id);
  if (t.dibatalkan) throw new AksiDitolakError("Transaksi ini sudah dibatalkan.");
  if (!bukti || bukti.size === 0) throw new AksiDitolakError("Pilih berkas bukti (JPG, PNG, atau PDF, maksimal 5 MB).", "bukti");
  const path = await simpanBukti(bukti, ["transaksi", t.bukuKasId]);
  await withTransaction(async (u) => {
    await keuanganRepo(u.db).updateTransaksi(t.id, { buktiPath: path, buktiStatus: "lengkap" });
    await u.audit({ pelakuId: user.id, aksi: "bukti_transaksi_dilampirkan", entitas: "transaksi", entitasId: t.id, sebelum: { buktiStatus: t.buktiStatus, adaBukti: Boolean(t.buktiPath) }, sesudah: { buktiStatus: "lengkap", adaBukti: true } });
  });
}

/* ---------------- Anggaran dan realisasi per Kegiatan (Req 18.5, 18.6) ---------------- */

export interface RekapKegiatan {
  kegiatanId: string;
  nama: string;
  status: string;
  anggaran: number | null;
  totalDisetujui: number;
  dicairkan: number;
  realisasi: number;
  selisih: number | null;
  melebihiAnggaran: boolean;
}

export function susunRekapKegiatan(
  kegiatan: readonly { id: string; nama: string; status: string }[],
  anggaran: readonly AnggaranRecord[],
  pengajuan: readonly PengajuanDanaRecord[],
  transaksi: readonly TransaksiRecord[],
): RekapKegiatan[] {
  return kegiatan
    .map((g) => {
      const a = anggaran.find((x) => x.kegiatanId === g.id)?.nominal ?? null;
      const p = pengajuan.filter((x) => x.kegiatanId === g.id);
      const realisasi = transaksi.filter((t) => t.kegiatanId === g.id && t.jenis === "Pengeluaran" && !t.dibatalkan).reduce((s, t) => s + t.nominal, 0);
      const cek = cekMelebihiAnggaran(a ?? 0, p);
      return {
        kegiatanId: g.id,
        nama: g.nama,
        status: g.status,
        anggaran: a,
        totalDisetujui: cek.totalDisetujui,
        dicairkan: p.filter((x) => x.status === "Dicairkan").reduce((s, x) => s + x.total, 0),
        realisasi,
        selisih: a === null ? null : a - realisasi,
        melebihiAnggaran: a !== null && cek.melebihi,
      };
    })
    .filter((r) => r.anggaran !== null || r.totalDisetujui > 0 || r.realisasi > 0);
}

/** Tabel per Kegiatan: Anggaran, dicairkan, realisasi, selisih, dan label "Melebihi anggaran". Dipakai halaman Anggaran dan dasbor Ketua. */
export async function rekapAnggaranKegiatan(user: Actor) {
  await authorize(user, "keuangan.baca");
  const repo = keuanganRepo();
  const [kegiatan, anggaran, pengajuan, transaksi] = await Promise.all([kegiatanRepo().listKegiatan(), repo.listAnggaran(), repo.listPengajuan(), repo.listTransaksi()]);
  const rekap = susunRekapKegiatan(kegiatan, anggaran, pengajuan, transaksi);
  return {
    bolehKelola: can(user, "keuangan.kelola"),
    rekap,
    kegiatan: kegiatan.filter((g) => g.status !== "Dibatalkan").map((g) => ({ id: g.id, nama: g.nama, anggaran: anggaran.find((a) => a.kegiatanId === g.id)?.nominal ?? null })),
  };
}

export async function tetapkanAnggaran(user: Actor, input: unknown) {
  await authorize(user, "keuangan.kelola");
  const v = parseInput(anggaranSchema, input);
  const g = await kegiatanRepo().getKegiatan(v.kegiatanId);
  if (!g) throw new AksiDitolakError("Kegiatan tidak ditemukan.", "kegiatanId");
  const sebelum = (await keuanganRepo().listAnggaran()).find((a) => a.kegiatanId === g.id)?.nominal ?? null;
  await withTransaction(async (u) => {
    await keuanganRepo(u.db).setAnggaranKegiatan(g.id, v.nominal);
    await u.audit({ pelakuId: user.id, aksi: "anggaran_ditetapkan", entitas: "anggaran", entitasId: g.id, sebelum: { nominal: sebelum }, sesudah: { nominal: v.nominal } });
  });
}

/* ---------------- Pengajuan_Dana (Req 18.1–18.4) ---------------- */

export interface PengajuanItem {
  id: string;
  kegiatanId: string | null;
  kegiatanNama: string | null;
  pengaju: string;
  posBiaya: { pos: string; nominal: number }[];
  total: number;
  tanggalDibutuhkan: string;
  status: StatusPengajuanDana;
  disetujuiBendahara: string | null;
  disetujuiKetua: string | null;
  alasanTolak: string | null;
  dibuat: string;
  melebihiAnggaran: boolean;
  bolehSetujui: boolean;
  bolehTolak: boolean;
  bolehCairkan: boolean;
}

async function namaAkun(ids: readonly (string | null)[]): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const org = organisasiRepo();
  for (const id of new Set(ids.filter((x): x is string => Boolean(x)))) {
    const a = await org.getAkun(id);
    if (a) out.set(id, a.nama);
  }
  return out;
}

/** Slot persetujuan yang dapat diisi `user` pada pengajuan ini, atau null. Dua slot wajib diisi dua orang berbeda. */
function slotSetuju(user: Actor, p: PengajuanDanaRecord): "bendahara" | "ketua" | null {
  if (p.status !== "Diajukan") return null;
  if (p.disetujuiBendaharaOleh === user.id || p.disetujuiKetuaOleh === user.id) return null;
  if (user.roles.includes("Bendahara") && !p.disetujuiBendaharaOleh) return "bendahara";
  if (user.roles.includes("Ketua_DR") && !p.disetujuiKetuaOleh) return "ketua";
  return null;
}

async function perkayaPengajuan(user: Actor, daftar: readonly PengajuanDanaRecord[]): Promise<PengajuanItem[]> {
  const [kegiatan, nama, anggaran] = await Promise.all([petaKegiatan(), namaAkun(daftar.flatMap((p) => [p.diajukanOleh, p.disetujuiBendaharaOleh, p.disetujuiKetuaOleh])), keuanganRepo().listAnggaran()]);
  const semua = await keuanganRepo().listPengajuan();
  const kelola = can(user, "keuangan.kelola");
  const bisaPutus = can(user, "dana.setujui");
  return daftar.map((p) => {
    const a = p.kegiatanId ? (anggaran.find((x) => x.kegiatanId === p.kegiatanId)?.nominal ?? null) : null;
    const cek = cekMelebihiAnggaran(a ?? 0, semua.filter((x) => x.kegiatanId === p.kegiatanId));
    return {
      id: p.id,
      kegiatanId: p.kegiatanId,
      kegiatanNama: p.kegiatanId ? (kegiatan.get(p.kegiatanId)?.nama ?? null) : null,
      pengaju: nama.get(p.diajukanOleh) ?? "Pengaju",
      posBiaya: p.posBiaya,
      total: p.total,
      tanggalDibutuhkan: p.tanggalDibutuhkan,
      status: p.status,
      disetujuiBendahara: p.disetujuiBendaharaOleh ? (nama.get(p.disetujuiBendaharaOleh) ?? "Bendahara") : null,
      disetujuiKetua: p.disetujuiKetuaOleh ? (nama.get(p.disetujuiKetuaOleh) ?? "Ketua DR") : null,
      alasanTolak: p.alasanTolak,
      dibuat: p.createdAt.toISOString(),
      melebihiAnggaran: a !== null && cek.melebihi,
      bolehSetujui: bisaPutus && slotSetuju(user, p) !== null,
      bolehTolak: bisaPutus && p.status === "Diajukan",
      bolehCairkan: kelola && p.status === "Disetujui",
    };
  });
}

/** Seluruh Pengajuan_Dana untuk Bendahara, Ketua_DR, dan Pembina (baca). */
export async function daftarPengajuan(user: Actor) {
  await authorize(user, "keuangan.baca");
  const [daftar, bukuKas] = await Promise.all([keuanganRepo().listPengajuan(), keuanganRepo().listBukuKas()]);
  return { items: await perkayaPengajuan(user, daftar), bukuKas: bukuKas.map((b) => ({ id: b.id, nama: b.nama })) };
}

/** Pengajuan milik pengaju (Kepala_Bidang atau Ketua_Reka_Kerja) beserta Kegiatan yang boleh diajukan. */
export async function pengajuanSaya(user: Actor) {
  await authorize(user, "dana.ajukan");
  const [daftar, kegiatan] = await Promise.all([keuanganRepo().listPengajuan(), kegiatanRepo().listKegiatan()]);
  const boleh = kegiatan.filter((g) => g.status !== "Dibatalkan" && can(user, "dana.ajukan", { bidangId: g.bidangId, kegiatanId: g.id }));
  return { items: await perkayaPengajuan(user, daftar.filter((p) => p.diajukanOleh === user.id)), kegiatanBoleh: boleh.map((g) => ({ id: g.id, nama: g.nama })) };
}

/** Kirim Pengajuan_Dana; Bendahara dan Ketua_DR diberi tahu (Req 18.1, 18.2). Total dihitung dari rincian pos. */
export async function ajukanDana(user: Actor, input: unknown, now = new Date()) {
  const v = parseInput(pengajuanBaruSchema, input);
  const g = await kegiatanRepo().getKegiatan(v.kegiatanId);
  if (!g) throw new AksiDitolakError("Kegiatan tidak ditemukan.", "kegiatanId");
  await authorize(user, "dana.ajukan", { bidangId: g.bidangId, kegiatanId: g.id });
  if (g.status === "Dibatalkan" || g.status === "Selesai") throw new AksiDitolakError("Pengajuan dana hanya untuk Kegiatan yang belum selesai atau dibatalkan.", "kegiatanId");
  const total = v.posBiaya.reduce((s, p) => s + p.nominal, 0);
  if (!Number.isSafeInteger(total)) throw new AksiDitolakError("Total pengajuan terlalu besar.", "posBiaya");
  return withTransaction(async (u) => {
    const rec = await keuanganRepo(u.db).insertPengajuan({ kegiatanId: g.id, bidangId: g.bidangId, diajukanOleh: user.id, posBiaya: v.posBiaya, total, tanggalDibutuhkan: v.tanggalDibutuhkan });
    await u.audit({ pelakuId: user.id, aksi: "pengajuan_dana_dikirim", entitas: "pengajuan_dana", entitasId: rec.id, sesudah: rec });
    await kirimNotifikasi(
      { userIds: await userIdsPeran(["Bendahara", "Ketua_DR"]), kategori: "keuangan", judul: `Pengajuan dana: ${g.nama}`, isi: `${user.nama} mengajukan ${fmtRupiah(total)}, dibutuhkan ${v.tanggalDibutuhkan}.`, tautan: "/pengurus/keuangan/pengajuan-dana" },
      { db: u.db, now },
    );
    return rec;
  });
}

/** Setujui (butuh Bendahara dan Ketua_DR, dua orang berbeda) atau tolak dengan alasan (Req 18.3, 18.4). */
export async function putusPengajuan(user: Actor, input: unknown, now = new Date()) {
  await authorize(user, "dana.setujui");
  const v = parseInput(putusPengajuanSchema, input);
  const p = await keuanganRepo().getPengajuan(v.id);
  if (!p) throw new TidakDitemukanError("Pengajuan dana tidak ditemukan.");
  if (p.status !== "Diajukan") throw new AksiDitolakError("Pengajuan ini sudah diputuskan.");
  const g = p.kegiatanId ? await kegiatanRepo().getKegiatan(p.kegiatanId) : null;
  const judulKegiatan = g?.nama ?? "kegiatan";

  if (v.keputusan === "tolak") {
    await withTransaction(async (u) => {
      await keuanganRepo(u.db).updatePengajuan(p.id, { status: "Ditolak", alasanTolak: v.alasanTolak });
      await u.audit({ pelakuId: user.id, aksi: "pengajuan_dana_ditolak", entitas: "pengajuan_dana", entitasId: p.id, sebelum: { status: p.status }, sesudah: { status: "Ditolak", alasanTolak: v.alasanTolak, oleh: user.id } });
      await kirimNotifikasi({ userIds: [p.diajukanOleh], kategori: "keuangan", judul: `Pengajuan dana ditolak: ${judulKegiatan}`, isi: v.alasanTolak, tautan: "/anggota/pengajuan-dana" }, { db: u.db, now });
    });
    return { status: "Ditolak" as const };
  }

  const slot = slotSetuju(user, p);
  if (!slot) {
    const sama = p.disetujuiBendaharaOleh === user.id || p.disetujuiKetuaOleh === user.id;
    throw new AksiDitolakError(sama ? "Persetujuan ganda harus dari dua orang berbeda; Anda sudah menyetujui pengajuan ini." : "Peran Anda sudah tidak diperlukan untuk pengajuan ini.");
  }
  const patch = slot === "bendahara" ? { disetujuiBendaharaOleh: user.id } : { disetujuiKetuaOleh: user.id };
  const lengkap = (slot === "bendahara" ? true : Boolean(p.disetujuiBendaharaOleh)) && (slot === "ketua" ? true : Boolean(p.disetujuiKetuaOleh));
  const status: StatusPengajuanDana = lengkap ? "Disetujui" : "Diajukan";
  await withTransaction(async (u) => {
    await keuanganRepo(u.db).updatePengajuan(p.id, { ...patch, status });
    await u.audit({
      pelakuId: user.id,
      aksi: lengkap ? "pengajuan_dana_disetujui" : "pengajuan_dana_disetujui_sebagian",
      entitas: "pengajuan_dana",
      entitasId: p.id,
      sebelum: { status: p.status, disetujuiBendaharaOleh: p.disetujuiBendaharaOleh, disetujuiKetuaOleh: p.disetujuiKetuaOleh },
      sesudah: { status, ...patch },
    });
    if (lengkap) {
      await kirimNotifikasi({ userIds: [p.diajukanOleh], kategori: "keuangan", judul: `Pengajuan dana disetujui: ${judulKegiatan}`, isi: `${fmtRupiah(p.total)} menunggu pencairan oleh Bendahara.`, tautan: "/anggota/pengajuan-dana" }, { db: u.db, now });
      await kirimNotifikasi({ userIds: await userIdsPeran(["Bendahara"]), kategori: "keuangan", judul: `Siap dicairkan: ${judulKegiatan}`, isi: `${fmtRupiah(p.total)} disetujui Bendahara dan Ketua DR.`, tautan: "/pengurus/keuangan/pengajuan-dana" }, { db: u.db, now });
    }
  });
  return { status };
}

/** Cairkan pengajuan yang Disetujui sebagai Pengeluaran tertaut (Req 18.3). */
export async function cairkanPengajuan(user: Actor, input: unknown, bukti: BerkasMasuk | null = null, now = new Date()) {
  await authorize(user, "keuangan.kelola");
  const v = parseInput(cairkanPengajuanSchema, input);
  const p = await keuanganRepo().getPengajuan(v.id);
  if (!p) throw new TidakDitemukanError("Pengajuan dana tidak ditemukan.");
  if (p.status !== "Disetujui") throw new AksiDitolakError(p.status === "Dicairkan" ? "Pengajuan ini sudah dicairkan." : "Hanya pengajuan yang sudah disetujui Bendahara dan Ketua DR yang dapat dicairkan.");
  const k = await muatKonteks();
  const buku = k.bukuKas.find((b) => b.id === v.bukuKasId);
  if (!buku) throw new AksiDitolakError("Buku kas tidak ditemukan.", "bukuKasId");
  const saldo = saldoBuku(k, buku.id);
  if (akanNegatif(saldo, "Pengeluaran", p.total) && !v.konfirmasiNegatif) throw new AksiDitolakError(pesanSaldoNegatif(buku.nama, saldo - p.total), "konfirmasiNegatif");
  const g = p.kegiatanId ? await kegiatanRepo().getKegiatan(p.kegiatanId) : null;
  const buktiPath = await simpanBukti(bukti, ["transaksi", buku.id]);
  return withTransaction(async (u) => {
    const repo = keuanganRepo(u.db);
    const trx = await repo.insertTransaksi({
      bukuKasId: buku.id,
      tanggal: v.tanggal,
      jenis: "Pengeluaran",
      nominal: p.total,
      kategori: "Pencairan Dana",
      keterangan: `Pencairan pengajuan dana ${g?.nama ?? "kegiatan"}`,
      kegiatanId: p.kegiatanId,
      pengajuanDanaId: p.id,
      iuranId: null,
      buktiPath,
      buktiStatus: buktiPath ? "lengkap" : "belum",
      dibatalkan: false,
      alasanUbah: null,
      dicatatOleh: user.id,
    });
    await repo.updatePengajuan(p.id, { status: "Dicairkan" });
    await u.audit({ pelakuId: user.id, aksi: "pengajuan_dana_dicairkan", entitas: "pengajuan_dana", entitasId: p.id, sebelum: { status: p.status }, sesudah: { status: "Dicairkan", transaksiId: trx.id, bukuKasId: buku.id, nominal: p.total } });
    await kirimNotifikasi({ userIds: [p.diajukanOleh], kategori: "keuangan", judul: `Dana dicairkan: ${g?.nama ?? "kegiatan"}`, isi: `${fmtRupiah(p.total)} dari ${buku.nama}.`, tautan: "/anggota/pengajuan-dana" }, { db: u.db, now });
    return trx;
  });
}

/* ---------------- Iuran (Req 19) ---------------- */

export interface IuranItem {
  id: string;
  anggotaId: string;
  nama: string;
  bulan: string;
  nominal: number;
  status: IuranRekaman["status"];
  adaBukti: boolean;
}

/** Awal bulan WIB `YYYY-MM-01` untuk `now`. */
export function bulanTagihan(now: Date): string {
  return `${kunciBulanWIB(now)}-01`;
}

/** Halaman Iuran Bendahara: tagihan satu bulan beserta ringkasan dan nominal bulanan. */
export async function daftarIuran(user: Actor, bulanDipilih?: string, now = new Date()) {
  await authorize(user, "keuangan.baca");
  const repo = keuanganRepo();
  const [semua, nominal, anggota] = await Promise.all([repo.listIuran(), repo.nominalIuran(), petaAnggota()]);
  const bulanSet = new Set(semua.map((i) => i.bulan));
  bulanSet.add(bulanTagihan(now));
  const opsiBulan = [...bulanSet].sort().reverse().slice(0, 12);
  const bulan = bulanDipilih && bulanSet.has(bulanDipilih) ? bulanDipilih : bulanTagihan(now);
  const rows = semua
    .filter((i) => i.bulan === bulan)
    .map<IuranItem>((i) => ({ id: i.id, anggotaId: i.anggotaId, nama: anggota.get(i.anggotaId)?.nama ?? "Anggota", bulan: i.bulan, nominal: i.nominal, status: i.status, adaBukti: Boolean(i.buktiPath) }))
    .sort((a, b) => a.nama.localeCompare(b.nama, "id"));
  const jumlah = (s: IuranRekaman["status"]) => rows.filter((r) => r.status === s);
  const total = (xs: readonly IuranItem[]) => xs.reduce((n, r) => n + r.nominal, 0);
  return {
    bolehKelola: can(user, "keuangan.kelola"),
    nominal,
    bulan,
    opsiBulan: opsiBulan.map((b) => ({ value: b, label: fmtBulan(b) })),
    rows,
    ringkasan: {
      lunas: { jumlah: jumlah("Lunas").length, total: total(jumlah("Lunas")) },
      menunggu: { jumlah: jumlah("Menunggu Verifikasi").length, total: total(jumlah("Menunggu Verifikasi")) },
      belum: { jumlah: jumlah("Belum Lunas").length, total: total(jumlah("Belum Lunas")) },
    },
  };
}

/** Halaman Iuran Saya: status 12 bulan terakhir dan total tunggakan (Req 19.4). */
export async function iuranSaya(user: Actor) {
  await authorize(user, "iuran.diri", { anggotaId: user.anggotaId });
  if (!user.anggotaId) return { punyaProfil: false as const, items: [] as IuranItem[], tunggakan: 0, bulanTunggak: 0, menunggu: 0, nominal: 0 };
  const repo = keuanganRepo();
  const [mine, nominal] = await Promise.all([repo.listIuran({ anggotaId: user.anggotaId }), repo.nominalIuran()]);
  const items = mine
    .sort((a, b) => b.bulan.localeCompare(a.bulan))
    .slice(0, 12)
    .map<IuranItem>((i) => ({ id: i.id, anggotaId: i.anggotaId, nama: user.nama, bulan: i.bulan, nominal: i.nominal, status: i.status, adaBukti: Boolean(i.buktiPath) }));
  const belum = items.filter((i) => i.status === "Belum Lunas");
  return {
    punyaProfil: true as const,
    items,
    tunggakan: belum.reduce((n, i) => n + i.nominal, 0),
    bulanTunggak: belum.length,
    menunggu: items.filter((i) => i.status === "Menunggu Verifikasi").length,
    nominal,
  };
}

/** Tetapkan nominal Iuran bulanan; berlaku untuk tagihan berikutnya. Minimal Rp1.000 (Req 19.1). */
export async function tetapkanNominalIuran(user: Actor, input: unknown) {
  await authorize(user, "keuangan.kelola");
  const v = parseInput(nominalIuranSchema, input);
  const sebelum = await keuanganRepo().nominalIuran();
  await withTransaction(async (u) => {
    await keuanganRepo(u.db).setNominalIuran(v.nominal, user.id);
    await u.audit({ pelakuId: user.id, aksi: "nominal_iuran_ditetapkan", entitas: "pengaturan_sistem", entitasId: "nominal_iuran", sebelum: { nominal: sebelum }, sesudah: { nominal: v.nominal } });
  });
}

async function userIdAnggota(anggotaId: string): Promise<string[]> {
  const a = await anggotaRepo().get(anggotaId);
  return a?.userId ? [a.userId] : [];
}

/** Tandai Iuran Lunas dan buat Pemasukan Kas Induk bertaut; idempoten (Iuran Lunas tidak diproses ulang). */
async function lunasiIuran(user: Actor, iuran: IuranRekaman, now: Date) {
  const repo = keuanganRepo();
  const kasInduk = (await repo.listBukuKas()).find((b) => b.nama === "Kas Induk");
  if (!kasInduk) throw new AksiDitolakError("Buku kas Kas Induk belum tersedia. Jalankan seed data.");
  const penerima = await userIdAnggota(iuran.anggotaId);
  const trx = await withTransaction(async (u) => {
    const r = keuanganRepo(u.db);
    const t = await r.insertTransaksi({
      bukuKasId: kasInduk.id,
      tanggal: hariIni(now),
      jenis: "Pemasukan",
      nominal: iuran.nominal,
      kategori: "Iuran",
      keterangan: "Pembayaran iuran bulanan",
      kegiatanId: null,
      pengajuanDanaId: null,
      iuranId: iuran.id,
      buktiPath: iuran.buktiPath,
      buktiStatus: "lengkap",
      dibatalkan: false,
      alasanUbah: null,
      dicatatOleh: user.id,
    });
    await r.updateIuran(iuran.id, { status: "Lunas", transaksiId: t.id, diverifikasiPada: now });
    await u.audit({ pelakuId: user.id, aksi: "iuran_dilunasi", entitas: "iuran", entitasId: iuran.id, sebelum: { status: iuran.status }, sesudah: { status: "Lunas", transaksiId: t.id, nominal: iuran.nominal, bulan: iuran.bulan } });
    await kirimNotifikasi({ userIds: penerima, kategori: "keuangan", judul: `Iuran ${fmtBulan(iuran.bulan)} lunas`, isi: `Pembayaran ${fmtRupiah(iuran.nominal)} sudah dicatat Bendahara.`, tautan: "/anggota/iuran" }, { db: u.db, now });
    return t;
  });
  return trx;
}

async function muatIuran(id: string): Promise<IuranRekaman> {
  const i = await keuanganRepo().getIuran(id);
  if (!i) throw new TidakDitemukanError("Tagihan iuran tidak ditemukan.");
  return i;
}

/** Bendahara mencatat pembayaran Iuran satu Anggota (Req 19.3). */
export async function catatBayarIuran(user: Actor, input: unknown, now = new Date()) {
  await authorize(user, "keuangan.kelola");
  const v = parseInput(bayarIuranSchema, input);
  const iuran = await muatIuran(v.id);
  if (iuran.status === "Lunas") throw new AksiDitolakError("Iuran ini sudah lunas.");
  return lunasiIuran(user, iuran, now);
}

/** Bendahara memverifikasi bukti transfer: terima → Lunas + Pemasukan; tolak → kembali Belum Lunas dengan alasan (Req 19.5). */
export async function verifikasiIuran(user: Actor, input: unknown, now = new Date()) {
  await authorize(user, "keuangan.kelola");
  const v = parseInput(verifikasiIuranSchema, input);
  const iuran = await muatIuran(v.id);
  if (iuran.status !== "Menunggu Verifikasi") throw new AksiDitolakError("Hanya iuran yang menunggu verifikasi yang dapat diverifikasi.");
  if (v.keputusan === "terima") {
    await lunasiIuran(user, iuran, now);
    return { status: "Lunas" as const };
  }
  const penerima = await userIdAnggota(iuran.anggotaId);
  await withTransaction(async (u) => {
    await keuanganRepo(u.db).updateIuran(iuran.id, { status: "Belum Lunas", buktiPath: null });
    await u.audit({ pelakuId: user.id, aksi: "bukti_iuran_ditolak", entitas: "iuran", entitasId: iuran.id, sebelum: { status: iuran.status }, sesudah: { status: "Belum Lunas", alasanTolak: v.alasanTolak } });
    await kirimNotifikasi({ userIds: penerima, kategori: "keuangan", judul: `Bukti iuran ${fmtBulan(iuran.bulan)} ditolak`, isi: v.alasanTolak, tautan: "/anggota/iuran" }, { db: u.db, now });
  });
  return { status: "Belum Lunas" as const };
}

/** Anggota mengunggah bukti transfer Iuran miliknya → Menunggu Verifikasi (Req 19.5). */
export async function unggahBuktiIuran(user: Actor, input: unknown, bukti: BerkasMasuk | null, now = new Date()) {
  const v = parseInput(buktiIuranSchema, input);
  const iuran = await muatIuran(v.id);
  await authorize(user, "iuran.diri", { anggotaId: iuran.anggotaId });
  if (iuran.status === "Lunas") throw new AksiDitolakError("Iuran ini sudah lunas.");
  if (!bukti || bukti.size === 0) throw new AksiDitolakError("Pilih berkas bukti transfer (JPG, PNG, atau PDF, maksimal 5 MB).", "bukti");
  const path = await simpanBukti(bukti, ["iuran", iuran.anggotaId]);
  await withTransaction(async (u) => {
    await keuanganRepo(u.db).updateIuran(iuran.id, { status: "Menunggu Verifikasi", buktiPath: path });
    await u.audit({ pelakuId: user.id, aksi: "bukti_iuran_diunggah", entitas: "iuran", entitasId: iuran.id, sebelum: { status: iuran.status }, sesudah: { status: "Menunggu Verifikasi", bulan: iuran.bulan } });
    await kirimNotifikasi({ userIds: await userIdsPeran(["Bendahara"]), kategori: "keuangan", judul: "Bukti iuran menunggu verifikasi", isi: `${user.nama} mengunggah bukti iuran ${fmtBulan(iuran.bulan)}.`, tautan: "/pengurus/keuangan/iuran" }, { db: u.db, now });
  });
}

/* ---------------- Laporan (Req 21) ---------------- */

export interface HasilLaporan<L, D> {
  model: L;
  dokumen: D;
}

async function sumberLaporan(user: Actor) {
  await authorize(user, "keuangan.baca");
  return muatKonteks();
}

/** Laporan rentang tanggal + Buku_Kas: saldo awal, rincian per kategori, saldo akhir (Req 21.1). */
export async function laporanKeuangan(user: Actor, input: unknown, now = new Date()): Promise<HasilLaporan<LaporanBukuKas, DokumenLaporan>> {
  const v = parseInput(laporanQuerySchema, input);
  const k = await sumberLaporan(user);
  const buku = v.buku ? k.bukuKas.find((b) => b.id === v.buku) : null;
  if (v.buku && !buku) throw new AksiDitolakError("Buku kas tidak ditemukan.", "buku");
  const model = susunLaporanBukuKas({
    transaksi: k.domain,
    saldoAwalBuku: buku ? buku.saldoAwal : k.bukuKas.reduce((s, b) => s + b.saldoAwal, 0),
    dari: v.dari,
    sampai: v.sampai,
    bukuKasId: buku?.id,
    bukuKasLabel: buku ? buku.nama : "Semua buku kas",
  });
  return { model, dokumen: laporanBukuKasKeDokumen(model, hariIni(now)) };
}

/** Laporan keuangan satu Kegiatan untuk lampiran LPJ: anggaran, realisasi, dan daftar bukti (Req 21.3). */
export async function laporanKegiatan(user: Actor, input: unknown, now = new Date()): Promise<HasilLaporan<LaporanKegiatan, DokumenLaporan>> {
  const v = parseInput(laporanKegiatanQuerySchema, input);
  const k = await sumberLaporan(user);
  const g = await kegiatanRepo().getKegiatan(v.kegiatan);
  if (!g) throw new TidakDitemukanError("Kegiatan tidak ditemukan.");
  const repo = keuanganRepo();
  const [anggaran, pengajuan] = await Promise.all([repo.listAnggaran(), repo.listPengajuan()]);
  const model = susunLaporanKegiatan({
    namaKegiatan: g.nama,
    status: g.status,
    anggaran: anggaran.find((a) => a.kegiatanId === g.id)?.nominal ?? null,
    pengajuan: pengajuan.filter((p) => p.kegiatanId === g.id),
    transaksi: k.domain.filter((t) => t.kegiatanId === g.id),
  });
  return { model, dokumen: laporanKegiatanKeDokumen(model, hariIni(now)) };
}

/** Pilihan formulir laporan: Buku_Kas dan Kegiatan (Selesai ditandai untuk LPJ). */
export async function opsiLaporan(user: Actor) {
  const k = await sumberLaporan(user);
  const kegiatan = await kegiatanRepo().listKegiatan();
  return {
    bukuKas: k.bukuKas.map((b) => ({ id: b.id, nama: b.nama })),
    kegiatan: kegiatan.filter((g) => g.status !== "Dibatalkan").map((g) => ({ id: g.id, nama: g.nama, status: g.status })),
  };
}

/**
 * Bukti Transaksi terbuka bagi Anggota yang boleh melihat transparansi (Req 20.2); bukti Iuran perorangan tidak pernah
 * dibuka lewat sini, dan bukti bayar Tagihan perorangan hanya untuk Bendahara.
 */
export async function bukaBuktiTransaksi(user: Actor, id: string): Promise<{ path: string | null; transaksi: TransaksiRecord }> {
  await authorize(user, "keuangan.transparansi");
  const t = await muatTransaksi(id);
  if (t.dibatalkan || t.iuranId || (t.tagihanAnggotaId && !can(user, "keuangan.kelola"))) throw new TidakDitemukanError("Bukti tidak tersedia.");
  return { path: t.buktiPath, transaksi: t };
}

/** Bukti Iuran hanya untuk Bendahara atau pemilik tagihan. */
export async function bukaBuktiIuran(user: Actor, id: string): Promise<{ path: string | null }> {
  const iuran = await muatIuran(id);
  if (!can(user, "keuangan.kelola")) await authorize(user, "iuran.diri", { anggotaId: iuran.anggotaId });
  return { path: iuran.buktiPath };
}
