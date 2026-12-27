import type { Metadata } from "next";

import { JudulHalaman, LogoLengkap, Wadah } from "@/components/publik/bagian";
import { CatatanContohPengurus } from "@/components/situs/CatatanContohPengurus";
import { Paragraf, PengantarHalaman } from "@/components/situs/publik";
import { ambilSitus, infoBagian, masihBawaan } from "@/lib/services/situs";
import { denganTitik } from "@/lib/services/situs/teks";
import { buatMetadata } from "@/lib/seo";
import { cn } from "@/lib/utils";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { identitas } = await ambilSitus();
  return buatMetadata({
    judul: "Lambang dan Adat Racana",
    deskripsi: `Unsur logo ${identitas.namaSitus}, makna warna lambang racana menurut Adat Racana 2025/2026, serta arti nama ${identitas.racanaPutra} dan ${identitas.racanaPutri}.`,
    path: "/tentang/lambang-adat",
    namaSitus: identitas.namaSitus,
  });
}

/** Warna lambang racana menurut Adat (fakta resmi); penanda warna memakai token palet, bukan hex. */
const WARNA_LAMBANG: readonly { warna: string; swatch: string; bagian: string; makna: string }[] = [
  { warna: "Merah", swatch: "bg-tunas-600", bagian: "Tunas kelapa", makna: "Berani beraksi, hangat berinteraksi." },
  { warna: "Kuning", swatch: "bg-kencana-500", bagian: "Lambang IPB", makna: "Agung dan berderajat mulia." },
  { warna: "Abu-abu", swatch: "bg-abu-500", bagian: "Buku", makna: "Kesetaraan dan toleransi." },
  { warna: "Hitam", swatch: "bg-gudep-950", bagian: "Nomor gugusdepan", makna: "Keteguhan hati dan ketegasan." },
  { warna: "Hijau", swatch: "bg-daun-600", bagian: "Gunung Salak", makna: "Jawa Barat yang makmur dan subur." },
  { warna: "Biru dan putih", swatch: "bg-tirta-600", bagian: "Gelombang air", makna: "Keterbukaan dan keyakinan pada IPTEK." },
  { warna: "Hijau", swatch: "bg-daun-600", bagian: "Daun", makna: "Pedoman hidup anggota Pramuka." },
  { warna: "Kuning keemasan", swatch: "bg-kencana-400", bagian: "Latar", makna: "Kejayaan." },
  { warna: "Ungu", swatch: "bg-kirana-500", bagian: "Matahari dan bunga", makna: "Gerakan kepanduan dunia (WOSM)." },
];

export default async function Page() {
  const { identitas, tentang, lambang } = await ambilSitus();
  const nama = [
    { nama: identitas.racanaPutra, arti: tentang.artiPutra, untuk: "Racana putra" },
    { nama: identitas.racanaPutri, arti: tentang.artiPutri, untuk: "Racana putri" },
  ];
  return (
    <>
      <JudulHalaman judul="Lambang dan adat racana">
        <PengantarHalaman teks={lambang.pengantar} />
      </JudulHalaman>

      <section aria-labelledby="judul-logo">
        <Wadah className="grid items-center gap-10 py-12 sm:py-16 lg:grid-cols-[minmax(0,360px)_1fr] lg:gap-20">
          <div className="mx-auto w-full max-w-sm rounded-modal bg-surface p-6 ring-1 ring-foreground/10 sm:p-8">
            <LogoLengkap />
          </div>
          <div className="min-w-0">
            <h2 id="judul-logo" className="text-2xl font-bold tracking-tight text-gudep-950 sm:text-3xl">
              Logo {identitas.namaSitus}
            </h2>
            {lambang.uraianLogo.trim() ? (
              <div className="mt-3 max-w-[56ch]">
                <Paragraf teks={lambang.uraianLogo} className="text-base leading-7 text-label" />
              </div>
            ) : null}
            {lambang.unsur.length > 0 ? (
              <dl className="mt-6 grid gap-x-8 sm:grid-cols-2">
                {lambang.unsur.map((u, i) => (
                  <div key={`${i}-${u.nama}`} className="border-t border-border py-4">
                    <dt className="text-base font-bold break-words text-gudep-950">{u.nama}</dt>
                    <dd className="mt-1 text-sm leading-6 whitespace-pre-line text-label">{u.makna}</dd>
                  </div>
                ))}
              </dl>
            ) : null}
            {masihBawaan(lambang) ? (
              <CatatanContohPengurus slug={infoBagian("lambang").slug} className="mt-2">
                Uraian di atas hanya menggambarkan bentuk logo. Tambahkan filosofi resmi tiap unsur setelah naskahnya disahkan.
              </CatatanContohPengurus>
            ) : null}
          </div>
        </Wadah>
      </section>

      <section aria-labelledby="judul-lambang" className="bg-surface">
        <Wadah className="py-12 sm:py-16">
          <h2 id="judul-lambang" className="text-2xl font-bold tracking-tight text-gudep-950 sm:text-3xl">
            Lambang racana menurut Adat
          </h2>
          {lambang.uraianAdat.trim() ? (
            <div className="mt-3 max-w-[64ch]">
              <Paragraf teks={lambang.uraianAdat} className="text-base leading-7 text-label" />
            </div>
          ) : null}
          <ul className="mt-8 grid gap-x-10 sm:grid-cols-2 lg:grid-cols-3">
            {WARNA_LAMBANG.map((w) => (
              <li key={`${w.warna}-${w.bagian}`} className="flex gap-3 border-t border-border py-4">
                <span aria-hidden="true" className={cn("mt-1 size-5 shrink-0 rounded-full ring-1 ring-foreground/20", w.swatch)} />
                <div>
                  <p className="text-sm font-bold text-gudep-950">
                    {w.warna} <span className="font-medium text-muted-foreground">· {w.bagian}</span>
                  </p>
                  <p className="mt-0.5 text-sm leading-6 text-label">{w.makna}</p>
                </div>
              </li>
            ))}
          </ul>
        </Wadah>
      </section>

      <section aria-labelledby="judul-nama">
        <Wadah className="grid gap-8 py-12 sm:py-16 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20">
          <h2 id="judul-nama" className="text-2xl font-bold tracking-tight text-gudep-950 sm:text-3xl">
            Nama kedua racana
          </h2>
          <dl className="grid gap-6 sm:grid-cols-2">
            {nama.map((r) => (
              <div key={r.untuk} className="rounded-xl bg-surface p-6 ring-1 ring-foreground/10">
                <dt className="text-lg font-bold break-words text-gudep-950">{r.nama}</dt>
                <dd className="mt-2 text-sm leading-6 text-label">
                  {r.arti ? `${denganTitik(r.arti)} ` : ""}
                  {r.untuk}.
                </dd>
              </div>
            ))}
          </dl>
        </Wadah>
      </section>
    </>
  );
}
