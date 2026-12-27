import { Progress } from "@/components/ui/progress";
import type { ProgresBidang } from "@/lib/services/dasbor";

/** Progres Program_Kerja setiap Bidang (Req 15.3): persentase Kegiatan selesai, Program_Kerja sah, dan Kegiatan berjalan. */
export function ProgresBidangDaftar({ progres }: { progres: readonly ProgresBidang[] }) {
  return (
    <ul className="flex flex-col divide-y divide-border">
      {progres.map((p) => (
        <li key={p.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
            <span className="min-w-0 font-semibold text-foreground">{p.nama}</span>
            <span className="nums text-sm font-semibold text-foreground">{p.progresPersen === null ? "—" : `${p.progresPersen}%`}</span>
          </div>
          <Progress value={p.progresPersen ?? 0} className="h-1.5" aria-label={`Progres ${p.nama}`} />
          <p className="nums text-xs text-muted-foreground">
            {p.proker.disahkan} dari {p.proker.total} program kerja sah · {p.kegiatan.selesai} dari {p.kegiatan.total} kegiatan selesai
            {p.kegiatan.berjalan ? ` · ${p.kegiatan.berjalan} berlangsung` : ""}
            {p.kegiatan.direncanakan ? ` · ${p.kegiatan.direncanakan} dalam rencana` : ""}
          </p>
        </li>
      ))}
    </ul>
  );
}
