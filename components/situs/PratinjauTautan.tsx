import Image from "next/image";

import { ringkas } from "@/lib/services/situs/teks";

/**
 * Pratinjau langsung tampilan tautan situs: kartu tautan di chat WhatsApp dan baris hasil Google.
 * Perkiraan visual; tiap aplikasi memotong teks sedikit berbeda.
 */
export function PratinjauTautan({ judul, deskripsi, host }: { judul: string; deskripsi: string; host: string }) {
  const teks = deskripsi.trim() || "Deskripsi belum diisi.";
  return (
    <div className="flex flex-col gap-5" aria-label="Pratinjau tautan" role="group">
      <figure className="flex flex-col gap-2">
        <figcaption className="text-xs font-semibold text-muted-foreground">Saat dibagikan di WhatsApp</figcaption>
        <div className="rounded-2xl bg-muted p-3 sm:p-4">
          <div className="ml-auto max-w-[22rem] rounded-xl rounded-tr-sm bg-success-subtle p-1.5 shadow-sm">
            <div className="flex gap-3 rounded-lg bg-surface p-2 ring-1 ring-foreground/5">
              <Image src="/brand/logo-pramuka-ipb.png" alt="" width={64} height={64} loading="eager" className="size-16 shrink-0 rounded-md bg-surface object-contain" />
              <div className="min-w-0">
                <p className="line-clamp-2 text-sm leading-5 font-semibold text-foreground">{judul}</p>
                <p className="mt-0.5 line-clamp-2 text-xs leading-4 text-muted-foreground">{teks}</p>
                <p className="mt-1 truncate text-xs text-muted-foreground">{host}</p>
              </div>
            </div>
            <p className="truncate px-1.5 pt-1.5 text-sm text-info-text underline">https://{host}</p>
          </div>
        </div>
      </figure>
      <figure className="flex flex-col gap-2">
        <figcaption className="text-xs font-semibold text-muted-foreground">Di hasil pencarian Google</figcaption>
        <div className="rounded-xl bg-surface p-4 ring-1 ring-foreground/10">
          <p className="truncate text-xs text-label">{host}</p>
          <p className="mt-0.5 line-clamp-1 text-lg leading-7 text-info-text">{judul}</p>
          <p className="mt-0.5 text-sm leading-5 text-label">{ringkas(teks, 160)}</p>
        </div>
      </figure>
    </div>
  );
}
