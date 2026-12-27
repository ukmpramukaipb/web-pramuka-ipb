import { TriangleAlert } from "lucide-react";
import { TEKS_SPANDUK_DEMO } from "@/lib/services/sistem/demo-publik";
import { cn } from "@/lib/utils";

/**
 * Spanduk "Situs demonstrasi" untuk deployment publik mode demo. Pemanggil yang memutuskan kapan
 * tampil (`modeDemoPublik()`); komponen ini tidak membaca env agar aman dirender di mana saja.
 * - `pita`  : selebar layar di atas halaman publik.
 * - `kotak` : di dalam kartu formulir (halaman masuk).
 */
export function BannerDemo({ varian = "pita", className }: { varian?: "pita" | "kotak"; className?: string }) {
  if (varian === "kotak") {
    return (
      <div role="note" className={cn("flex gap-2.5 rounded-lg border border-kencana-300 bg-warning-subtle px-3 py-2.5 text-sm font-medium text-warning-text", className)}>
        <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
        <p className="min-w-0 text-pretty">{TEKS_SPANDUK_DEMO}</p>
      </div>
    );
  }
  return (
    <div role="note" className={cn("border-b border-kencana-200 bg-warning-subtle text-warning-text", className)}>
      <p className="mx-auto flex max-w-[1200px] items-start justify-center gap-2 px-4 py-1.5 text-center text-xs font-semibold text-pretty sm:items-center sm:text-sm">
        <TriangleAlert className="mt-px size-4 shrink-0 sm:mt-0" aria-hidden="true" />
        <span>{TEKS_SPANDUK_DEMO}</span>
      </p>
    </div>
  );
}
