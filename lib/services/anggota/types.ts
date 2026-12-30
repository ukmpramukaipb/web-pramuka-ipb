import type { RowError } from "@/lib/domain/csv";
import type { DataAnggota, JenisKelamin, Jenjang, Racana, StatusAnggota } from "@/lib/validation/anggota";
import type { Agama, GolonganDarah } from "@/lib/validation/anggota-data-diri";

export interface AnggotaRecord {
  id: string;
  userId: string | null;
  nama: string;
  nim: string | null;
  jenisKelamin: JenisKelamin;
  racana: Racana;
  fakultas: string | null;
  angkatan: number | null;
  kontak: string | null;
  email: string | null;
  /** Alasan bergabung dari formulir pendaftaran publik (Req 29.1); kosong untuk Anggota yang dicatat langsung. */
  motivasi?: string | null;
  jenjang: Jenjang;
  tglPelantikanTamu: string | null;
  tglPelantikanCalon: string | null;
  tglPelantikanPandega: string | null;
  bidangId: string | null;
  status: StatusAnggota;
  alasanBerakhir: string | null;
  daftarUlangPeriodeId: string | null;
  /*
   * Data diri yang dilengkapi Anggota sendiri ("Lengkapi data diri"). Opsional karena rekaman lama dan daftar
   * yang sudah disaring (lihat privasi.ts) tidak memuatnya. Kosong = belum diisi.
   */
  tempatLahir?: string | null;
  /** `YYYY-MM-DD` */
  tanggalLahir?: string | null;
  agama?: Agama | null;
  alamatDomisili?: string | null;
  /** Data kesehatan: hanya izin `anggota.kesehatan`. */
  golonganDarah?: GolonganDarah | null;
  kontakDaruratNama?: string | null;
  kontakDaruratHubungan?: string | null;
  kontakDaruratTelepon?: string | null;
  /** Data kesehatan (alergi, riwayat penyakit): hanya izin `anggota.kesehatan`. */
  catatanKesehatan?: string | null;
  dataDiriDiperbaruiPada?: Date | null;
  createdAt: Date;
}

export type AnggotaBaru = Omit<AnggotaRecord, "id" | "createdAt">;

export interface RiwayatJenjangRecord {
  id: string;
  anggotaId: string;
  jenjangLama: Jenjang | null;
  jenjangBaru: Jenjang;
  tanggal: string;
  diubahOleh: string | null;
  createdAt: Date;
}

export interface ProgresSkuSkkRecord {
  id: string;
  anggotaId: string;
  jenis: "sku" | "skk";
  butir: string;
  tanggalSah: string | null;
  disahkanOleh: string | null;
}

export interface SuratPeringatanRecord {
  id: string;
  anggotaId: string;
  nomorUrut: number;
  olehId: string;
  tanggal: string;
  alasan: string | null;
}

export interface PersetujuanRecord {
  id: string;
  anggotaId: string;
  jenis: "pemberhentian" | "rehabilitasi" | "pelantikan_pandega" | "penghargaan";
  alasanPengajuan: string;
  diajukanOleh: string;
  status: "Menunggu" | "Disetujui" | "Ditolak";
  diputuskanOleh: string | null;
  catatanKeputusan: string | null;
  diputuskanPada: Date | null;
  createdAt: Date;
}

export type JenisPersetujuan = PersetujuanRecord["jenis"];
export type StatusPersetujuan = PersetujuanRecord["status"];
export type PersetujuanBaru = Pick<PersetujuanRecord, "anggotaId" | "jenis" | "alasanPengajuan" | "diajukanOleh">;

export type BentukPembinaan = "pesan" | "telepon" | "pertemuan";
export type HasilPembinaan = "aktif_kembali" | "berkomitmen" | "tidak_merespons" | "mengundurkan_diri" | "lainnya";

/** Tindak_Lanjut_Pembinaan (tabel `tindak_lanjut_pembinaan`, Req 16.4). */
export interface TindakLanjutRecord {
  id: string;
  anggotaId: string;
  olehId: string;
  /** `YYYY-MM-DD` */
  tanggal: string;
  bentuk: BentukPembinaan;
  ringkasan: string;
  hasil: HasilPembinaan;
  createdAt: Date;
}
export type TindakLanjutBaru = Omit<TindakLanjutRecord, "id" | "createdAt">;

export interface AnggotaFilter {
  q?: string;
  racana?: Racana;
  jenjang?: Jenjang;
  status?: readonly StatusAnggota[];
  bidangId?: string;
  /** Batas cakupan baca (Kepala_Bidang: bidangnya; self: dirinya). Kosong = tanpa batas. */
  cakupan?: { bidangIds: readonly string[]; anggotaIds: readonly string[] } | null;
  /** Filter status daftar ulang terhadap Periode tertentu. */
  daftarUlang?: { periodeId: string; sudah: boolean };
}

export interface Halaman {
  page: number;
  pageSize: number;
}

/** Hasil pratinjau impor CSV (Req 4.2–4.3); aman diimpor Client Component. */
export interface PratinjauImpor {
  valid: (DataAnggota & { baris: number })[];
  errors: RowError[];
  totalBaris: number;
}
