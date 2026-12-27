"use client";

import { useRef } from "react";

import { Badge } from "@/components/ui/badge";
import type { SemanticTone } from "@/lib/design/tokens";
import { cn } from "@/lib/utils";

export interface KanbanKolom {
  id: string;
  title: string;
  tone: SemanticTone;
  /** Jumlah seluruh item pada kolom, termasuk yang tidak ditampilkan. */
  total: number;
  /** Kartu sudah dirender server; papan hanya menata. */
  cards: readonly { id: string; node: React.ReactNode }[];
  emptyText?: string;
  /** Catatan di bawah kolom, mis. "+3 lainnya". */
  footer?: React.ReactNode;
}

interface KanbanBoardProps {
  columns: readonly KanbanKolom[];
  /** Label untuk pembaca layar, mis. "Papan antrean Request Desain". */
  label: string;
  className?: string;
}

const dotTone: Record<SemanticTone, string> = {
  success: "bg-success",
  warning: "bg-warning",
  danger: "bg-danger",
  info: "bg-info",
  neutral: "bg-abu-400",
};

/**
 * Papan kolom per status (Req 23.3). Kolom bergulir mendatar di dalam kontainer sehingga halaman tidak ikut meluap di
 * ponsel; baris tab di atasnya melompat ke kolom dan menunjukkan jumlah per status. Kartu dirender pemanggil.
 */
export function KanbanBoard({ columns, label, className }: KanbanBoardProps) {
  const refs = useRef<Record<string, HTMLElement | null>>({});
  const lompat = (id: string) => refs.current[id]?.scrollIntoView({ behavior: "smooth", inline: "start", block: "nearest" });

  return (
    <div className={cn("flex min-w-0 flex-col gap-3", className)}>
      <nav aria-label={`Lompat ke kolom ${label}`} className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
        {columns.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => lompat(c.id)}
            className="inline-flex h-9 shrink-0 items-center gap-2 rounded-full border border-border bg-surface px-3 text-sm font-medium text-label transition-colors duration-150 hover:border-primary hover:bg-primary-subtle focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            <span className={cn("size-2 rounded-full", dotTone[c.tone])} aria-hidden="true" />
            {c.title}
            <span className="nums text-xs text-muted-foreground">{c.total}</span>
          </button>
        ))}
      </nav>

      {/* `relative`: elemen absolut (sr-only, area klik tombol) harus terkurung di kontainer gulir agar halaman tidak ikut meluap. */}
      <div role="region" aria-label={label} tabIndex={0} className="relative -mx-1 flex snap-x snap-mandatory items-start gap-3 overflow-x-auto px-1 pb-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
        {columns.map((c) => (
          <section
            key={c.id}
            ref={(el) => {
              refs.current[c.id] = el;
            }}
            aria-labelledby={`kolom-${c.id}`}
            className="flex w-[min(82vw,19rem)] shrink-0 snap-start flex-col gap-2 rounded-xl bg-muted/60 p-2"
          >
            <header className="flex items-center justify-between gap-2 px-1.5 pt-1">
              <h2 id={`kolom-${c.id}`} className="flex items-center gap-2 text-sm font-semibold text-foreground">
                <span className={cn("size-2 rounded-full", dotTone[c.tone])} aria-hidden="true" />
                {c.title}
              </h2>
              <Badge variant="neutral" className="nums">
                {c.total}
              </Badge>
            </header>
            {c.cards.length === 0 ? (
              <p className="rounded-lg border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">{c.emptyText ?? "Tidak ada item"}</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {c.cards.map((k) => (
                  <li key={k.id}>{k.node}</li>
                ))}
              </ul>
            )}
            {c.footer ? <p className="px-1.5 pb-1 text-xs text-muted-foreground">{c.footer}</p> : null}
          </section>
        ))}
      </div>
    </div>
  );
}
