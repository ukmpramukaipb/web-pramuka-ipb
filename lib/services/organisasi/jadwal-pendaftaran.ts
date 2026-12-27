/**
 * Jadwal buka/tutup pendaftaran Tamu Racana (disimpan di `pengaturan_sistem` kunci `jadwal_pendaftaran`).
 * Status efektif dihitung saat dibaca, jadi tidak bergantung pada cron. Modul murni.
 */

export interface JadwalPendaftaran {
  /** `YYYY-MM-DD`: pendaftaran mulai dibuka pada tanggal ini (WIB). */
  buka: string | null;
  /** `YYYY-MM-DD`: hari terakhir pendaftaran diterima (WIB). */
  tutup: string | null;
}

export const JADWAL_KOSONG: JadwalPendaftaran = { buka: null, tutup: null };

const TGL = /^\d{4}-\d{2}-\d{2}$/;

/** Baca nilai jsonb mentah menjadi jadwal yang valid (nilai rusak dianggap kosong). */
export function bacaJadwal(nilai: unknown): JadwalPendaftaran {
  if (!nilai || typeof nilai !== "object") return JADWAL_KOSONG;
  const v = nilai as Record<string, unknown>;
  const tgl = (x: unknown) => (typeof x === "string" && TGL.test(x) ? x : null);
  return { buka: tgl(v.buka), tutup: tgl(v.tutup) };
}

/**
 * Status pendaftaran yang berlaku pada `hariIni`:
 * - lewat tanggal tutup → ditutup;
 * - sudah sampai tanggal buka → dibuka;
 * - belum sampai tanggal buka → ditutup;
 * - tanpa jadwal → mengikuti tombol buka/tutup.
 */
export function pendaftaranEfektif(manual: boolean, jadwal: JadwalPendaftaran, hariIni: string): boolean {
  if (jadwal.tutup && hariIni > jadwal.tutup) return false;
  if (jadwal.buka) return hariIni >= jadwal.buka;
  return manual;
}

export function adaJadwal(j: JadwalPendaftaran): boolean {
  return Boolean(j.buka || j.tutup);
}
