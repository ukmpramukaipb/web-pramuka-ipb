/** Format waktu rapat dalam WIB (PURE, aman untuk server dan klien). */
const jam = new Intl.DateTimeFormat("id-ID", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Jakarta" });
const tanggal = new Intl.DateTimeFormat("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "Asia/Jakarta" });
const tanggalSingkat = new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", timeZone: "Asia/Jakarta" });
const bulanPanjang = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });

export const jamWIB = (d: Date | string) => `${jam.format(new Date(d)).replace(".", ":")} WIB`;
export const tanggalWIB = (d: Date | string) => tanggal.format(new Date(d));
export const tanggalSingkatWIB = (d: Date | string) => tanggalSingkat.format(new Date(d));

/** Rentang jam, mis. "19:30–21:00 WIB". */
export function rentangJamWIB(mulai: Date | string, selesai: Date | string | null): string {
  const a = jam.format(new Date(mulai)).replace(".", ":");
  if (!selesai) return `${a} WIB`;
  return `${a}–${jam.format(new Date(selesai)).replace(".", ":")} WIB`;
}

/** Label bulan dari kunci `YYYY-MM`, mis. "Desember 2026". */
export function labelBulan(kunci: string): string {
  return bulanPanjang.format(new Date(`${kunci}-01T00:00:00Z`));
}

/** Kunci bulan sebelum/sesudah `YYYY-MM`. */
export function geserBulan(kunci: string, delta: number): string {
  const [t, b] = kunci.split("-").map(Number) as [number, number];
  const d = new Date(Date.UTC(t, b - 1 + delta, 1));
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
}

/** Kunci tanggal WIB `YYYY-MM-DD`. */
export function kunciHariWIB(d: Date | string): string {
  return new Date(new Date(d).getTime() + 7 * 3_600_000).toISOString().slice(0, 10);
}
