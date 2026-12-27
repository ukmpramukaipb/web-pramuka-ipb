import type { StatusKegiatan } from "@/lib/domain/kegiatan";

export type { StatusKegiatan };

export interface ProgramKerjaRecord {
  id: string;
  bidangId: string;
  nama: string;
  tujuan: string | null;
  sasaran: string | null;
  perkiraanWaktu: string | null;
  /** Rupiah bulat. */
  perkiraanAnggaran: number | null;
  disahkan: boolean;
  /** `YYYY-MM-DD` */
  tanggalSah: string | null;
  createdAt: Date;
}
export type ProgramKerjaBaru = Omit<ProgramKerjaRecord, "id" | "createdAt" | "disahkan" | "tanggalSah">;

export interface KegiatanRecord {
  id: string;
  programKerjaId: string | null;
  bidangId: string | null;
  nama: string;
  /** `YYYY-MM-DD` */
  mulai: string;
  selesai: string;
  lokasi: string | null;
  ketuaRekaId: string | null;
  status: StatusKegiatan;
  createdAt: Date;
}
export type KegiatanBaru = Omit<KegiatanRecord, "id" | "createdAt" | "status">;

export interface RekaKerjaRecord {
  id: string;
  kegiatanId: string;
  nama: string;
  createdAt: Date;
}

export interface RekaAnggotaRecord {
  rekaKerjaId: string;
  anggotaId: string;
  jabatan: string | null;
}

export interface LaporanRecord {
  id: string;
  kegiatanId: string;
  teks: string;
  fotoPath: string | null;
  olehId: string | null;
  waktu: Date;
}

export interface DelegasiRecord {
  id: string;
  kegiatanId: string | null;
  namaKegiatanLuar: string;
  anggotaId: string;
  suratTugasPath: string | null;
  /** `YYYY-MM-DD` */
  tanggalSelesai: string;
  createdAt: Date;
}
