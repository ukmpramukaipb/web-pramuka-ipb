import { ArrowDownRight, ArrowRight, ArrowUpRight, CircleAlert } from "lucide-react";

import { Card } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { SemanticTone } from "@/lib/design/tokens";
import { cn } from "@/lib/utils";

type StatState = "ready" | "loading" | "empty" | "error";

interface StatDelta {
  /** Teks perubahan, mis. "+12% dari bulan lalu". */
  label: string;
  direction: "naik" | "turun" | "tetap";
  /** Nada makna (naik belum tentu baik — mis. jumlah Alpa). */
  tone: Exclude<SemanticTone, "warning">;
}

interface StatCardProps {
  label: string;
  /** Nilai sudah diformat (mis. "Rp12.500.000", "87"). */
  value?: string;
  unit?: string;
  delta?: StatDelta;
  hint?: string;
  /** Deret nilai untuk sparkline (urut waktu). */
  trend?: readonly number[];
  state?: StatState;
  emptyText?: string;
  errorText?: string;
  /** Slot aksi di kondisi galat/kosong, mis. tautan "Muat ulang". */
  action?: React.ReactNode;
  className?: string;
}

const deltaTone: Record<StatDelta["tone"], string> = {
  success: "text-success-text",
  danger: "text-danger-text",
  info: "text-info-text",
  neutral: "text-muted-foreground",
};

const deltaIcon = { naik: ArrowUpRight, turun: ArrowDownRight, tetap: ArrowRight } as const;

function Sparkline({ data }: { data: readonly number[] }) {
  if (data.length < 2) return null;
  const w = 96;
  const h = 32;
  let min = data[0];
  let max = data[0];
  for (const v of data) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  const span = max - min || 1;
  const step = w / (data.length - 1);
  const points = data
    .map((v, i) => `${(i * step).toFixed(1)},${(h - 2 - ((v - min) / span) * (h - 4)).toFixed(1)}`)
    .join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="h-8 w-24 text-anggrek-500" aria-hidden="true">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Metrik dasbor: angka sebagai fokus (28px/600/tabular), label diturunkan (14/500/muted),
 * delta satu warna makna. Status loading/empty/error wajib (design.md inventaris komponen).
 */
export function StatCard({
  label,
  value,
  unit,
  delta,
  hint,
  trend,
  state = "ready",
  emptyText = "Belum ada data",
  errorText = "Data gagal dimuat",
  action,
  className,
}: StatCardProps) {
  const DeltaIcon = delta ? deltaIcon[delta.direction] : null;
  return (
    <Card
      className={cn("gap-3 px-4 py-4", className)}
      aria-busy={state === "loading" || undefined}
    >
      <p className="text-sm font-medium text-muted-foreground">{label}</p>

      {state === "loading" ? (
        <div className="flex flex-col gap-2" aria-label={`Memuat ${label}`}>
          <Skeleton className="h-9 w-28" />
          <Skeleton className="h-4 w-36" />
        </div>
      ) : state === "error" ? (
        <div className="flex flex-col items-start gap-2" role="alert">
          <p className="flex items-center gap-1.5 text-sm font-medium text-danger-text">
            <CircleAlert className="size-4" aria-hidden="true" />
            {errorText}
          </p>
          {action}
        </div>
      ) : state === "empty" || value === undefined ? (
        <div className="flex flex-col items-start gap-2">
          <p className="nums text-2xl font-semibold text-abu-400" aria-hidden="true">
            —
          </p>
          <p className="text-sm text-muted-foreground">{emptyText}</p>
          {action}
        </div>
      ) : (
        <div className="flex items-end justify-between gap-3">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="nums truncate text-2xl font-semibold text-foreground">
              {value}
              {unit ? <span className="ml-1 text-sm font-medium text-muted-foreground">{unit}</span> : null}
            </p>
            {delta && DeltaIcon ? (
              <p className={cn("flex items-center gap-1 text-xs font-medium", deltaTone[delta.tone])}>
                <DeltaIcon className="size-3.5" aria-hidden="true" />
                <span className="nums">{delta.label}</span>
              </p>
            ) : hint ? (
              <p className="text-xs text-muted-foreground">{hint}</p>
            ) : null}
          </div>
          {trend ? <Sparkline data={trend} /> : null}
        </div>
      )}
    </Card>
  );
}
