import { Download } from "lucide-react";
import { formatByte } from "@/lib/gambar/jenis";
import { cn } from "@/lib/utils";

/** URL unduhan lampiran notulensi Risalah_Rapat; rute memeriksa hak akses setiap kali dibuka. */
export function urlNotulensi(rapatId: string): string {
  return `/api/rapat/notulensi?rapat=${encodeURIComponent(rapatId)}`;
}

/** Tautan "Unduh notulensi" beserta nama dan ukuran berkas. Dibuka di tab baru (PDF/gambar tampil, DOCX terunduh). */
export function TautanNotulensi({ rapatId, nama, ukuran, className }: { rapatId: string; nama: string; ukuran: number | null; className?: string }) {
  return (
    <a
      href={urlNotulensi(rapatId)}
      target="_blank"
      rel="noopener noreferrer"
      className={cn("inline-flex w-fit max-w-full items-start gap-1.5 text-sm font-medium text-primary underline-offset-4 hover:underline", className)}
    >
      <Download className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
      <span className="min-w-0 break-words">
        Unduh notulensi: {nama}
        {ukuran ? <span className="nums font-normal text-muted-foreground"> ({formatByte(ukuran)})</span> : null}
        <span className="sr-only"> (membuka tab baru)</span>
      </span>
    </a>
  );
}
