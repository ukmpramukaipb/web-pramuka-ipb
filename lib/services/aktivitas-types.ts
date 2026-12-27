/**
 * Bentuk rekaman lintas modul yang sudah dipakai modul Anggota (unduh data pribadi, Req 30.6).
 * Modul Rapat, Keaktifan, dan Keuangan (tugas 11, 14, 15) memperluas tipe ini di modulnya sendiri.
 */
export interface RapatRecord {
  id: string;
  jenisRapat: string;
  judul: string;
  mulai: Date;
  lokasi: string | null;
  status: "terjadwal" | "dibatalkan" | "selesai";
}

export interface PresensiRecord {
  id: string;
  rapatId: string;
  anggotaId: string;
  status: "Hadir" | "Terlambat" | "Izin" | "Sakit" | "Alpa";
  waktu: Date | null;
}

export interface SkorKeaktifanRecord {
  id: string;
  anggotaId: string;
  /** Tanggal akhir Jendela_Penilaian `YYYY-MM-DD`. */
  periodeHitung: string;
  skor: number;
  komponen: Record<string, number>;
}

export interface IuranRecord {
  id: string;
  anggotaId: string;
  /** Tanggal 1 bulan tagihan `YYYY-MM-01`. */
  bulan: string;
  nominal: number;
  status: "Belum Lunas" | "Lunas" | "Menunggu Verifikasi";
  /** Diisi Modul Keuangan (tugas 15.3): bukti transfer Anggota, Transaksi Pemasukan, dan waktu verifikasi. */
  buktiPath?: string | null;
  transaksiId?: string | null;
  diverifikasiPada?: Date | null;
}
