import { LABEL_JENJANG } from "@/lib/domain/jenjang";
import { cn } from "@/lib/utils";

type Jenjang = "tamu" | "calon_pandega" | "pandega";

const URUT: readonly Jenjang[] = ["tamu", "calon_pandega", "pandega"];
const WARNA: Record<Jenjang, string> = { tamu: "bg-kencana-300", calon_pandega: "bg-anggrek-300", pandega: "bg-anggrek-700" };

/**
 * Sebaran Anggota per jenjang (Req 15.1): satu batang bersegmen sebanding jumlah, dengan legenda angka di bawahnya.
 * Urutan mengikuti jenjang naik: Tamu Racana → Calon Pandega → Pandega.
 */
export function JenjangBar({ per }: { per: Record<Jenjang, number> }) {
  const total = URUT.reduce((s, j) => s + per[j], 0);
  return (
    <div className="flex flex-col gap-4">
      <div
        className="flex h-3 w-full gap-0.5 overflow-hidden rounded-full bg-muted"
        role="img"
        aria-label={`Sebaran jenjang dari ${total} anggota: ${URUT.map((j) => `${LABEL_JENJANG[j]} ${per[j]}`).join(", ")}`}
      >
        {URUT.map((j) => (per[j] > 0 ? <span key={j} className={cn("h-full first:rounded-l-full last:rounded-r-full", WARNA[j])} style={{ flexGrow: per[j], flexBasis: 0 }} /> : null))}
      </div>
      <dl className="grid grid-cols-3 gap-3">
        {URUT.map((j) => (
          <div key={j} className="flex min-w-0 flex-col gap-0.5">
            <dt className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <span className={cn("size-2 shrink-0 rounded-full", WARNA[j])} aria-hidden="true" />
              <span className="truncate">{LABEL_JENJANG[j]}</span>
            </dt>
            <dd className="nums text-2xl font-semibold text-foreground">{per[j]}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
