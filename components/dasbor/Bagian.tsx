import Link from "next/link";
import { cn } from "@/lib/utils";

interface BagianProps {
  id: string;
  judul: string;
  keterangan?: React.ReactNode;
  /** Tautan ke halaman modul asal data. */
  lihat?: { href: string; label: string };
  className?: string;
  children: React.ReactNode;
}

/** Bagian dasbor: judul h2 16/600, keterangan 12/muted, satu tautan "lihat semua" di kanan. */
export function Bagian({ id, judul, keterangan, lihat, className, children }: BagianProps) {
  return (
    <section aria-labelledby={id} className={cn("flex min-w-0 flex-col gap-3", className)}>
      <div className="flex items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id={id} className="text-base font-semibold text-foreground">
            {judul}
          </h2>
          {keterangan ? <p className="text-xs text-muted-foreground">{keterangan}</p> : null}
        </div>
        {lihat ? (
          <Link href={lihat.href} className="shrink-0 rounded text-sm font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            {lihat.label}
          </Link>
        ) : null}
      </div>
      {children}
    </section>
  );
}
