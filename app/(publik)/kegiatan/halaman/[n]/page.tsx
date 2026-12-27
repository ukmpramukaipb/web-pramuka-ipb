import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { DaftarBerita } from "@/components/konten/DaftarBerita";
import { JudulHalaman } from "@/components/publik/bagian";
import { getHalamanBerita } from "@/lib/services/konten";
import { buatMetadata } from "@/lib/seo";

export const revalidate = 60;

type Props = { params: Promise<{ n: string }> };

/** Halaman 2 dan seterusnya dibuat saat pertama dikunjungi lalu disegarkan tiap 60 detik. */
export function generateStaticParams() {
  return [];
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { n } = await params;
  return buatMetadata({ judul: `Kegiatan dan Berita, halaman ${n}`, deskripsi: "Arsip kabar kegiatan Pramuka IPB University.", path: `/kegiatan/halaman/${n}` });
}

export default async function Page({ params }: Props) {
  const { n } = await params;
  if (!/^\d{1,4}$/.test(n)) notFound();
  const halaman = Number(n);
  if (halaman <= 1) permanentRedirect("/kegiatan");
  const data = await getHalamanBerita(halaman);
  if (halaman > data.jumlahHalaman) notFound();
  return (
    <>
      <JudulHalaman judul="Kegiatan dan berita" pengantar={`Arsip berita, halaman ${halaman} dari ${data.jumlahHalaman}.`} />
      <DaftarBerita {...data} />
    </>
  );
}
