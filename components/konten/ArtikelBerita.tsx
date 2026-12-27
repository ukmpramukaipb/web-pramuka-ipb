import { Gerigi, TautanPanah, Wadah } from "@/components/publik/bagian";
import { tanggalBerita } from "@/components/publik/kartu";
import { type FotoTampil, GaleriFoto } from "./GaleriFoto";
import { IsiBerita } from "./IsiBerita";

export interface DataArtikel {
  judul: string;
  /** ISO. */
  terbitPada: string;
  /** HTML yang sudah disaring. */
  isiHtml: string;
  /** Foto pertama = sampul. */
  gambar: readonly FotoTampil[];
}

/**
 * Tampilan satu berita seperti di situs: judul, tanggal, sampul, isi, lalu foto kegiatan lainnya. Dipakai halaman
 * publik, halaman pratinjau pengurus, dan pratinjau di dalam editor sehingga ketiganya identik.
 */
export function ArtikelBerita({ data, kembali = true, catatan }: { data: DataArtikel; kembali?: boolean; catatan?: React.ReactNode }) {
  return (
    <article>
      <header className="border-b border-border bg-surface">
        <Wadah className="py-8 sm:py-12">
          {catatan}
          {kembali ? (
            <TautanPanah href="/kegiatan" className="-ml-1 [&>span:last-child]:hidden">
              <span aria-hidden="true">←&nbsp;</span>
              Semua kegiatan dan berita
            </TautanPanah>
          ) : null}
          <time dateTime={data.terbitPada} className="nums mt-4 block text-sm font-medium text-muted-foreground">
            {tanggalBerita(data.terbitPada)}
          </time>
          <h1 className="masuk mt-2 max-w-[28ch] text-3xl leading-[1.1] font-bold tracking-tight text-balance text-gudep-950 sm:text-4xl lg:text-5xl">{data.judul || "Judul berita"}</h1>
        </Wadah>
        <Gerigi />
      </header>
      <Wadah className="py-10 sm:py-14">
        <div className="mx-auto max-w-[68ch]">
          <GaleriFoto foto={data.gambar} judul={data.judul} sampul>
            {data.isiHtml ? <IsiBerita html={data.isiHtml} /> : <p className="text-base text-muted-foreground">Isi berita belum ditulis.</p>}
          </GaleriFoto>
        </div>
      </Wadah>
    </article>
  );
}
