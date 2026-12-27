import type { StatusRequest } from "@/lib/domain/request-desain";
import type { SemanticTone } from "@/lib/design/tokens";

/** Label sisa waktu menuju tenggat untuk kartu dan detail; request yang sudah Disetujui/Selesai/Ditolak tidak lagi dihitung mundur. */
export function labelSisa(sisaHari: number, status: StatusRequest): { teks: string; tone: SemanticTone } {
  if (status === "Disetujui" || status === "Selesai" || status === "Ditolak") return { teks: "", tone: "neutral" };
  if (sisaHari < 0) return { teks: `Terlambat ${Math.abs(sisaHari)} hari`, tone: "danger" };
  if (sisaHari === 0) return { teks: "Hari ini", tone: "danger" };
  if (sisaHari === 1) return { teks: "Besok", tone: "warning" };
  if (sisaHari <= 3) return { teks: `${sisaHari} hari lagi`, tone: "warning" };
  return { teks: `${sisaHari} hari lagi`, tone: "neutral" };
}

export const warnaTeks: Record<SemanticTone, string> = {
  success: "text-success-text",
  warning: "text-warning-text",
  danger: "text-danger-text",
  info: "text-info-text",
  neutral: "text-muted-foreground",
};

export function inisial(nama: string): string {
  return nama
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]!.toUpperCase())
    .join("");
}
