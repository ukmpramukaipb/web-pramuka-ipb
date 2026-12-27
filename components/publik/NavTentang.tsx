"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";

const TAUTAN = [
  { href: "/tentang", judul: "Ikhtisar" },
  { href: "/tentang/sejarah", judul: "Sejarah" },
  { href: "/tentang/visi-misi", judul: "Visi & Misi" },
  { href: "/tentang/lambang-adat", judul: "Lambang & Adat" },
  { href: "/tentang/struktur", judul: "Struktur" },
] as const;

/** Navigasi antarhalaman Tentang Kami; bergulir mendatar di ponsel. */
export function NavTentang() {
  const pathname = usePathname();
  return (
    <nav aria-label="Bagian Tentang Kami" className="border-b border-border bg-surface">
      <ul className="mx-auto flex w-full max-w-[1200px] gap-1 overflow-x-auto px-4 sm:px-6">
        {TAUTAN.map((t) => {
          const aktif = pathname === t.href;
          return (
            <li key={t.href} className="shrink-0">
              <Link
                href={t.href}
                aria-current={aktif ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-11 items-center border-b-2 px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  aktif ? "border-primary font-semibold text-primary" : "border-transparent text-label hover:text-primary-hover",
                )}
              >
                {t.judul}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
