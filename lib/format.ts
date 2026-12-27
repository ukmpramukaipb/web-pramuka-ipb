/** Format tampilan Bahasa Indonesia (PURE). Tanggal `YYYY-MM-DD` ditampilkan apa adanya tanpa geser zona. */
const tanggalPanjang = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
const tanggalPendek = new Intl.DateTimeFormat("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const bulanTahun = new Intl.DateTimeFormat("id-ID", { month: "long", year: "numeric", timeZone: "UTC" });
const waktuWib = new Intl.DateTimeFormat("id-ID", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Jakarta" });

const asDate = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00Z`);

export function fmtTanggal(d: string | null | undefined, gaya: "panjang" | "pendek" = "panjang"): string {
  if (!d) return "—";
  return (gaya === "panjang" ? tanggalPanjang : tanggalPendek).format(asDate(d));
}

export function fmtBulan(d: string): string {
  return bulanTahun.format(asDate(d));
}

export function fmtWaktu(d: Date | string): string {
  return waktuWib.format(typeof d === "string" ? new Date(d) : d);
}

export function fmtRupiah(n: number): string {
  return new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(n);
}

export const LABEL_RACANA = { stk: "Surya Tirta Kencana", ipk: "Inggita Puspa Kirana" } as const;
export const LABEL_RACANA_PENDEK = { stk: "STK (putra)", ipk: "IPK (putri)" } as const;
