"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

import { DAFTAR_BAGIAN } from "@/lib/services/situs/types";
import { cn } from "@/lib/utils";

/** Daftar bagian Pengaturan Situs di samping formulir (layar lebar). Ponsel memakai halaman daftar. */
export function NavBagianSitus({ belumDiubah }: { belumDiubah: readonly string[] }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Bagian Pengaturan Situs" className="sticky top-24">
      <ul className="flex flex-col gap-0.5">
        {DAFTAR_BAGIAN.map((b) => {
          const href = `/pengurus/situs/${b.slug}`;
          const aktif = pathname === href;
          return (
            <li key={b.slug}>
              <Link
                href={href}
                aria-current={aktif ? "page" : undefined}
                className={cn(
                  "flex min-h-11 items-center justify-between gap-2 rounded-md px-3 text-sm transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  aktif ? "bg-primary-subtle font-semibold text-primary" : "text-label hover:bg-muted hover:text-foreground",
                )}
              >
                <span className="truncate">{b.judul}</span>
                {belumDiubah.includes(b.kunci) ? (
                  <>
                    <span aria-hidden="true" title="Belum pernah diubah" className="size-2 shrink-0 rounded-full bg-warning" />
                    <span className="sr-only">(belum pernah diubah)</span>
                  </>
                ) : null}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
