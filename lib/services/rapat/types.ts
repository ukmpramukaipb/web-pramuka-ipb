import type { JenisRapat } from "@/lib/domain/rapat";
import type { StatusPresensi } from "@/lib/domain/presensi";

export type StatusRapat = "terjadwal" | "dibatalkan" | "selesai";
export type StatusIzin = "Menunggu" | "Disetujui" | "Ditolak" | "Terlambat_diajukan";
export type JenisIzin = "Izin" | "Sakit";

export interface RapatRecord {
  id: string;
  jenisRapat: JenisRapat;
  judul: string;
  mulai: Date;
  selesai: Date | null;
  lokasi: string | null;
  tautan: string | null;
  agenda: string | null;
  bidangId: string | null;
  kegiatanId: string | null;
  wajibKuorum: boolean;
  dibuatOleh: string;
  status: StatusRapat;
  /** true selama sesi presensi terbuka. Sesi ditutup = status `selesai`. */
  sesiPresensiBuka: boolean;
  createdAt: Date;
}

export type RapatBaru = Omit<RapatRecord, "id" | "createdAt">;

export interface PresensiRecord {
  id: string;
  rapatId: string;
  anggotaId: string;
  status: StatusPresensi;
  waktuPresensi: Date | null;
  dikoreksiOleh: string | null;
  alasanKoreksi: string | null;
  createdAt: Date;
}

export interface IzinRecord {
  id: string;
  rapatId: string;
  anggotaId: string;
  jenis: JenisIzin;
  alasan: string;
  buktiPath: string | null;
  status: StatusIzin;
  alasanTolak: string | null;
  diputuskanOleh: string | null;
  createdAt: Date;
}

export interface RisalahRecord {
  id: string;
  rapatId: string;
  isi: string;
  versi: number;
  diterbitkan: boolean;
  diterbitkanPada: Date | null;
  diubahOleh: string | null;
  diubahPada: Date;
  /** Berkas notulensi opsional (kategori unggah `notulensi`). Ketiganya terisi atau kosong bersamaan. */
  lampiranPath: string | null;
  lampiranNama: string | null;
  lampiranUkuran: number | null;
}

export interface RisalahVersiRecord {
  id: string;
  risalahId: string;
  versi: number;
  isi: string;
  dibuatOleh: string | null;
  createdAt: Date;
}

/** Judul Rapat yang dibuat dari penjadwalan pertemuan pembinaan (Req 16.5). Dikecualikan dari perhitungan Skor_Keaktifan. */
export const AWALAN_PERTEMUAN_PEMBINAAN = "Pertemuan Pembinaan:";

export function adalahPertemuanPembinaan(r: Pick<RapatRecord, "judul">): boolean {
  return r.judul.startsWith(AWALAN_PERTEMUAN_PEMBINAAN);
}

export interface RapatFilter {
  /** Batas bawah (inklusif) dan atas (eksklusif) waktu mulai. */
  dari?: Date;
  sampai?: Date;
  status?: readonly StatusRapat[];
  /** Hanya rapat yang mewajibkan Anggota ini. */
  pesertaId?: string;
}
