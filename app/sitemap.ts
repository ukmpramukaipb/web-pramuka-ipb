import type { MetadataRoute } from "next";
import { getBeritaTerbit } from "@/lib/services/konten";
import { HALAMAN_SITEMAP, urlMutlak } from "@/lib/seo";
import { modeDemoPublik } from "@/lib/services/sistem/demo-publik";

export const revalidate = 3600;

/** Halaman yang tidak dicantumkan di situs demonstrasi publik (formulir data pribadi). */
const TANPA_DI_DEMO = new Set(["/daftar"]);

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const sekarang = new Date();
  const demo = modeDemoPublik();
  const statis: MetadataRoute.Sitemap = HALAMAN_SITEMAP.filter((h) => !(demo && TANPA_DI_DEMO.has(h.path))).map((h) => ({
    url: urlMutlak(h.path),
    lastModified: sekarang,
    changeFrequency: h.frekuensi,
    priority: h.prioritas,
  }));
  // Berita terbit; bila sumber data belum tersedia saat build, sitemap tetap memuat halaman statis.
  const berita = await getBeritaTerbit().catch(() => []);
  return [
    ...statis,
    ...berita.map((b) => ({ url: urlMutlak(`/kegiatan/${b.slug}`), lastModified: new Date(b.terbitPada), changeFrequency: "monthly" as const, priority: 0.5 })),
  ];
}
