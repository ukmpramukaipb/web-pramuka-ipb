"use client";

/**
 * Foto berita/galeri dengan tampilan foto besar (lightbox). Setiap foto adalah tombol; lightbox bisa dipakai dengan
 * jari (geser kiri/kanan), tombol besar Sebelumnya/Berikutnya, atau papan ketik (panah kiri/kanan, Esc untuk menutup).
 */
import { ChevronLeft, ChevronRight, X } from "lucide-react";
import Image from "next/image";
import { Dialog as DialogPrimitive } from "radix-ui";
import { useRef, useState } from "react";
import { cn } from "@/lib/utils";

export interface FotoTampil {
  url: string;
  urlKecil: string;
  keterangan: string;
  alt: string;
  lebar: number | null;
  tinggi: number | null;
}

/** Rasio sampul mengikuti foto, dibatasi antara potret 4:5 dan lebar 2:1 agar tidak terlalu tinggi atau gepeng. */
function rasioSampul(f: FotoTampil): string {
  if (!f.lebar || !f.tinggi) return "16 / 10";
  const r = Math.min(2, Math.max(0.8, f.lebar / f.tinggi));
  return `${r}`;
}

function Lightbox({ foto, indeks, judul, onIndeks, onTutup, pemicu }: { foto: readonly FotoTampil[]; indeks: number | null; judul: string; onIndeks: (i: number) => void; onTutup: () => void; pemicu: React.RefObject<HTMLElement | null> }) {
  const awalGeser = useRef<number | null>(null);
  const f = indeks === null ? null : foto[indeks];
  const banyak = foto.length > 1;
  const ke = (arah: 1 | -1) => {
    if (indeks === null || !banyak) return;
    onIndeks((indeks + arah + foto.length) % foto.length);
  };
  return (
    <DialogPrimitive.Root open={f !== null && f !== undefined} onOpenChange={(o) => (o ? null : onTutup())}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-gudep-950/95 data-open:animate-in data-open:fade-in-0 data-closed:animate-out data-closed:fade-out-0" />
        <DialogPrimitive.Content
          className="fixed inset-0 z-50 flex flex-col text-abu-50 outline-none"
          onCloseAutoFocus={(e) => {
            // Tanpa DialogTrigger, kembalikan fokus ke foto yang tadi dibuka (WCAG 2.4.3).
            e.preventDefault();
            pemicu.current?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") {
              e.preventDefault();
              ke(1);
            } else if (e.key === "ArrowLeft") {
              e.preventDefault();
              ke(-1);
            }
          }}
          aria-describedby={f?.keterangan ? "lightbox-keterangan" : undefined}
        >
          <div className="flex items-center justify-between gap-3 px-3 py-2 sm:px-5">
            <DialogPrimitive.Title className="min-w-0 truncate text-sm font-semibold">{judul}</DialogPrimitive.Title>
            <div className="flex items-center gap-3">
              {banyak && indeks !== null ? (
                <p className="nums text-sm text-abu-200" aria-live="polite">
                  Foto {indeks + 1} dari {foto.length}
                </p>
              ) : null}
              <DialogPrimitive.Close className="inline-flex size-12 items-center justify-center rounded-full bg-abu-50/10 text-abu-50 transition-colors hover:bg-abu-50/20 focus-visible:ring-2 focus-visible:ring-kencana-400 focus-visible:outline-none">
                <X className="size-6" aria-hidden="true" />
                <span className="sr-only">Tutup foto</span>
              </DialogPrimitive.Close>
            </div>
          </div>
          <div
            className="relative flex min-h-0 flex-1 touch-pan-y items-center justify-center px-2 select-none sm:px-20"
            onPointerDown={(e) => {
              awalGeser.current = e.clientX;
            }}
            onPointerUp={(e) => {
              if (awalGeser.current === null) return;
              const dx = e.clientX - awalGeser.current;
              awalGeser.current = null;
              if (Math.abs(dx) > 50) ke(dx < 0 ? 1 : -1);
            }}
          >
            {f ? (
              <Image
                key={f.url}
                src={f.url}
                alt={f.alt}
                width={f.lebar ?? 1600}
                height={f.tinggi ?? 1200}
                unoptimized
                draggable={false}
                className="h-auto max-h-full w-auto max-w-full rounded-md object-contain"
                style={{ maxHeight: "calc(100dvh - 11rem)" }}
              />
            ) : null}
            {banyak ? (
              <>
                <button
                  type="button"
                  onClick={() => ke(-1)}
                  className="absolute top-1/2 left-2 hidden size-14 -translate-y-1/2 items-center justify-center rounded-full bg-abu-50/10 text-abu-50 transition-colors hover:bg-abu-50/20 focus-visible:ring-2 focus-visible:ring-kencana-400 focus-visible:outline-none sm:inline-flex"
                >
                  <ChevronLeft className="size-7" aria-hidden="true" />
                  <span className="sr-only">Foto sebelumnya</span>
                </button>
                <button
                  type="button"
                  onClick={() => ke(1)}
                  className="absolute top-1/2 right-2 hidden size-14 -translate-y-1/2 items-center justify-center rounded-full bg-abu-50/10 text-abu-50 transition-colors hover:bg-abu-50/20 focus-visible:ring-2 focus-visible:ring-kencana-400 focus-visible:outline-none sm:inline-flex"
                >
                  <ChevronRight className="size-7" aria-hidden="true" />
                  <span className="sr-only">Foto berikutnya</span>
                </button>
              </>
            ) : null}
          </div>
          <div className="flex flex-col gap-3 px-4 pt-3 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-6">
            {f?.keterangan ? (
              <p id="lightbox-keterangan" className="mx-auto max-w-[68ch] text-center text-sm leading-6 text-abu-100 sm:text-base">
                {f.keterangan}
              </p>
            ) : null}
            {banyak ? (
              <div className="grid grid-cols-2 gap-3 sm:hidden">
                <button type="button" onClick={() => ke(-1)} className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-abu-50/10 text-sm font-semibold text-abu-50 focus-visible:ring-2 focus-visible:ring-kencana-400 focus-visible:outline-none">
                  <ChevronLeft className="size-5" aria-hidden="true" />
                  Sebelumnya
                </button>
                <button type="button" onClick={() => ke(1)} className="inline-flex h-12 items-center justify-center gap-2 rounded-lg bg-abu-50/10 text-sm font-semibold text-abu-50 focus-visible:ring-2 focus-visible:ring-kencana-400 focus-visible:outline-none">
                  Berikutnya
                  <ChevronRight className="size-5" aria-hidden="true" />
                </button>
              </div>
            ) : null}
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

function TombolFoto({ f, nomor, total, onBuka, className, sizes, priority, rasio, besar = false }: { f: FotoTampil; nomor: number; total: number; onBuka: (el: HTMLElement) => void; className?: string; sizes: string; priority?: boolean; rasio?: string; besar?: boolean }) {
  return (
    <button
      type="button"
      onClick={(e) => onBuka(e.currentTarget)}
      className={cn("group/foto relative block w-full overflow-hidden rounded-lg bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:outline-none", className)}
      style={rasio ? { aspectRatio: rasio } : undefined}
    >
      <Image
        src={besar ? f.url : f.urlKecil}
        alt=""
        fill
        unoptimized
        priority={priority}
        loading={priority ? undefined : "lazy"}
        sizes={sizes}
        className="object-cover transition-transform duration-300 ease-out-racana group-hover/foto:scale-[1.03]"
      />
      <span className="sr-only">
        Buka foto {nomor} dari {total}: {f.alt}
      </span>
    </button>
  );
}

/**
 * `sampul` = foto pertama tampil besar mengikuti rasionya (artikel berita), sisanya kisi "Foto kegiatan".
 * Tanpa `sampul` = kisi album (galeri).
 */
export function GaleriFoto({ foto, judul, sampul = false, className, children }: { foto: readonly FotoTampil[]; judul: string; sampul?: boolean; className?: string; children?: React.ReactNode }) {
  const [bukaIndeks, setBukaIndeks] = useState<number | null>(null);
  const pemicu = useRef<HTMLElement | null>(null);
  // Elemen yang ditekan (bukan document.activeElement: Safari tidak memfokuskan tombol saat diketuk).
  const setBuka = (i: number, el: HTMLElement) => {
    pemicu.current = el;
    setBukaIndeks(i);
  };
  const [utama, ...lain] = foto;
  const kisi = sampul ? lain : foto;
  const geser = sampul ? 1 : 0;
  return (
    <>
      {sampul && utama ? (
        <figure className="mb-8">
          <TombolFoto f={utama} nomor={1} total={foto.length} onBuka={(el) => setBuka(0, el)} rasio={rasioSampul(utama)} besar sizes="(min-width: 1024px) 68ch, 100vw" priority className="rounded-xl" />
          {utama.keterangan ? <figcaption className="mt-2 text-sm leading-6 text-muted-foreground">{utama.keterangan}</figcaption> : null}
        </figure>
      ) : null}
      {children}
      {kisi.length > 0 ? (
        <div className={cn(sampul && "mt-12 border-t border-border pt-8", className)}>
          {sampul ? <h2 className="mb-4 text-xl font-bold tracking-tight text-gudep-950">Foto kegiatan</h2> : null}
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {kisi.map((f, i) => {
              const besar = !sampul && i === 0 && kisi.length > 2;
              return (
                <li key={f.url} className={cn("flex flex-col gap-1.5", besar ? "col-span-2 row-span-2" : "")}>
                  <TombolFoto
                    f={f}
                    nomor={i + geser + 1}
                    total={foto.length}
                    onBuka={(el) => setBuka(i + geser, el)}
                    besar={besar}
                    className={besar ? "aspect-square sm:aspect-[4/3]" : "aspect-square"}
                    sizes={besar ? "(min-width: 1024px) 560px, 100vw" : "(min-width: 1024px) 280px, 50vw"}
                  />
                  {f.keterangan ? <p className="line-clamp-2 text-xs leading-5 text-muted-foreground">{f.keterangan}</p> : null}
                </li>
              );
            })}
          </ul>
        </div>
      ) : null}
      <Lightbox foto={foto} indeks={bukaIndeks} judul={judul} onIndeks={setBukaIndeks} onTutup={() => setBukaIndeks(null)} pemicu={pemicu} />
    </>
  );
}
