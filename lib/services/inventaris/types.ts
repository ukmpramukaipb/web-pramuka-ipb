/** Tipe Modul_Inventaris (Req 27); cerminan tabel `barang_inventaris` dan `peminjaman`. */
import type { KondisiBarang, StatusPeminjaman } from "@/lib/domain/inventaris";

export interface BarangRecord {
  id: string;
  kode: string;
  nama: string;
  kategori: string;
  jumlahTotal: number;
  kondisi: KondisiBarang;
  lokasi: string | null;
  /** Path foto di Storage (bucket `dokumen`); null = belum ada foto. */
  fotoPath: string | null;
  createdAt: Date;
}

export type BarangBaru = Omit<BarangRecord, "id" | "createdAt">;

export interface PeminjamanRecord {
  id: string;
  barangId: string;
  peminjamId: string;
  jumlah: number;
  /** `YYYY-MM-DD` (WIB) */
  tglPinjam: string;
  tglKembali: string;
  tglDikembalikan: string | null;
  keperluan: string;
  status: StatusPeminjaman;
  createdAt: Date;
}

export type PeminjamanBaru = Omit<PeminjamanRecord, "id" | "createdAt" | "tglDikembalikan">;
export type PeminjamanPatch = Partial<Pick<PeminjamanRecord, "status" | "tglDikembalikan">>;

export interface PeminjamanFilter {
  peminjamId?: string;
  barangId?: string;
  status?: readonly StatusPeminjaman[];
}
