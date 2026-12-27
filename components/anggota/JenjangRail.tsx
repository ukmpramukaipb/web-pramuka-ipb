import { Check } from "lucide-react";
import { LABEL_JENJANG, type JenjangKode } from "@/lib/domain/jenjang";
import { fmtTanggal } from "@/lib/format";
import { cn } from "@/lib/utils";

const TAHAP: { kode: JenjangKode; masa: string }[] = [
  { kode: "tamu", masa: "masa ±3 bulan" },
  { kode: "calon_pandega", masa: "masa ±2 tahun" },
  { kode: "pandega", masa: "jenjang purna" },
];

/**
 * Tangga jenjang Racana: Tamu Racana → Calon Pandega → Pandega, dengan tanggal pelantikan tiap anak tangga.
 * Jenjang saat ini ditandai penuh (anggrek), yang sudah dilalui bercentang, yang belum tampak redup.
 */
export function JenjangRail({ jenjang, tanggal }: { jenjang: JenjangKode; tanggal: Record<JenjangKode, string | null> }) {
  const idx = TAHAP.findIndex((t) => t.kode === jenjang);
  return (
    <ol className="grid grid-cols-3 gap-2" aria-label="Tangga jenjang keanggotaan">
      {TAHAP.map((t, i) => {
        const lewat = i < idx;
        const kini = i === idx;
        return (
          <li key={t.kode} className="flex flex-col gap-2" aria-current={kini ? "step" : undefined}>
            <div className="flex items-center gap-2">
              <span
                className={cn(
                  "flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-bold ring-2",
                  kini && "bg-primary text-primary-foreground ring-primary-subtle",
                  lewat && "bg-primary-subtle text-primary ring-primary-subtle",
                  !kini && !lewat && "bg-surface text-abu-400 ring-border",
                )}
              >
                {lewat ? <Check className="size-4" aria-hidden="true" /> : i + 1}
              </span>
              {i < TAHAP.length - 1 ? <span className={cn("h-0.5 flex-1 rounded-full", i < idx ? "bg-primary" : "bg-border")} aria-hidden="true" /> : null}
            </div>
            <div className="flex flex-col">
              <span className={cn("text-sm", kini ? "font-semibold text-foreground" : lewat ? "font-medium text-label" : "font-medium text-muted-foreground")}>
                {LABEL_JENJANG[t.kode]}
              </span>
              <span className="nums text-xs text-muted-foreground">
                {tanggal[t.kode] ? `Dilantik ${fmtTanggal(tanggal[t.kode], "pendek")}` : kini ? "Tanggal belum dicatat" : t.masa}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
