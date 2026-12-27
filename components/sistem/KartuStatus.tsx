import { BookOpen, CircleCheck, Info, type LucideIcon, OctagonAlert, TriangleAlert } from "lucide-react";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { type Penilaian, type Tingkat, tautanPanduan } from "@/lib/services/sistem/types";
import { cn } from "@/lib/utils";

/** Lampu status: ikon + warna + label (status tidak pernah hanya warna, Req 31.7). */
export const NADA: Record<Tingkat, { badge: "success" | "warning" | "danger" | "neutral"; ikon: LucideIcon; garis: string; lampu: string; kata: string }> = {
  baik: { badge: "success", ikon: CircleCheck, garis: "before:bg-success", lampu: "bg-success-subtle text-success-text", kata: "Baik" },
  perhatian: { badge: "warning", ikon: TriangleAlert, garis: "before:bg-warning", lampu: "bg-warning-subtle text-warning-text", kata: "Perlu perhatian" },
  masalah: { badge: "danger", ikon: OctagonAlert, garis: "before:bg-danger", lampu: "bg-danger-subtle text-danger-text", kata: "Bermasalah" },
  info: { badge: "neutral", ikon: Info, garis: "before:bg-abu-200", lampu: "bg-muted text-muted-foreground", kata: "Keterangan" },
};

export function Lampu({ tingkat, besar }: { tingkat: Tingkat; besar?: boolean }) {
  const { ikon: Ikon, lampu } = NADA[tingkat];
  return (
    <span className={cn("flex shrink-0 items-center justify-center rounded-full", besar ? "size-12" : "size-9", lampu)}>
      <Ikon className={besar ? "size-6" : "size-[18px]"} aria-hidden="true" />
    </span>
  );
}

interface KartuStatusProps {
  id: string;
  judul: string;
  penilaian: Penilaian;
  /** Rincian tambahan (tabel kecil, tombol). */
  children?: React.ReactNode;
}

/**
 * Satu baris pemeriksaan: lampu di kiri, judul + label keadaan, kalimat keadaan, lalu "yang harus
 * dilakukan" dan tautan ke bagian panduan. Garis tepi kiri mengikuti nada agar daftar mudah dipindai.
 */
export function KartuStatus({ id, judul, penilaian, children }: KartuStatusProps) {
  const nada = NADA[penilaian.tingkat];
  return (
    <article
      id={id}
      aria-labelledby={`${id}-judul`}
      data-tingkat={penilaian.tingkat}
      className={cn(
        "relative scroll-mt-24 overflow-hidden rounded-xl bg-card py-4 pr-4 pl-5 ring-1 ring-foreground/10 before:absolute before:inset-y-0 before:left-0 before:w-1 sm:pr-5",
        nada.garis,
      )}
    >
      <div className="flex items-center gap-3.5">
        <Lampu tingkat={penilaian.tingkat} />
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
          <h3 id={`${id}-judul`} className="text-base font-semibold text-foreground">
            {judul}
          </h3>
          <Badge variant={nada.badge}>
            <span className="sr-only">{nada.kata}: </span>
            {penilaian.label}
          </Badge>
        </div>
      </div>
      {/* Ponsel: isi memakai lebar penuh kartu. Layar lebar: rata dengan judul (lampu 36 px + jarak 14 px). */}
      <div className="mt-2 flex min-w-0 flex-col gap-1.5 sm:pl-[50px]">
        <p className="text-sm text-pretty text-muted-foreground">{penilaian.ringkasan}</p>
        {penilaian.tindakan ? (
          <p className="text-sm text-pretty text-foreground">
            <span className="font-semibold">Yang perlu dilakukan: </span>
            {penilaian.tindakan}
          </p>
        ) : null}
        {penilaian.panduan ? (
          <Link
            href={tautanPanduan(penilaian.panduan)}
            className="inline-flex min-h-11 w-fit items-center gap-1.5 rounded-md text-sm font-medium text-primary underline-offset-4 hover:text-primary-hover hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-8"
          >
            <BookOpen className="size-4" aria-hidden="true" />
            Baca langkahnya di panduan
          </Link>
        ) : null}
        {children ? <div className="mt-2 flex flex-col gap-3">{children}</div> : null}
      </div>
    </article>
  );
}
