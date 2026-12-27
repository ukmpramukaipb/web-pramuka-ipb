import type { Metadata } from "next";

import { JudulHalaman, Wadah } from "@/components/publik/bagian";
import { CatatanContohPengurus } from "@/components/situs/CatatanContohPengurus";
import { Paragraf, PengantarHalaman } from "@/components/situs/publik";
import { ambilSitus, infoBagian, masihBawaan } from "@/lib/services/situs";
import { ringkas } from "@/lib/services/situs/teks";
import { buatMetadata } from "@/lib/seo";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { identitas, sejarah } = await ambilSitus();
  const deskripsi = masihBawaan(sejarah)
    ? `Tonggak sejarah racana ${identitas.namaSitus} University yang tercatat dalam Adat Racana: pengesahan lambang 1998 dan filosofinya 2019.`
    : ringkas(
        `Sejarah ${identitas.namaSitus}: ${sejarah.tonggak
          .slice(0, 3)
          .map((t) => `${t.tahun} ${t.judul}`)
          .join("; ")}.`,
      );
  return buatMetadata({ judul: `Sejarah ${identitas.namaSitus}`, deskripsi, path: "/tentang/sejarah", namaSitus: identitas.namaSitus });
}

export default async function Page() {
  const { identitas, sejarah } = await ambilSitus();
  return (
    <>
      <JudulHalaman judul={`Sejarah ${identitas.namaSitus}`}>
        <PengantarHalaman teks={sejarah.pengantar} />
      </JudulHalaman>
      <section aria-labelledby="judul-tonggak">
        <Wadah className="grid gap-10 py-12 sm:py-16 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <h2 id="judul-tonggak" className="text-2xl font-bold tracking-tight text-gudep-950 sm:text-3xl">
            Tonggak yang tercatat
          </h2>
          <div className="min-w-0">
            {sejarah.tonggak.length > 0 ? (
              // Ponsel: tahun di atas isi. Layar lebar: kolom tahun selebar tahun terpanjang (subgrid), tanpa menimpa isi.
              <ol className="flex flex-col sm:grid sm:grid-cols-[fit-content(12rem)_1fr] sm:gap-x-8">
                {sejarah.tonggak.map((t, i) => (
                  <li
                    key={`${t.tahun}-${i}`}
                    className="flex flex-col gap-1 border-t border-border py-6 first:border-t-0 first:pt-0 sm:col-span-2 sm:grid sm:grid-cols-subgrid sm:gap-1"
                  >
                    <span className="nums text-2xl leading-8 font-bold break-words text-primary sm:text-3xl sm:leading-9">{t.tahun}</span>
                    <div className="min-w-0">
                      <h3 className="text-lg leading-7 font-bold tracking-tight break-words text-gudep-950 sm:leading-9">{t.judul}</h3>
                      {t.keterangan ? (
                        <div className="mt-1">
                          <Paragraf teks={t.keterangan} className="text-base leading-7 text-label" />
                        </div>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="max-w-[56ch] rounded-xl bg-surface p-6 text-sm leading-6 text-label ring-1 ring-foreground/10">
                Tonggak sejarah racana belum ditulis. Bidang Huminfo akan menambahkannya.
              </p>
            )}
            {masihBawaan(sejarah) ? (
              <CatatanContohPengurus slug={infoBagian("sejarah").slug} className="mt-8">
                Kisah berdirinya racana, tokoh pendiri, dan perjalanan antarperiode belum tertulis. Ganti tonggak di atas dengan naskah sejarah resmi.
              </CatatanContohPengurus>
            ) : null}
          </div>
        </Wadah>
      </section>
      {sejarah.kisah.trim() ? (
        <section aria-labelledby="judul-kisah" className="bg-surface">
          <Wadah className="grid gap-8 py-12 sm:py-16 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
            <h2 id="judul-kisah" className="text-2xl font-bold tracking-tight text-gudep-950 sm:text-3xl">
              Kisah racana
            </h2>
            <div className="max-w-[68ch]">
              <Paragraf teks={sejarah.kisah} className="text-base leading-7 text-label" />
            </div>
          </Wadah>
        </section>
      ) : null}
    </>
  );
}
