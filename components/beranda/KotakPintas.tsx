import Link from "next/link";

import { cn } from "@/lib/utils";

import type { JalanPintas } from "./definisi";

/**
 * Kisi jalan pintas: kotak besar yang seluruhnya bisa ditekan (min. 112 px tinggi), ikon dalam bingkai
 * anggrek muda, judul 16/600, keterangan 14/muted. Dua kolom di ponsel.
 */
export function KotakPintas({ daftar, label, className }: { daftar: readonly JalanPintas[]; label: string; className?: string }) {
  if (daftar.length === 0) return null;
  return (
    <ul aria-label={label} className={cn("grid grid-cols-2 gap-3 sm:grid-cols-3", className)}>
      {daftar.map((p) => {
        const Ikon = p.ikon;
        return (
          <li key={p.href} className="flex">
            <Link
              href={p.href}
              className={cn(
                "group flex min-h-28 w-full flex-col gap-3 rounded-card border border-border bg-card p-4 select-none",
                "transition-[border-color,box-shadow,transform] duration-150 ease-[var(--ease-out-racana)]",
                "hover:border-anggrek-300 hover:shadow-raised active:scale-[0.98]",
                "focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none"
              )}
            >
              <span className="flex size-10 items-center justify-center rounded-lg bg-primary-subtle text-primary">
                <Ikon className="size-5" aria-hidden="true" />
              </span>
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="text-base leading-snug font-semibold text-balance text-foreground">{p.judul}</span>
                <span className="text-sm leading-snug text-pretty text-muted-foreground">{p.keterangan}</span>
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
