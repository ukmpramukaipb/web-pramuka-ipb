import type { AlasanTidakAktif } from "@/lib/domain/keaktifan";

export type { AlasanTidakAktif };

/** Penanda Anggota_Tidak_Aktif (tabel `penanda_tidak_aktif`). Paling banyak satu penanda aktif per Anggota. */
export interface PenandaRecord {
  id: string;
  anggotaId: string;
  aktif: boolean;
  alasan: AlasanTidakAktif;
  ditandaiPada: Date;
  dipulihkanPada: Date | null;
}

export interface IuranRingkas {
  anggotaId: string;
  /** `YYYY-MM-01` */
  bulan: string;
  status: string;
}
