import { BookOpen, ChevronRight } from "lucide-react";
import Link from "next/link";

/**
 * Satu tautan besar ke bacaan di dalam aplikasi (mis. Panduan Pengelola), sebentuk dengan baris daftar
 * panduan: seluruh kotak bisa ditekan, tinggi minimal 64 px.
 */
export function TautanBesar({ href, judul, keterangan }: { href: string; judul: string; keterangan: string }) {
  return (
    <Link
      href={href}
      className="group flex min-h-16 items-center gap-3 rounded-card border border-border bg-card px-4 py-3 transition-colors duration-150 select-none hover:bg-muted focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none active:bg-muted"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary-subtle text-primary">
        <BookOpen className="size-5" aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-base font-semibold text-pretty text-foreground">{judul}</span>
        <span className="text-sm text-pretty text-muted-foreground">{keterangan}</span>
      </span>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
    </Link>
  );
}
