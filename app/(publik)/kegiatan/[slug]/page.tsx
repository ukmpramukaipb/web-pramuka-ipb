import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { ArtikelBerita } from "@/components/konten/ArtikelBerita";
import { cariSlugBaru, getBeritaBySlug, getBeritaTerbit } from "@/lib/services/konten";
import { buatMetadata, jsonLdString, NAMA_SITUS, urlMutlak } from "@/lib/seo";

export const revalidate = 60;

type Props = { params: Promise<{ slug: string }> };

export async function generateStaticParams() {
  const berita = await getBeritaTerbit().catch(() => []);
  return berita.map((b) => ({ slug: b.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const b = await getBeritaBySlug(slug);
  if (!b) return { title: "Berita tidak ditemukan", robots: { index: false } };
  return buatMetadata({
    judul: b.judul,
    deskripsi: b.ringkasan || `Berita ${NAMA_SITUS}.`,
    path: `/kegiatan/${b.slug}`,
    jenis: "article",
    terbitPada: b.terbitPada,
    gambar: b.gambarUrl ? { url: b.gambarUrl, alt: b.gambar[0]?.alt ?? b.judul } : undefined,
  });
}

export default async function Page({ params }: Props) {
  const { slug } = await params;
  const b = await getBeritaBySlug(slug);
  if (!b) {
    // Alamat lama berita yang alamatnya pernah diubah: alihkan permanen agar tautan yang sudah dibagikan tetap jalan.
    const baru = await cariSlugBaru(slug);
    if (baru) permanentRedirect(`/kegiatan/${baru}`);
    notFound();
  }
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: b.judul,
    datePublished: b.terbitPada,
    inLanguage: "id-ID",
    image: b.gambar.length > 0 ? b.gambar.map((g) => urlMutlak(g.url)) : urlMutlak("/brand/logo-pramuka-ipb.png"),
    publisher: { "@type": "Organization", name: NAMA_SITUS, logo: { "@type": "ImageObject", url: urlMutlak("/brand/logo-pramuka-ipb.png") } },
    mainEntityOfPage: urlMutlak(`/kegiatan/${b.slug}`),
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLdString(jsonLd) }} />
      <ArtikelBerita data={b} />
    </>
  );
}
