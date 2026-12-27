/** Tipe rekaman Modul Request Desain dan Konten Publik (tugas 18, Req 22–24, 28.2). */
import type { StatusRequest } from "@/lib/domain/request-desain";
import type { JenisKonten, JenisMateri } from "@/lib/validation/desain";

export interface LampiranRef {
  path: string;
  nama: string;
}

export interface RequestRecord {
  id: string;
  /** `HMI-TAHUN-URUT`, mis. HMI-2026-0007. */
  nomorTiket: string;
  tahun: number;
  nomorUrut: number;
  jenisMateri: JenisMateri;
  judul: string;
  /** ID akun pemohon. */
  pemohonId: string;
  bidangId: string | null;
  kegiatanId: string | null;
  isiTeks: string;
  ukuranPlatform: string;
  lampiran: LampiranRef[];
  tenggat: Date;
  mendesak: boolean;
  alasanMendesak: string | null;
  status: StatusRequest;
  /** ID Anggota (Staf_Huminfo) yang ditunjuk sebagai pengerja. */
  pengerjaId: string | null;
  jumlahRevisi: number;
  createdAt: Date;
}

export type RequestBaru = Omit<RequestRecord, "id" | "createdAt" | "status" | "pengerjaId" | "jumlahRevisi">;
export type RequestPatch = Partial<Pick<RequestRecord, "status" | "pengerjaId" | "jumlahRevisi">>;

export interface VersiRecord {
  id: string;
  requestId: string;
  nomorVersi: number;
  berkasPath: string;
  isFinal: boolean;
  diunggahOleh: string | null;
  createdAt: Date;
}
export type VersiBaru = Omit<VersiRecord, "id" | "createdAt" | "isFinal">;

export interface RiwayatRecord {
  id: string;
  requestId: string;
  dariStatus: StatusRequest | null;
  keStatus: StatusRequest;
  pelakuId: string | null;
  catatan: string | null;
  waktu: Date;
}
export type RiwayatBaru = Omit<RiwayatRecord, "id" | "waktu"> & { waktu?: Date };

/**
 * Satu gambar konten. Unggahan editor (sejak CMS ramah ponsel) punya `id`, versi kecil (`pathKecil`), ukuran piksel,
 * dan keterangan; rujukan lama hanya `path` + `nama`.
 */
export interface MediaKonten extends LampiranRef {
  id?: string;
  pathKecil?: string;
  keterangan?: string;
  lebar?: number;
  tinggi?: number;
}

export type FormatIsi = "teks" | "html";

export interface KontenRecord {
  id: string;
  jenis: JenisKonten;
  judul: string;
  slug: string;
  isi: string | null;
  /** `teks` = isi lama (teks polos); `html` = keluaran editor yang sudah disaring. */
  formatIsi: FormatIsi;
  /** Urutan tampil; gambar pertama adalah sampul. */
  mediaPaths: MediaKonten[];
  terbit: boolean;
  /** Tanggal yang tampil di berita. Masa depan + `terbit` = terjadwal. */
  terbitPada: Date | null;
  /** Saat konten pertama kali tampil publik; sejak itu slug terkunci. */
  pertamaTerbitPada: Date | null;
  /** Slug lama yang dialihkan ke `slug`. */
  slugLama: string[];
  penulisId: string | null;
  createdAt: Date;
  diperbaruiPada: Date;
}
/** `id` boleh ditentukan pemanggil: editor membuat ID lebih dulu agar foto bisa diunggah sebelum konten disimpan. */
export type KontenBaru = Omit<KontenRecord, "id" | "createdAt" | "diperbaruiPada"> & { id?: string; diperbaruiPada?: Date };
export type KontenPatch = Partial<Omit<KontenRecord, "id" | "createdAt" | "penulisId">>;
