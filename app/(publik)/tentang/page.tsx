import type { Metadata } from "next";

import { JudulHalaman, TautanPanah, Wadah } from "@/components/publik/bagian";
import { PengantarHalaman } from "@/components/situs/publik";
import { ambilSitus } from "@/lib/services/situs";
import { denganTitik, sambungKalimat } from "@/lib/services/situs/teks";
import { buatMetadata } from "@/lib/seo";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { identitas } = await ambilSitus();
  return buatMetadata({
    judul: "Tentang Kami",
    deskripsi: `Kenali ${identitas.tagline}: dua racana, ${identitas.racanaPutra} dan ${identitas.racanaPutri}, Gugusdepan ${identitas.gugusdepan}.`,
    path: "/tentang",
    namaSitus: identitas.namaSitus,
  });
}

const BAGIAN = [
  { href: "/tentang/sejarah", judul: "Sejarah", isi: "Tonggak yang tercatat dalam Adat Racana." },
  { href: "/tentang/visi-misi", judul: "Visi dan misi", isi: "Arah racana sebagai pusat pembinaan Pramuka pertanian." },
  { href: "/tentang/lambang-adat", judul: "Lambang dan adat", isi: "Makna logo, lambang racana, dan nama kedua racana." },
  { href: "/tentang/struktur", judul: "Struktur organisasi", isi: "Pengurus periode berjalan beserta jabatannya." },
] as const;

export default async function Page() {
  const { identitas, tentang } = await ambilSitus();
  const racana = [
    { nama: identitas.racanaPutra, untuk: "Racana putra", arti: tentang.artiPutra },
    { nama: identitas.racanaPutri, untuk: "Racana putri", arti: tentang.artiPutri },
  ];
  return (
    <>
      <JudulHalaman judul={tentang.judul}>
        <PengantarHalaman teks={tentang.ringkasan} />
      </JudulHalaman>
      <section aria-labelledby="judul-racana">
        <Wadah className="py-12 sm:py-16">
          <h2 id="judul-racana" className="text-2xl font-bold tracking-tight text-gudep-950 sm:text-3xl">
            Dua racana
          </h2>
          <ul className="mt-8 grid gap-6 md:grid-cols-2">
            {racana.map((r) => (
              <li key={r.untuk} className="rounded-xl bg-surface p-6 ring-1 ring-foreground/10 sm:p-8">
                <p className="text-sm font-semibold text-primary">{r.untuk}</p>
                <h3 className="mt-1 text-2xl font-bold tracking-tight break-words text-gudep-950">{r.nama}</h3>
                {r.arti ? (
                  <p className="mt-3 text-base leading-7 text-label">
                    Nama ini berarti <span className="font-semibold text-gudep-950">{denganTitik(sambungKalimat(r.arti))}</span>
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </Wadah>
      </section>
      <section aria-labelledby="judul-jelajah" className="bg-surface">
        <Wadah className="py-12 sm:py-16">
          <h2 id="judul-jelajah" className="text-2xl font-bold tracking-tight text-gudep-950 sm:text-3xl">
            Baca lebih lanjut
          </h2>
          <ul className="mt-6 grid gap-x-10 sm:grid-cols-2">
            {BAGIAN.map((b) => (
              <li key={b.href} className="flex flex-col items-start border-t border-border py-5">
                <h3 className="text-lg font-bold tracking-tight text-gudep-950">{b.judul}</h3>
                <p className="mt-1 text-sm leading-6 text-label">{b.isi}</p>
                <TautanPanah href={b.href} className="mt-1">
                  Buka {b.judul.toLowerCase()}
                </TautanPanah>
              </li>
            ))}
          </ul>
        </Wadah>
      </section>
    </>
  );
}
