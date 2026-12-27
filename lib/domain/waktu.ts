/**
 * Utilitas waktu murni. Seluruh pengelompokan kalender memakai WIB (UTC+7, tanpa DST)
 * agar hasil tidak bergantung pada zona waktu server.
 */
export const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;
export const HARI_MS = 24 * 60 * 60 * 1000;

/** Tanggal kalender WIB sebagai komponen UTC dari waktu yang sudah digeser. */
function geserWIB(waktu: Date): Date {
  return new Date(waktu.getTime() + WIB_OFFSET_MS);
}

export function tahunWIB(waktu: Date): number {
  return geserWIB(waktu).getUTCFullYear();
}

/** Bulan WIB 1–12. */
export function bulanWIB(waktu: Date): number {
  return geserWIB(waktu).getUTCMonth() + 1;
}

/** Kunci bulan `YYYY-MM` dalam WIB. */
export function kunciBulanWIB(waktu: Date): string {
  const g = geserWIB(waktu);
  return `${g.getUTCFullYear()}-${String(g.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Kunci tanggal `YYYY-MM-DD` dalam WIB. */
export function kunciTanggalWIB(waktu: Date): string {
  return geserWIB(waktu).toISOString().slice(0, 10);
}

/** Nomor hari kalender WIB sejak epoch (selisih dua nilai = selisih hari kalender). */
export function nomorHariWIB(waktu: Date): number {
  return Math.floor((waktu.getTime() + WIB_OFFSET_MS) / HARI_MS);
}

/** Hari dalam pekan WIB: 0 = Minggu … 6 = Sabtu. */
export function hariPekanWIB(waktu: Date): number {
  return geserWIB(waktu).getUTCDay();
}

/** Awal bulan WIB (00:00 WIB tanggal 1) dari tahun/bulan (1–12); bulan boleh melimpah. */
export function awalBulanWIB(tahun: number, bulan: number): Date {
  return new Date(Date.UTC(tahun, bulan - 1, 1) - WIB_OFFSET_MS);
}
