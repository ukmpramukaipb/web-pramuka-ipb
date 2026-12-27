import type { Metadata } from "next";
import Link from "next/link";

import { BarisBerita, KartuBerita } from "@/components/publik/kartu";
import { Gerigi, JudulBagian, LambangBesar, LogoLengkap, TautanPanah, Wadah } from "@/components/publik/bagian";
import { Paragraf } from "@/components/situs/publik";
import { Button } from "@/components/ui/button";
import { getBeritaTerbit } from "@/lib/services/konten";
import { angkaRingkas, infoKontak } from "@/lib/services/publik";
import { ambilSitus } from "@/lib/services/situs";
import { buatMetadata, jsonLdOrganisasi, jsonLdString } from "@/lib/seo";

export const revalidate = 60;

export async function generateMetadata(): Promise<Metadata> {
  const { identitas, seo } = await ambilSitus();
  return buatMetadata({
    judul: `${identitas.namaSitus}: racana mahasiswa IPB University`,
    deskripsi: seo.deskripsi,
    path: "/",
    mutlak: true,
    namaSitus: identitas.namaSitus,
  });
}

export default async function Beranda() {
  const [berita, angka, kontak, situs] = await Promise.all([getBeritaTerbit({ limit: 3 }), angkaRingkas(), infoKontak(), ambilSitus()]);
  const [utama, ...lainnya] = berita;
  const sosial = [kontak.instagram, kontak.youtube, kontak.tiktok, kontak.facebook].filter(Boolean);
  const { identitas, beranda, kontak: alamat, seo } = situs;
  const jenjang = [
    { nama: "Tamu Racana", lama: beranda.tamuLama, isi: beranda.tamuIsi },
    { nama: "Calon Pandega", lama: beranda.calonLama, isi: beranda.calonIsi },
    { nama: "Pandega", lama: beranda.pandegaLama, isi: beranda.pandegaIsi },
  ];
  const jsonLd = jsonLdOrganisasi({
    email: kontak.emailPublik,
    sosial,
    nama: identitas.namaSitus,
    namaLain: identitas.tagline,
    deskripsi: seo.deskripsi,
    alamat: { jalan: alamat.alamatJalan, kota: alamat.kota, provinsi: alamat.provinsi },
    telepon: alamat.whatsapp || undefined,
  });

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />

      {/* 1. Hero: satu momen, logo resmi di atas putih */}
      <section aria-labelledby="judul-hero" className="overflow-hidden">
        <Wadah className="grid items-center gap-10 py-10 sm:py-14 lg:grid-cols-[1.1fr_0.9fr] lg:gap-16 lg:py-20">
          <div>
            <h1 id="judul-hero" className="masuk text-[2rem] leading-[1.08] font-bold tracking-tight text-balance break-words text-gudep-950 sm:text-5xl lg:text-[3.5rem]">
              {beranda.judulHero}
            </h1>
            <div className="masuk mt-5 max-w-[56ch]" style={{ "--tunda": "90ms" } as React.CSSProperties}>
              <Paragraf teks={beranda.paragrafHero} className="text-base leading-7 text-label sm:text-lg sm:leading-8" />
            </div>
            <div className="masuk mt-8 flex flex-col gap-3 sm:flex-row" style={{ "--tunda": "180ms" } as React.CSSProperties}>
              <Button asChild variant="accent" size="lg">
                <Link href="/daftar">{beranda.tombolAjakan}</Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href="/tentang">Kenali {identitas.namaSitus}</Link>
              </Button>
            </div>
            <dl className="masuk mt-10 grid max-w-xl grid-cols-1 gap-x-8 gap-y-3 border-t border-border pt-5 text-sm sm:grid-cols-2" style={{ "--tunda": "260ms" } as React.CSSProperties}>
              <div>
                <dt className="text-xs font-medium text-muted-foreground">Gugusdepan</dt>
                <dd className="nums mt-0.5 font-semibold text-gudep-950">{identitas.gugusdepan}</dd>
              </div>
              <div>
                <dt className="text-xs font-medium text-muted-foreground">Sekretariat</dt>
                <dd className="mt-0.5 font-semibold text-gudep-950">{alamat.alamatJalan}</dd>
              </div>
            </dl>
          </div>
          <div className="masuk mx-auto w-full max-w-[min(100%,26rem)] lg:max-w-none" style={{ "--tunda": "120ms" } as React.CSSProperties}>
            <div className="rounded-modal bg-surface p-6 ring-1 ring-foreground/10 shadow-[10px_10px_0_0_var(--color-anggrek-600)] sm:p-10 sm:shadow-[14px_14px_0_0_var(--color-anggrek-600)]">
              <LogoLengkap priority />
            </div>
          </div>
        </Wadah>
        <Gerigi />
      </section>

      {/* 2. Jenjang dan angka */}
      <section aria-labelledby="judul-jenjang" className="bg-surface">
        <Wadah className="grid gap-12 py-14 sm:py-20 lg:grid-cols-[0.9fr_1.1fr] lg:gap-20">
          <div>
            <h2 id="judul-jenjang" className="text-2xl leading-tight font-bold tracking-tight text-gudep-950 sm:text-3xl">
              Tiga jenjang, satu jalur pembinaan
            </h2>
            <p className="mt-4 max-w-[52ch] text-base leading-7 text-label">
              Setiap anggota melewati jenjang yang sama. Kemajuan dicatat di buku induk dan dilantik secara resmi pada tiap tahap.
            </p>
            <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-8">
              <Angka nilai={angka.anggotaAktif} label="Anggota aktif" />
              <Angka nilai={angka.kegiatanSetahun} label="Kegiatan dalam 12 bulan terakhir" />
              <Angka nilai={angka.berita} label="Berita terbit" />
              <Angka nilai={angka.album} label="Album galeri" />
            </dl>
          </div>
          <ol className="flex flex-col">
            {jenjang.map((j, i) => (
              <li key={j.nama} className="group/jenjang grid grid-cols-[3.5rem_1fr] gap-4 border-t border-border py-6 first:border-t-0 first:pt-0 last:pb-0 sm:grid-cols-[4.5rem_1fr]">
                <span className="nums text-4xl leading-none font-bold text-kencana-700 transition-colors duration-200 group-hover/jenjang:text-primary sm:text-5xl" aria-hidden="true">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <div>
                  <h3 className="text-lg font-bold tracking-tight text-gudep-950 sm:text-xl">{j.nama}</h3>
                  <p className="mt-0.5 text-sm font-semibold text-primary">{j.lama}</p>
                  <p className="mt-2 max-w-[48ch] text-sm leading-6 whitespace-pre-line text-label">{j.isi}</p>
                </div>
              </li>
            ))}
          </ol>
        </Wadah>
      </section>

      {/* 3. Berita terbaru */}
      <section aria-labelledby="judul-berita">
        <Wadah className="py-14 sm:py-20">
          <JudulBagian id="judul-berita" judul="Kabar terbaru dari racana">
            <TautanPanah href="/kegiatan">Semua kegiatan dan berita</TautanPanah>
          </JudulBagian>
          {utama ? (
            <div className="mt-8 grid gap-6 lg:grid-cols-[1.3fr_1fr] lg:gap-10">
              <KartuBerita berita={utama} besar />
              <div className="flex flex-col justify-center rounded-xl bg-surface p-5 ring-1 ring-foreground/10 sm:p-6">
                {lainnya.length > 0 ? lainnya.map((b) => <BarisBerita key={b.id} berita={b} />) : <p className="text-sm leading-6 text-label">Berita lain akan tampil di sini begitu diterbitkan.</p>}
              </div>
            </div>
          ) : (
            <p className="mt-8 max-w-[56ch] rounded-xl bg-surface p-6 text-sm leading-6 text-label ring-1 ring-foreground/10">
              Belum ada berita yang terbit. Kabar kegiatan racana akan tampil di sini setelah Bidang Huminfo menerbitkannya.
            </p>
          )}
        </Wadah>
      </section>

      {/* 4. Ajakan bergabung */}
      <section aria-labelledby="judul-gabung" className="bg-hero text-white">
        <Gerigi />
        <Wadah className="grid items-center gap-10 py-14 sm:py-20 lg:grid-cols-[1fr_auto] lg:gap-20">
          <div>
            <h2 id="judul-gabung" className="max-w-[20ch] text-3xl leading-[1.1] font-bold tracking-tight break-words sm:text-4xl lg:text-5xl">
              {beranda.judulAjakan}
            </h2>
            <div className="mt-4 max-w-[54ch]">
              <Paragraf teks={kontak.pendaftaranDibuka ? beranda.ajakanDibuka : beranda.ajakanDitutup} className="text-base leading-7 text-anggrek-100 sm:text-lg sm:leading-8" />
            </div>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              {kontak.pendaftaranDibuka ? (
                <Button asChild variant="accent" size="lg">
                  <Link href="/daftar">Isi formulir pendaftaran</Link>
                </Button>
              ) : (
                <Button asChild variant="accent" size="lg">
                  <Link href="/kontak">Hubungi sekretariat</Link>
                </Button>
              )}
            </div>
          </div>
          <LambangBesar className="hidden size-56 lg:block xl:size-64" />
        </Wadah>
      </section>
    </>
  );
}

function Angka({ nilai, label }: { nilai: number; label: string }) {
  return (
    <div className="flex flex-col-reverse">
      <dt className="mt-2 max-w-[18ch] text-sm leading-5 text-label">{label}</dt>
      <dd className="nums text-4xl leading-none font-bold tracking-tight text-primary sm:text-5xl">{nilai.toLocaleString("id-ID")}</dd>
    </div>
  );
}
