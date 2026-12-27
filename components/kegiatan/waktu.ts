/** Format dan label tenggat (PURE, aman untuk server dan klien). */
import { nomorHariWIB } from "@/lib/domain/waktu";
import { fmtTanggal } from "@/lib/format";
import type { SemanticTone } from "@/lib/design/tokens";

const tenggatFmt = new Intl.DateTimeFormat("id-ID", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: "Asia/Jakarta" });

/** "Kam, 12 Des, 23.59 WIB" */
export function fmtTenggat(d: Date | string): string {
  return `${tenggatFmt.format(new Date(d))} WIB`;
}

/** "12 Des 2026 – 14 Des 2026" atau satu tanggal bila sama. */
export function fmtRentangTanggal(mulai: string, selesai: string): string {
  return mulai === selesai ? fmtTanggal(mulai, "pendek") : `${fmtTanggal(mulai, "pendek")} – ${fmtTanggal(selesai, "pendek")}`;
}

export interface SisaWaktu {
  label: string;
  tone: SemanticTone;
}

/** Sisa waktu hingga tenggat dalam hari kalender WIB. Tugas selesai tidak diberi label. */
export function sisaWaktu(tenggat: Date | string, now = new Date()): SisaWaktu {
  const selisih = nomorHariWIB(new Date(tenggat)) - nomorHariWIB(now);
  if (selisih < 0) return { label: `Lewat ${-selisih} hari`, tone: "danger" };
  if (selisih === 0) return { label: "Hari ini", tone: "warning" };
  if (selisih <= 2) return { label: `${selisih} hari lagi`, tone: "warning" };
  return { label: `${selisih} hari lagi`, tone: "neutral" };
}

export function fmtRataKualitas(n: number | null): string {
  return n === null ? "—" : n.toLocaleString("id-ID", { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}
