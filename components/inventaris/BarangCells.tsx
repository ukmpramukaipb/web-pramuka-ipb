import { CircleAlert, CircleCheck, Package, TriangleAlert } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { type KondisiBarang, LABEL_KONDISI_BARANG } from "@/lib/domain/inventaris";

const NADA = { Baik: "success", Rusak_Ringan: "warning", Rusak_Berat: "danger" } as const;
const IKON = { Baik: CircleCheck, Rusak_Ringan: TriangleAlert, Rusak_Berat: CircleAlert } as const;

/** Kondisi barang: ikon + label + warna (Req 31.7). */
export function KondisiBadge({ kondisi }: { kondisi: KondisiBarang }) {
  const Ikon = IKON[kondisi];
  return (
    <Badge variant={NADA[kondisi]}>
      <Ikon data-icon="inline-start" aria-hidden="true" />
      {LABEL_KONDISI_BARANG[kondisi]}
    </Badge>
  );
}

/** Foto barang 48px; tanpa foto tampil ikon paket. */
export function FotoBarang({ id, nama, adaFoto }: { id: string; nama: string; adaFoto: boolean }) {
  return (
    <span className="grid size-12 shrink-0 place-items-center overflow-hidden rounded-lg bg-anggrek-50 ring-1 ring-foreground/10">
      {adaFoto ? (
        // eslint-disable-next-line @next/next/no-img-element -- foto bertanda tangan/privat lewat rute API, bukan aset statis
        <img src={`/api/inventaris/foto?id=${id}`} alt={`Foto ${nama}`} width={48} height={48} loading="lazy" className="size-full object-cover" />
      ) : (
        <Package className="size-5 text-anggrek-600" aria-hidden="true" />
      )}
    </span>
  );
}

/** Jumlah tersedia dari total; merah bila habis. */
export function StokLabel({ tersedia, total }: { tersedia: number; total: number }) {
  return (
    <span className="nums text-sm">
      <span className={tersedia <= 0 ? "font-semibold text-danger-text" : "font-semibold text-foreground"}>{tersedia}</span>
      <span className="text-muted-foreground"> / {total}</span>
    </span>
  );
}
