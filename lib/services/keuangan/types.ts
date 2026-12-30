/** Tipe rekaman Modul Keuangan (tugas 15, Req 17–21). Nominal selalu rupiah bulat. */
import type { JenisTransaksi, StatusPengajuanDana } from "@/lib/domain/keuangan";

export type NamaBukuKas = "Kas Induk" | "Kas Dewan Racana" | "Kas Kegiatan" | "Sponsorship";
export const NAMA_BUKU_KAS: readonly NamaBukuKas[] = ["Kas Induk", "Kas Dewan Racana", "Kas Kegiatan", "Sponsorship"];

export interface BukuKasRecord {
  id: string;
  nama: NamaBukuKas;
  saldoAwal: number;
}

export type StatusBukti = "lengkap" | "belum";

export interface TransaksiRecord {
  id: string;
  bukuKasId: string;
  /** `YYYY-MM-DD` (WIB). */
  tanggal: string;
  jenis: JenisTransaksi;
  nominal: number;
  kategori: string;
  keterangan: string | null;
  kegiatanId: string | null;
  pengajuanDanaId: string | null;
  /** Terisi bila Pemasukan berasal dari pembayaran Iuran satu Anggota (Req 19.3). */
  iuranId: string | null;
  /** Terisi bila Pemasukan berasal dari pembayaran Tagihan satu Anggota (`tagihan_anggota.transaksi_id`). */
  tagihanAnggotaId?: string | null;
  buktiPath: string | null;
  buktiStatus: StatusBukti;
  dibatalkan: boolean;
  alasanUbah: string | null;
  dicatatOleh: string | null;
  createdAt: Date;
}

export type TransaksiBaru = Omit<TransaksiRecord, "id" | "createdAt">;

export interface PosBiaya {
  pos: string;
  nominal: number;
}

export interface PengajuanDanaRecord {
  id: string;
  kegiatanId: string | null;
  bidangId: string | null;
  diajukanOleh: string;
  posBiaya: PosBiaya[];
  total: number;
  /** `YYYY-MM-DD` */
  tanggalDibutuhkan: string;
  status: StatusPengajuanDana;
  disetujuiBendaharaOleh: string | null;
  disetujuiKetuaOleh: string | null;
  alasanTolak: string | null;
  createdAt: Date;
}

export type PengajuanDanaBaru = Omit<PengajuanDanaRecord, "id" | "createdAt" | "status" | "disetujuiBendaharaOleh" | "disetujuiKetuaOleh" | "alasanTolak">;

export interface AnggaranRecord {
  id: string;
  kegiatanId: string | null;
  bidangId: string | null;
  nominal: number;
}

export type StatusIuran = "Belum Lunas" | "Lunas" | "Menunggu Verifikasi";

export interface IuranRekaman {
  id: string;
  anggotaId: string;
  /** `YYYY-MM-01` */
  bulan: string;
  nominal: number;
  status: StatusIuran;
  buktiPath: string | null;
  transaksiId: string | null;
  diverifikasiPada: Date | null;
}

export interface IuranFilter {
  anggotaId?: string;
  bulan?: string;
  status?: readonly StatusIuran[];
}

/* ---------------- Tagihan (QRIS statis, verifikasi manual) ---------------- */

export type SasaranTagihan = "semua" | "jenjang" | "pilihan";
export type JenjangSasaran = "tamu" | "calon_pandega" | "pandega";
export type StatusTagihanAnggota = "belum_bayar" | "menunggu_verifikasi" | "lunas" | "dibebaskan";
export const STATUS_TAGIHAN_ANGGOTA: readonly StatusTagihanAnggota[] = ["belum_bayar", "menunggu_verifikasi", "lunas", "dibebaskan"];

export interface TagihanRecord {
  id: string;
  judul: string;
  keterangan: string | null;
  nominal: number;
  /** `YYYY-MM-DD` (WIB) */
  tenggat: string;
  bukuKasId: string;
  sasaran: SasaranTagihan;
  sasaranJenjang: JenjangSasaran | null;
  ditutup: boolean;
  ditutupPada: Date | null;
  dibuatOleh: string | null;
  dibuatPada: Date;
}

export type TagihanBaru = Omit<TagihanRecord, "id" | "ditutup" | "ditutupPada" | "dibuatPada">;
export type TagihanPatch = Partial<Pick<TagihanRecord, "judul" | "keterangan" | "nominal" | "tenggat" | "bukuKasId" | "ditutup" | "ditutupPada">>;

export interface TagihanAnggotaRecord {
  id: string;
  tagihanId: string;
  anggotaId: string;
  status: StatusTagihanAnggota;
  klaimPada: Date | null;
  buktiPath: string | null;
  catatanAnggota: string | null;
  alasanTolak: string | null;
  catatanBendahara: string | null;
  diverifikasiOleh: string | null;
  diverifikasiPada: Date | null;
  transaksiId: string | null;
  createdAt: Date;
}

export type TagihanAnggotaPatch = Partial<Omit<TagihanAnggotaRecord, "id" | "tagihanId" | "anggotaId" | "createdAt">>;

export interface TagihanAnggotaFilter {
  tagihanId?: string;
  anggotaId?: string;
  status?: readonly StatusTagihanAnggota[];
}

/** QRIS statis satu-satunya, disimpan di `pengaturan_sistem` kunci `qris_pembayaran`. */
export interface QrisRecord {
  /** Path di bucket `bukti`. */
  path: string;
  mime: string;
  namaPenerima: string | null;
  catatan: string | null;
  /** ISO; juga dipakai sebagai penanda versi gambar (cache). */
  diubahPada: string;
}
