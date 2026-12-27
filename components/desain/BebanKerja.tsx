import { Users } from "lucide-react";
import { EmptyState } from "@/components/patterns/EmptyState";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { getStatusMeta } from "@/lib/design/status";
import { fmtTanggal } from "@/lib/format";
import { kunciTanggalWIB } from "@/lib/domain/waktu";
import type { BebanStafItem } from "@/lib/services/desain";
import { inisial } from "./tenggat";

const STATUS_TAMPIL = ["Dalam_Antrean", "Dikerjakan", "Menunggu_Review", "Revisi"] as const;

/** Jumlah Request_Desain aktif per Staf_Huminfo agar pembagian tugas merata (Req 23.4). */
export function BebanKerja({ staf, ringkas = false }: { staf: readonly BebanStafItem[]; ringkas?: boolean }) {
  if (staf.length === 0) {
    return <EmptyState icon={Users} title="Belum ada Staf Huminfo" description="Admin Sistem dapat memberi Peran Staf Huminfo kepada anggota Bidang Huminfo." />;
  }
  const maks = Math.max(1, ...staf.map((s) => s.aktif));
  return (
    <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Beban kerja per Staf Huminfo">
      {staf.map((s) => (
        <li key={s.id} className="flex flex-col gap-3 rounded-lg border border-border bg-card p-3.5">
          <div className="flex items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-subtle text-sm font-semibold text-primary" aria-hidden="true">
              {inisial(s.nama)}
            </span>
            <div className="flex min-w-0 flex-1 flex-col">
              <span className="truncate text-sm font-semibold text-foreground">{s.nama}</span>
              <span className="text-xs text-muted-foreground">{s.peran}</span>
            </div>
            <div className="flex flex-col items-end">
              <span className="nums text-2xl leading-none font-semibold text-foreground">{s.aktif}</span>
              <span className="text-xs text-muted-foreground">aktif</span>
            </div>
          </div>
          <Progress value={(s.aktif / maks) * 100} className="h-1.5" aria-label={`Beban ${s.nama}: ${s.aktif} request aktif`} />
          {ringkas ? null : (
            <>
              <ul className="flex flex-wrap gap-1.5">
                {STATUS_TAMPIL.map((st) => (
                  <li key={st}>
                    <Badge variant={s.perStatus[st] > 0 ? getStatusMeta("request_desain", st).tone : "neutral"} className="nums">
                      {getStatusMeta("request_desain", st).label} {s.perStatus[st]}
                    </Badge>
                  </li>
                ))}
              </ul>
              <p className="text-xs text-muted-foreground">
                {s.mendesak > 0 ? <span className="font-medium text-warning-text">{s.mendesak} mendesak · </span> : null}
                {s.tenggatTerdekat ? (
                  <>
                    Tenggat terdekat <span className="nums">{fmtTanggal(kunciTanggalWIB(new Date(s.tenggatTerdekat)), "pendek")}</span>
                  </>
                ) : (
                  "Tidak ada tenggat aktif"
                )}
              </p>
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
