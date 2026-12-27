import { Heptagon } from "@/components/patterns/Heptagon";
import { cn } from "@/lib/utils";

interface Props {
  skor: number;
  ambang: number;
  className?: string;
}

/**
 * Skor_Keaktifan dalam bingkai segi tujuh (bentuk Lambang_Racana). Fokus halaman: angka 44px/700/tabular.
 * Warna bingkai ikut status terhadap ambang, dengan teks "di atas/di bawah ambang" sebagai penanda non-warna.
 */
export function SkorMedali({ skor, ambang, className }: Props) {
  const aman = skor >= ambang;
  return (
    <div className={cn("flex items-center gap-4", className)}>
      <Heptagon className="size-28 shrink-0" shapeClassName={aman ? "fill-primary-subtle stroke-anggrek-300" : "fill-danger-subtle stroke-tunas-300"}>
        <span className="flex flex-col items-center leading-none">
          <span className={cn("nums text-4xl font-bold tracking-tight", aman ? "text-anggrek-700" : "text-danger-text")}>{skor}</span>
          <span className="mt-1 text-xs font-medium text-muted-foreground">dari 100</span>
        </span>
      </Heptagon>
      <div className="flex min-w-0 flex-col gap-1">
        <p className="text-sm font-medium text-muted-foreground">Skor Keaktifan</p>
        <p className="text-base font-semibold text-foreground">
          {aman ? <span className="nums">{skor - ambang} poin di atas ambang</span> : <span className="nums">{ambang - skor} poin di bawah ambang</span>}
        </p>
        <p className="nums text-xs text-muted-foreground">Ambang tidak aktif {ambang}</p>
      </div>
    </div>
  );
}
