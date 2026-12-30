import { CircleCheck } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";
import type { Kelengkapan } from "@/lib/services/anggota/kelengkapan";

/** Bilah kemajuan "X dari Y terisi" beserta daftar data yang belum diisi. */
export function KelengkapanDataDiri({ k, className }: { k: Kelengkapan; className?: string }) {
  const lengkap = k.terisi === k.total;
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <span className="text-sm font-semibold text-foreground">{lengkap ? "Data diri lengkap" : `${k.terisi} dari ${k.total} data terisi`}</span>
        <span className="nums text-sm text-muted-foreground">{k.persen}%</span>
      </div>
      <Progress value={k.persen} aria-label={`Kelengkapan data diri ${k.persen} persen`} className="h-2" />
      {lengkap ? (
        <p className="flex items-center gap-2 text-sm text-success-text">
          <CircleCheck className="size-4 shrink-0" aria-hidden="true" />
          Terima kasih, semua data penting sudah terisi.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          <span className="text-sm text-label">Belum diisi:</span>
          <ul className="flex flex-wrap gap-2" aria-label="Data yang belum diisi">
            {k.kurang.map((label) => (
              <li key={label}>
                <Badge variant="warning">{label}</Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** Lencana ringkas "7/9" untuk tabel buku induk. */
export function LencanaKelengkapan({ k }: { k: Pick<Kelengkapan, "terisi" | "total"> }) {
  const lengkap = k.terisi === k.total;
  return (
    <Badge variant={lengkap ? "success" : k.terisi / k.total >= 0.5 ? "neutral" : "warning"} title={lengkap ? "Data diri lengkap" : `Data diri ${k.terisi} dari ${k.total} terisi`}>
      <span className="nums">
        {k.terisi}/{k.total}
      </span>
      <span className="sr-only">{lengkap ? " data diri lengkap" : " data diri terisi"}</span>
    </Badge>
  );
}
