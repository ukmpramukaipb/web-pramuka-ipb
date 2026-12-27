import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";

import { JudulHalaman, Wadah } from "@/components/publik/bagian";
import { TombolWhatsApp } from "@/components/situs/publik";
import { Button } from "@/components/ui/button";
import { infoKontak } from "@/lib/services/publik";
import { ambilSitus } from "@/lib/services/situs";
import { alamatLengkap, formatNomorTampil, pecahBaris, tautanBukaPeta, tautanSematPeta, tautanTelepon } from "@/lib/services/situs/teks";
import { buatMetadata } from "@/lib/seo";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { identitas, kontak } = await ambilSitus();
  const alamat = [kontak.alamatJalan, kontak.kota].filter(Boolean).join(", ");
  const lewat = kontak.whatsapp ? "WhatsApp, email, atau media sosial resmi" : "email atau media sosial resmi";
  return buatMetadata({
    judul: "Kontak",
    deskripsi: `Hubungi sekretariat ${identitas.namaSitus} University di ${alamat}, lewat ${lewat}.`,
    path: "/kontak",
    namaSitus: identitas.namaSitus,
  });
}

const judulKecil = "text-sm font-semibold text-muted-foreground";

export default async function Page() {
  const [k, { identitas, kontak }] = await Promise.all([infoKontak(), ambilSitus()]);
  const sosial = [
    { nama: "Instagram", href: k.instagram },
    { nama: "YouTube", href: k.youtube },
    { nama: "TikTok", href: k.tiktok },
    { nama: "Facebook", href: k.facebook },
  ].filter((s) => s.href);
  const jam = pecahBaris(kontak.jamLayanan);
  const peta = tautanBukaPeta(kontak);
  const sematan = kontak.tampilkanPeta ? tautanSematPeta(kontak) : null;
  const kotaProvinsi = [kontak.kota, kontak.provinsi].filter(Boolean).join(", ");
  const saluran = [kontak.whatsapp ? "WhatsApp" : null, "email", "media sosial resmi"].filter(Boolean) as string[];
  const lewat = saluran.length > 2 ? `${saluran.slice(0, -1).join(", ")}, atau ${saluran.at(-1)}` : saluran.join(" atau ");

  return (
    <>
      <JudulHalaman judul="Kontak sekretariat" pengantar={`Pertanyaan tentang pendaftaran, kerja sama, atau kegiatan racana dapat dikirim lewat ${lewat}.`} />
      <section aria-label="Cara menghubungi kami">
        <Wadah className="grid gap-12 py-12 sm:py-16 lg:grid-cols-[1.2fr_0.8fr] lg:gap-20">
          <div className="flex min-w-0 flex-col gap-10">
            {kontak.whatsapp ? (
              <div>
                <h2 className={judulKecil}>WhatsApp sekretariat</h2>
                <p className="nums mt-2 text-2xl font-bold tracking-tight text-gudep-950 sm:text-3xl">{formatNomorTampil(kontak.whatsapp)}</p>
                <TombolWhatsApp nomor={kontak.whatsapp} namaSitus={identitas.namaSitus} className="mt-4 w-full sm:w-auto" />
              </div>
            ) : null}
            <div>
              <h2 className={judulKecil}>Email</h2>
              <a
                href={`mailto:${k.emailPublik}`}
                className="mt-2 inline-block rounded-sm text-2xl font-bold tracking-tight break-all text-primary underline decoration-2 underline-offset-8 hover:text-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:text-3xl"
              >
                {k.emailPublik}
              </a>
            </div>
            {kontak.telepon ? (
              <div>
                <h2 className={judulKecil}>Telepon</h2>
                <a
                  href={tautanTelepon(kontak.telepon)}
                  className="nums mt-2 inline-flex min-h-11 items-center rounded-sm text-xl font-bold tracking-tight text-primary underline decoration-2 underline-offset-8 hover:text-primary-hover focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:text-2xl"
                >
                  {kontak.telepon}
                </a>
              </div>
            ) : null}
            <div>
              <h2 className={judulKecil}>Media sosial</h2>
              {sosial.length > 0 ? (
                <ul className="mt-2 flex flex-col">
                  {sosial.map((s) => (
                    <li key={s.nama} className="border-t border-border first:border-t-0">
                      <a
                        href={s.href}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="group/sosial flex min-h-14 items-center justify-between gap-4 rounded-sm py-3 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        <span className="text-lg font-semibold text-gudep-950 group-hover/sosial:text-primary">
                          {s.nama}
                          <span className="sr-only"> (buka di tab baru)</span>
                        </span>
                        <span className="min-w-0 truncate text-sm text-muted-foreground">{s.href.replace(/^https?:\/\/(www\.)?/, "")}</span>
                      </a>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="mt-2 text-sm text-label">Akun media sosial resmi belum ditautkan.</p>
              )}
            </div>
          </div>
          <aside className="flex min-w-0 flex-col gap-8">
            <div className="overflow-hidden rounded-xl bg-surface ring-1 ring-foreground/10">
              <div className="p-6">
                <h2 className="text-lg font-bold text-gudep-950">Sekretariat</h2>
                <address className="mt-2 text-base leading-7 break-words text-label not-italic">
                  {kontak.alamatJalan}
                  {kotaProvinsi ? (
                    <>
                      <br />
                      {kotaProvinsi}
                    </>
                  ) : null}
                </address>
                {jam.length > 0 ? (
                  <div className="mt-4">
                    <h3 className="text-sm font-semibold text-gudep-950">Jam layanan</h3>
                    <ul className="mt-1 text-sm leading-6 text-label">
                      {jam.map((j, i) => (
                        <li key={i}>{j}</li>
                      ))}
                    </ul>
                  </div>
                ) : null}
                <p className="nums mt-4 text-sm text-muted-foreground">Gugusdepan {identitas.gugusdepan}</p>
                {peta ? (
                  <Button asChild variant="outline" className="mt-4 w-full sm:w-auto">
                    <a href={peta} target="_blank" rel="noopener noreferrer">
                      <ExternalLink data-icon="inline-start" aria-hidden="true" />
                      Buka di Google Maps
                      <span className="sr-only"> (tab baru)</span>
                    </a>
                  </Button>
                ) : null}
              </div>
              {sematan ? (
                <iframe
                  src={sematan}
                  title={`Peta lokasi sekretariat: ${alamatLengkap(kontak)}`}
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                  className="block aspect-[4/3] w-full border-0 border-t border-border"
                />
              ) : null}
            </div>
            <div className="rounded-xl bg-hero p-6 text-white">
              <h2 className="text-lg font-bold">{k.pendaftaranDibuka ? "Pendaftaran dibuka" : "Pendaftaran ditutup"}</h2>
              <p className="mt-2 text-sm leading-6 text-anggrek-100">
                {k.pendaftaranDibuka ? "Mahasiswa IPB University dapat mendaftar sebagai Tamu Racana lewat formulir daring." : `Tanyakan jadwal gelombang berikutnya lewat ${lewat}.`}
              </p>
              {k.pendaftaranDibuka ? (
                <Button asChild variant="accent" className="mt-4">
                  <Link href="/daftar">Isi formulir pendaftaran</Link>
                </Button>
              ) : null}
            </div>
          </aside>
        </Wadah>
      </section>
    </>
  );
}
