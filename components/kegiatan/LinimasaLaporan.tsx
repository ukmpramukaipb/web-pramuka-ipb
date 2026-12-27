import { Camera, Megaphone } from "lucide-react";
import { Timeline, type TimelineItem } from "@/components/patterns/Timeline";
import type { LaporanItem } from "@/lib/services/kegiatan";

/** Linimasa laporan perkembangan Kegiatan_Berlangsung (Req 10.6), dipakai Portal_Pengurus dan Portal_Pembina. */
export function LinimasaLaporan({ items }: { items: readonly LaporanItem[] }) {
  const timeline: TimelineItem[] = items.map((l) => ({
    id: l.id,
    title: l.kegiatanNama,
    time: l.waktu,
    actor: l.oleh ?? undefined,
    tone: "info",
    icon: Megaphone,
    description: (
      <div className="flex flex-col gap-2">
        <p className="whitespace-pre-line">{l.teks}</p>
        {l.fotoUrl ? (
          <a href={l.fotoUrl} target="_blank" rel="noopener noreferrer" className="inline-flex w-fit items-center gap-1.5 rounded text-xs font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <Camera className="size-3.5" aria-hidden="true" />
            Lihat foto
          </a>
        ) : l.adaFoto ? (
          <span className="inline-flex w-fit items-center gap-1.5 rounded-full bg-muted px-2 py-0.5 text-xs font-medium text-label">
            <Camera className="size-3.5" aria-hidden="true" />
            Foto terlampir
          </span>
        ) : null}
      </div>
    ),
  }));
  return <Timeline items={timeline} emptyTitle="Belum ada laporan perkembangan" emptyDescription="Ketua Reka Kerja menambahkan laporan beserta foto saat kegiatan berlangsung." />;
}
