import type { Metadata } from "next";

import { JudulHalaman, Wadah } from "@/components/publik/bagian";
import { CatatanContohPengurus } from "@/components/situs/CatatanContohPengurus";
import { Paragraf, PengantarHalaman } from "@/components/situs/publik";
import { ambilSitus, infoBagian, masihBawaan } from "@/lib/services/situs";
import { ringkas, sambungKalimat } from "@/lib/services/situs/teks";
import { buatMetadata } from "@/lib/seo";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { identitas, visiMisi } = await ambilSitus();
  return buatMetadata({
    judul: "Visi dan Misi",
    deskripsi: ringkas(`Visi ${identitas.namaSitus} University: ${sambungKalimat(visiMisi.visi)}`),
    path: "/tentang/visi-misi",
    namaSitus: identitas.namaSitus,
  });
}

export default async function Page() {
  const { visiMisi } = await ambilSitus();
  return (
    <>
      <JudulHalaman judul="Visi dan misi">
        <PengantarHalaman teks={visiMisi.pengantar} />
      </JudulHalaman>
      <section aria-labelledby="judul-visi">
        <Wadah className="grid gap-8 py-12 sm:py-16 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <h2 id="judul-visi" className="text-2xl font-bold tracking-tight text-gudep-950 sm:text-3xl">
            Visi
          </h2>
          <div className="max-w-[40ch]">
            <Paragraf teks={visiMisi.visi} className="text-2xl leading-snug font-semibold tracking-tight text-gudep-950 sm:text-3xl sm:leading-snug" />
          </div>
        </Wadah>
      </section>
      {visiMisi.misi.length > 0 || masihBawaan(visiMisi) ? (
        <section aria-labelledby="judul-misi" className="bg-surface">
          <Wadah className="grid gap-8 py-12 sm:py-16 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
            <h2 id="judul-misi" className="text-2xl font-bold tracking-tight text-gudep-950 sm:text-3xl">
              Misi
            </h2>
            <div>
              <ol className="flex flex-col">
                {visiMisi.misi.map((m, i) => (
                  <li key={`${i}-${m.slice(0, 24)}`} className="grid grid-cols-[2.5rem_1fr] gap-3 border-t border-border py-4 first:border-t-0 first:pt-0">
                    <span className="nums text-lg leading-7 font-bold text-kencana-700" aria-hidden="true">
                      {i + 1}
                    </span>
                    <p className="text-base leading-7 whitespace-pre-line text-label">{m}</p>
                  </li>
                ))}
              </ol>
              {masihBawaan(visiMisi) ? (
                <CatatanContohPengurus slug={infoBagian("visiMisi").slug} className="mt-6">
                  Rumusan misi di atas disusun dari isi Adat Racana sebagai contoh. Ganti dengan rumusan misi resmi.
                </CatatanContohPengurus>
              ) : null}
            </div>
          </Wadah>
        </section>
      ) : null}
    </>
  );
}
