/** Format waktu relatif untuk dasbor (PURE, aman untuk server dan klien). */
import { nomorHariWIB } from "@/lib/domain/waktu";
import { fmtTanggal } from "@/lib/format";

/** "hari ini", "kemarin", "9 hari lalu", "3 pekan lalu", lalu tanggal pendek bila lebih dari 8 pekan. */
export function fmtRelatif(waktu: Date | string, now = new Date()): string {
  const d = typeof waktu === "string" && /^\d{4}-\d{2}-\d{2}$/.test(waktu) ? new Date(`${waktu}T12:00:00+07:00`) : new Date(waktu);
  const hari = nomorHariWIB(now) - nomorHariWIB(d);
  if (hari <= 0) return "hari ini";
  if (hari === 1) return "kemarin";
  if (hari < 14) return `${hari} hari lalu`;
  if (hari < 56) return `${Math.floor(hari / 7)} pekan lalu`;
  return fmtTanggal(d.toISOString().slice(0, 10), "pendek");
}

/** "ke depan": "hari ini", "besok", "5 hari lagi". */
export function fmtMendatang(tanggal: string, now = new Date()): string {
  const hari = nomorHariWIB(new Date(`${tanggal}T12:00:00+07:00`)) - nomorHariWIB(now);
  if (hari <= 0) return "hari ini";
  if (hari === 1) return "besok";
  return `${hari} hari lagi`;
}
