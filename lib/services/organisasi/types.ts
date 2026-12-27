import type { Role } from "@/lib/authz/roles";
import type { Bobot } from "@/lib/domain/keaktifan";

export interface PeriodeRecord {
  id: string;
  nama: string;
  /** `YYYY-MM-DD` */
  mulai: string;
  selesai: string;
  aktif: boolean;
}

export interface BidangRecord {
  id: string;
  periodeId: string;
  kode: string;
  nama: string;
  kepalaAnggotaId: string | null;
}

export interface AkunRecord {
  id: string;
  email: string;
  /** Nama dari profil Anggota bila tertaut; selain itu bagian lokal email. */
  nama: string;
  status: "aktif" | "nonaktif";
  /** ISO waktu login terakhir (mode db); kosong = belum pernah masuk atau mode demo. */
  terakhirMasuk?: string | null;
}

export interface PeranRecord {
  id: string;
  userId: string;
  role: Role;
  bidangId: string | null;
  periodeId: string | null;
  mulai: string;
  /** null = masih berlaku. */
  selesai: string | null;
}

export interface MediaSosial {
  instagram: string;
  youtube: string;
  tiktok: string;
  facebook: string;
  emailPublik: string;
}

export interface PengaturanSistem {
  ambangTidakAktif: number;
  jendelaPenilaianHari: number;
  formatNomorSurat: string;
  bobot: Bobot;
  mediaSosial: MediaSosial;
  /** Masa pendaftaran Tamu Racana dibuka (Req 29.1). Tertutup secara bawaan. */
  pendaftaranDibuka: boolean;
}

/** Peran yang dipertahankan saat Periode baru dibuat (Req 2.5). Admin_Sistem = peran sistem, bukan kepengurusan. */
export const PERAN_LINTAS_PERIODE: readonly Role[] = ["Anggota", "Pembina", "Admin_Sistem"];

export const PENGATURAN_BAWAAN: PengaturanSistem = {
  ambangTidakAktif: 40,
  jendelaPenilaianHari: 90,
  formatNomorSurat: "{URUT:3}/RSTK-IPK/{BULAN_ROMAWI}/{TAHUN}",
  bobot: { kehadiran: 50, tugas: 25, rekaKerja: 15, iuran: 10 },
  mediaSosial: {
    instagram: "https://instagram.com/pramukaipb",
    youtube: "https://youtube.com/@pramukaipb",
    tiktok: "",
    facebook: "",
    emailPublik: "racana@apps.ipb.ac.id",
  },
  pendaftaranDibuka: false,
};

/** Tanggal hari ini (WIB) `YYYY-MM-DD`. */
export function hariIni(now = new Date()): string {
  return new Date(now.getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}

/** Peran berlaku pada `tanggal`: mulai ≤ tanggal dan (selesai kosong atau selesai > tanggal). Sama dengan session-core. */
export function peranBerlaku(p: Pick<PeranRecord, "mulai" | "selesai">, tanggal: string): boolean {
  return p.mulai <= tanggal && (p.selesai === null || p.selesai > tanggal);
}
