/** Pembantu metadata Portal Publik (Req 28.5): judul, deskripsi, kanonik, Open Graph dengan logo resmi. */
import type { Metadata } from "next";
import { siteUrl } from "@/lib/env";

/** Nama situs bawaan. Halaman publik yang membaca Pengaturan Situs mengirim `namaSitus` ke `buatMetadata`. */
export const NAMA_SITUS = "Pramuka IPB";
export const LOGO_OG = { url: "/brand/logo-pramuka-ipb.png", width: 656, height: 651, alt: "Logo Pramuka IPB" } as const;

/** Halaman publik yang masuk sitemap, beserta bobot kasar. */
export const HALAMAN_SITEMAP: readonly { path: string; prioritas: number; frekuensi: "daily" | "weekly" | "monthly" }[] = [
  { path: "/", prioritas: 1, frekuensi: "weekly" },
  { path: "/tentang", prioritas: 0.8, frekuensi: "monthly" },
  { path: "/tentang/sejarah", prioritas: 0.6, frekuensi: "monthly" },
  { path: "/tentang/visi-misi", prioritas: 0.6, frekuensi: "monthly" },
  { path: "/tentang/lambang-adat", prioritas: 0.6, frekuensi: "monthly" },
  { path: "/tentang/struktur", prioritas: 0.7, frekuensi: "monthly" },
  { path: "/kegiatan", prioritas: 0.8, frekuensi: "daily" },
  { path: "/galeri", prioritas: 0.6, frekuensi: "weekly" },
  { path: "/kontak", prioritas: 0.7, frekuensi: "monthly" },
  { path: "/daftar", prioritas: 0.9, frekuensi: "weekly" },
];

interface OpsiMetadata {
  judul: string;
  deskripsi: string;
  path: string;
  /** Judul lengkap tanpa templat "· Pramuka IPB" (Beranda). */
  mutlak?: boolean;
  gambar?: { url: string; width?: number; height?: number; alt: string };
  jenis?: "website" | "article";
  terbitPada?: string;
  /** Nama situs dari Pengaturan Situs; bila berbeda dari bawaan, judul tab ditulis lengkap. */
  namaSitus?: string;
}

export function buatMetadata({ judul, deskripsi, path, mutlak, gambar, jenis = "website", terbitPada, namaSitus = NAMA_SITUS }: OpsiMetadata): Metadata {
  const g = gambar ?? LOGO_OG;
  const judulOg = mutlak ? judul : `${judul} · ${namaSitus}`;
  // Templat judul di app/layout.tsx memakai nama bawaan; nama lain ditulis lengkap.
  const title = mutlak ? { absolute: judul } : namaSitus === NAMA_SITUS ? judul : { absolute: judulOg };
  return {
    title,
    description: deskripsi,
    alternates: { canonical: path },
    openGraph: {
      type: jenis,
      locale: "id_ID",
      siteName: namaSitus,
      title: judulOg,
      description: deskripsi,
      url: path,
      images: [g],
      ...(jenis === "article" && terbitPada ? { publishedTime: terbitPada } : {}),
    },
    twitter: { card: "summary", title: judulOg, description: deskripsi, images: [g.url] },
  };
}

export function urlMutlak(path: string): string {
  return `${siteUrl()}${path.startsWith("/") ? path : `/${path}`}`;
}

export interface OpsiJsonLdOrganisasi {
  email?: string;
  sosial?: string[];
  /** Nilai dari Pengaturan Situs; bawaan = teks sebelum Pengaturan Situs ada. */
  nama?: string;
  namaLain?: string;
  deskripsi?: string;
  alamat?: { jalan: string; kota: string; provinsi: string };
  /** Nomor internasional tanpa tanda plus, mis. 6281234567890. */
  telepon?: string;
}

/** JSON-LD Organization untuk Beranda (Req 28.5). Hanya fakta dari Adat Racana dan Pengaturan Situs. */
export function jsonLdOrganisasi(opsi: OpsiJsonLdOrganisasi) {
  const alamat = opsi.alamat ?? { jalan: "Jalan Pinus No. 8, Dramaga", kota: "Bogor", provinsi: "Jawa Barat" };
  return {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: opsi.nama ?? NAMA_SITUS,
    alternateName: opsi.namaLain ?? "UKM Pramuka IPB University",
    url: siteUrl(),
    logo: urlMutlak("/brand/logo-pramuka-ipb.png"),
    description: opsi.deskripsi ?? "Unit kegiatan mahasiswa Pramuka IPB University: Racana Surya Tirta Kencana (putra) dan Inggita Puspa Kirana (putri).",
    parentOrganization: { "@type": "CollegeOrUniversity", name: "IPB University" },
    address: {
      "@type": "PostalAddress",
      streetAddress: alamat.jalan,
      ...(alamat.kota ? { addressLocality: alamat.kota } : {}),
      ...(alamat.provinsi ? { addressRegion: alamat.provinsi } : {}),
      addressCountry: "ID",
    },
    ...(opsi.email ? { email: opsi.email } : {}),
    ...(opsi.telepon ? { telephone: `+${opsi.telepon}` } : {}),
    ...(opsi.sosial && opsi.sosial.length > 0 ? { sameAs: opsi.sosial } : {}),
  };
}

/** Serialisasi aman untuk `<script type="application/ld+json">` (mencegah penutupan tag dini). */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data).replace(/</g, "\\u003c");
}
