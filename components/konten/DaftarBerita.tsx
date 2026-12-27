import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { Wadah } from "@/components/publik/bagian";
import { KartuBerita } from "@/components/publik/kartu";
import type { BeritaPublik } from "@/lib/services/konten";
import { cn } from "@/lib/utils";

/** Alamat halaman daftar berita: halaman 1 = `/kegiatan`. */
export const hrefHalaman = (n: number) => (n <= 1 ? "/kegiatan" : `/kegiatan/halaman/${n}`);

const kelasTombol =
  "inline-flex h-12 min-w-12 items-center justify-center gap-2 rounded-lg px-4 text-sm font-semibold ring-1 ring-foreground/15 transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none";

function NavHalaman({ halaman, jumlahHalaman }: { halaman: number; jumlahHalaman: number }) {
  if (jumlahHalaman <= 1) return null;
  return (
    <nav aria-label="Halaman daftar berita" className="mt-12 flex flex-wrap items-center justify-between gap-3">
      {halaman > 1 ? (
        <Link href={hrefHalaman(halaman - 1)} rel="prev" className={cn(kelasTombol, "bg-surface text-primary hover:bg-primary-subtle")}>
          <ChevronLeft className="size-4" aria-hidden="true" />
          Berita lebih baru
        </Link>
      ) : (
        <span aria-hidden="true" />
      )}
      <p className="nums text-sm font-medium text-label">
        Halaman {halaman} dari {jumlahHalaman}
      </p>
      {halaman < jumlahHalaman ? (
        <Link href={hrefHalaman(halaman + 1)} rel="next" className={cn(kelasTombol, "bg-surface text-primary hover:bg-primary-subtle")}>
          Berita lebih lama
          <ChevronRight className="size-4" aria-hidden="true" />
        </Link>
      ) : (
        <span aria-hidden="true" />
      )}
    </nav>
  );
}

/** Daftar berita satu halaman: halaman pertama menonjolkan berita terbaru, halaman berikutnya kisi biasa. */
export function DaftarBerita({ berita, halaman, jumlahHalaman, total }: { berita: readonly BeritaPublik[]; halaman: number; jumlahHalaman: number; total: number }) {
  const [utama, ...sisa] = berita;
  const sorot = halaman === 1 && utama;
  const kisi = sorot ? sisa : berita;
  return (
    <section aria-label="Daftar berita">
      <Wadah className="py-12 sm:py-16">
        {berita.length > 0 ? (
          <div className="flex flex-col gap-8">
            {sorot ? (
              <div className="grid gap-6 lg:grid-cols-[1.3fr_1fr] lg:gap-10">
                <KartuBerita berita={utama} besar heading="h2" />
                <div className="hidden flex-col justify-center lg:flex">
                  <p className="text-sm font-semibold text-primary">Terbaru</p>
                  <p className="nums mt-2 text-sm leading-6 text-label">{total} berita terbit. Berita diurutkan dari yang paling baru.</p>
                </div>
              </div>
            ) : null}
            {kisi.length > 0 ? (
              <ul className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
                {kisi.map((b) => (
                  <li key={b.id} className="flex">
                    <KartuBerita berita={b} className="w-full" heading="h2" />
                  </li>
                ))}
              </ul>
            ) : null}
            <NavHalaman halaman={halaman} jumlahHalaman={jumlahHalaman} />
          </div>
        ) : (
          <p className="max-w-[56ch] rounded-xl bg-surface p-6 text-sm leading-6 text-label ring-1 ring-foreground/10">
            Belum ada berita yang terbit. Kabar kegiatan akan tampil di halaman ini setelah Bidang Huminfo menerbitkannya.
          </p>
        )}
      </Wadah>
    </section>
  );
}
