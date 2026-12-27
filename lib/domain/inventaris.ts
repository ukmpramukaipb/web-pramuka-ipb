/**
 * Domain inventaris (PURE). Invarian Req 27.5: tersedia + sedang dipinjam = jumlah total.
 * Pengajuan yang melebihi jumlah tersedia pada rentang tanggalnya ditolak (Req 27.3).
 */
import { EntitasTidakValidError, StokTidakCukupError, ValidasiDomainError } from "./errors";

export type StatusPeminjaman = "Diajukan" | "Dipinjam" | "Dikembalikan" | "Terlambat" | "Ditolak";

export const KONDISI_BARANG = ["Baik", "Rusak_Ringan", "Rusak_Berat"] as const;
export type KondisiBarang = (typeof KONDISI_BARANG)[number];
export const LABEL_KONDISI_BARANG: Record<KondisiBarang, string> = { Baik: "Baik", Rusak_Ringan: "Rusak ringan", Rusak_Berat: "Rusak berat" };

export interface Barang {
  id: string;
  jumlahTotal: number;
}

export interface Peminjaman {
  id: string;
  barangId: string;
  peminjamId: string;
  jumlah: number;
  tglPinjam: Date;
  tglKembali: Date;
  status: StatusPeminjaman;
  tglDikembalikan?: Date | null;
}

/** Status yang memegang barang: pengajuan menunggu juga dipesan agar dua pengajuan tidak melebihi stok. */
const MEMEGANG: ReadonlySet<StatusPeminjaman> = new Set(["Diajukan", "Dipinjam", "Terlambat"]);

/**
 * Apakah peminjaman memegang barang pada `tanggal`. Peminjaman Terlambat tetap memegang barang
 * setelah tanggal kembali sampai pengembalian dicatat.
 */
function memegangPada(p: Peminjaman, tanggal: Date): boolean {
  if (!MEMEGANG.has(p.status)) return false;
  const t = tanggal.getTime();
  if (t < p.tglPinjam.getTime()) return false;
  return p.status === "Terlambat" || t <= p.tglKembali.getTime();
}

export function jumlahDipinjam(barang: Barang, peminjaman: readonly Peminjaman[], tanggal: Date): number {
  return peminjaman
    .filter((p) => p.barangId === barang.id && memegangPada(p, tanggal))
    .reduce((s, p) => s + p.jumlah, 0);
}

export function jumlahTersedia(barang: Barang, peminjaman: readonly Peminjaman[], tanggal: Date): number {
  return barang.jumlahTotal - jumlahDipinjam(barang, peminjaman, tanggal);
}

/** Jumlah tersedia minimum sepanjang [mulai, selesai]: dicek di awal rentang dan di setiap awal pinjaman lain. */
export function tersediaSepanjang(barang: Barang, peminjaman: readonly Peminjaman[], mulai: Date, selesai: Date): number {
  const titik = [mulai.getTime()];
  for (const p of peminjaman) {
    const t = p.tglPinjam.getTime();
    if (p.barangId === barang.id && t > mulai.getTime() && t <= selesai.getTime()) titik.push(t);
  }
  return Math.min(...titik.map((t) => jumlahTersedia(barang, peminjaman, new Date(t))));
}

export interface PengajuanPinjam {
  id: string;
  peminjamId: string;
  jumlah: number;
  tglPinjam: Date;
  tglKembali: Date;
}

/** Ajukan pinjam (Req 27.2, 27.3). Melempar `StokTidakCukupError` berisi jumlah tersedia. */
export function ajukanPinjam(barang: Barang, peminjaman: readonly Peminjaman[], pengajuan: PengajuanPinjam): Peminjaman {
  if (!Number.isSafeInteger(pengajuan.jumlah) || pengajuan.jumlah <= 0) {
    throw new ValidasiDomainError("jumlah", "Jumlah pinjam harus bilangan bulat lebih dari 0.");
  }
  if (pengajuan.tglKembali.getTime() < pengajuan.tglPinjam.getTime()) {
    throw new ValidasiDomainError("tglKembali", "Tanggal kembali tidak boleh sebelum tanggal pinjam.");
  }
  const tersedia = Math.max(0, tersediaSepanjang(barang, peminjaman, pengajuan.tglPinjam, pengajuan.tglKembali));
  if (pengajuan.jumlah > tersedia) throw new StokTidakCukupError(pengajuan.jumlah, tersedia);
  return { ...pengajuan, barangId: barang.id, status: "Diajukan", tglDikembalikan: null };
}

/** Catat pengembalian; hanya peminjaman yang sedang memegang barang. Tidak memutasi masukan. */
export function kembalikan(peminjaman: readonly Peminjaman[], id: string, tanggal: Date): Peminjaman[] {
  const idx = peminjaman.findIndex((p) => p.id === id);
  if (idx < 0) throw new EntitasTidakValidError("peminjaman", id, "Peminjaman tidak ditemukan.");
  const p = peminjaman[idx]!;
  if (!MEMEGANG.has(p.status)) throw new EntitasTidakValidError("peminjaman", id, `Peminjaman berstatus ${p.status} tidak dapat dikembalikan.`);
  const out = [...peminjaman];
  out[idx] = { ...p, status: "Dikembalikan", tglDikembalikan: tanggal };
  return out;
}
