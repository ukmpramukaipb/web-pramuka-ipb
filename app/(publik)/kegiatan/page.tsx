import type { Metadata } from "next";
import { DaftarBerita } from "@/components/konten/DaftarBerita";
import { JudulHalaman } from "@/components/publik/bagian";
import { getHalamanBerita } from "@/lib/services/konten";
import { buatMetadata } from "@/lib/seo";

export const revalidate = 60;

export const metadata: Metadata = buatMetadata({
  judul: "Kegiatan dan Berita",
  deskripsi: "Kabar kegiatan terbaru Pramuka IPB University: bakti desa, pelatihan, dan agenda racana.",
  path: "/kegiatan",
});

export default async function Page() {
  const data = await getHalamanBerita(1);
  return (
    <>
      <JudulHalaman judul="Kegiatan dan berita" pengantar="Kabar dari lapangan dan sekretariat, diterbitkan oleh Bidang Huminfo." />
      <DaftarBerita {...data} />
    </>
  );
}
