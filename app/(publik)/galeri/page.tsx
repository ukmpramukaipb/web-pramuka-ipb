import type { Metadata } from "next";
import { JudulHalaman, Wadah } from "@/components/publik/bagian";
import { AlbumGaleri } from "@/components/publik/kartu";
import { getGaleri } from "@/lib/services/konten";
import { buatMetadata } from "@/lib/seo";

export const revalidate = 60;

export const metadata: Metadata = buatMetadata({
  judul: "Galeri",
  deskripsi: "Dokumentasi foto kegiatan Pramuka IPB University, dikelompokkan per album.",
  path: "/galeri",
});

export default async function Page() {
  const album = await getGaleri();
  return (
    <>
      <JudulHalaman judul="Galeri kegiatan" pengantar="Dokumentasi foto dari kegiatan racana, per album. Ketuk foto untuk melihatnya lebih besar." />
      <section aria-label="Daftar album">
        <Wadah className="py-12 sm:py-16">
          {album.length > 0 ? (
            album.map((a) => <AlbumGaleri key={a.id} album={a} />)
          ) : (
            <p className="max-w-[56ch] rounded-xl bg-surface p-6 text-sm leading-6 text-label ring-1 ring-foreground/10">
              Belum ada album yang terbit. Foto kegiatan akan tampil di sini setelah Bidang Huminfo menerbitkannya.
            </p>
          )}
        </Wadah>
      </section>
    </>
  );
}
