import Image from "next/image";
import Link from "next/link";
import { GaleriFoto } from "@/components/konten/GaleriFoto";
import { fmtTanggal } from "@/lib/format";
import type { BeritaPublik, GaleriPublik } from "@/lib/services/konten";
import { cn } from "@/lib/utils";

const BULAN = new Intl.DateTimeFormat("id-ID", { month: "short", year: "numeric", timeZone: "Asia/Jakarta" });
const HARI = new Intl.DateTimeFormat("id-ID", { day: "2-digit", timeZone: "Asia/Jakarta" });

/** Blok tanggal besar sebagai pengganti gambar saat berita belum punya foto. */
function BlokTanggal({ iso, className }: { iso: string; className?: string }) {
  const d = new Date(iso);
  return (
    <div className={cn("flex flex-col items-start justify-end bg-primary-subtle p-5 text-primary", className)} aria-hidden="true">
      <span className="nums text-5xl leading-none font-bold tracking-tight sm:text-6xl">{HARI.format(d)}</span>
      <span className="mt-1 text-sm font-semibold text-anggrek-800">{BULAN.format(d)}</span>
    </div>
  );
}

/** Tanggal berita menurut WIB (berita pukul 06.00 WIB tidak bergeser ke hari sebelumnya). */
export function tanggalBerita(iso: string): string {
  const t = new Date(iso).getTime();
  return fmtTanggal(Number.isNaN(t) ? iso.slice(0, 10) : new Date(t + 7 * 3_600_000).toISOString().slice(0, 10));
}

/** Kartu berita: gambar atau blok tanggal, judul, ringkasan. Seluruh kartu satu tautan. */
export function KartuBerita({ berita, besar = false, className, heading: Judul = "h3" }: { berita: BeritaPublik; besar?: boolean; className?: string; heading?: "h2" | "h3" }) {
  return (
    <article className={cn("group/kartu relative flex flex-col overflow-hidden rounded-xl bg-surface ring-1 ring-foreground/10 transition-[transform,box-shadow] duration-200 ease-out-racana hover:-translate-y-0.5 hover:shadow-raised", className)}>
      <div className={cn("relative overflow-hidden", berita.gambarUrl ? (besar ? "aspect-[16/10]" : "aspect-[16/9]") : "h-36 sm:h-44")}>
        {berita.gambarUrl ? (
          <Image
            src={besar ? berita.gambarUrl : (berita.gambarKecilUrl ?? berita.gambarUrl)}
            alt=""
            fill
            unoptimized
            sizes="(min-width: 1024px) 560px, 100vw"
            className="object-cover transition-transform duration-300 ease-out-racana group-hover/kartu:scale-[1.03]"
          />
        ) : (
          <BlokTanggal iso={berita.terbitPada} className="absolute inset-0" />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <time dateTime={berita.terbitPada} className="nums text-xs font-medium text-muted-foreground">
          {tanggalBerita(berita.terbitPada)}
        </time>
        <Judul className={cn("font-bold tracking-tight text-gudep-950", besar ? "text-xl leading-snug sm:text-2xl" : "text-lg leading-snug")}>
          <Link
            href={`/kegiatan/${berita.slug}`}
            className="rounded-sm after:absolute after:inset-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {berita.judul}
          </Link>
        </Judul>
        <p className="text-sm leading-6 text-label">{berita.ringkasan}</p>
      </div>
    </article>
  );
}

/** Baris berita ringkas (tanpa gambar) untuk daftar samping. */
export function BarisBerita({ berita }: { berita: BeritaPublik }) {
  return (
    <article className="group/baris relative flex gap-4 border-t border-border py-5 first:border-t-0 first:pt-0">
      <div className="nums flex w-14 shrink-0 flex-col items-start">
        <span className="text-3xl leading-none font-bold text-primary">{HARI.format(new Date(berita.terbitPada))}</span>
        <span className="mt-1 text-xs font-semibold text-muted-foreground">{BULAN.format(new Date(berita.terbitPada))}</span>
      </div>
      <div className="min-w-0">
        <h3 className="text-base leading-snug font-bold tracking-tight text-gudep-950">
          <Link
            href={`/kegiatan/${berita.slug}`}
            className="rounded-sm underline-offset-4 group-hover/baris:underline after:absolute after:inset-0 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
          >
            {berita.judul}
          </Link>
        </h3>
        <p className="mt-1 line-clamp-2 text-sm leading-6 text-label">{berita.ringkasan}</p>
      </div>
    </article>
  );
}

/** Satu album galeri: judul, tanggal, deskripsi, lalu foto bila ada. */
export function AlbumGaleri({ album }: { album: GaleriPublik }) {
  return (
    <section aria-labelledby={`album-${album.id}`} className="grid gap-6 border-t border-border py-10 first:border-t-0 first:pt-0 lg:grid-cols-[minmax(0,320px)_1fr] lg:gap-10">
      <div>
        <time dateTime={album.terbitPada} className="nums text-xs font-medium text-muted-foreground">
          {tanggalBerita(album.terbitPada)}
        </time>
        <h2 id={`album-${album.id}`} className="mt-1 text-xl leading-snug font-bold tracking-tight text-gudep-950 sm:text-2xl">
          {album.judul}
        </h2>
        {album.deskripsi ? <p className="mt-2 text-sm leading-6 whitespace-pre-line text-label">{album.deskripsi}</p> : null}
        <p className="nums mt-3 text-xs font-medium text-muted-foreground">{album.foto.length > 0 ? `${album.foto.length} foto` : "Foto belum diunggah"}</p>
        {album.foto.length > 0 ? <p className="mt-1 text-xs text-muted-foreground">Ketuk foto untuk melihat ukuran besar.</p> : null}
      </div>
      {album.foto.length > 0 ? <GaleriFoto foto={album.foto} judul={album.judul} /> : null}
    </section>
  );
}
