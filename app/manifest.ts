import type { MetadataRoute } from "next";

import { racanaPalette } from "@/lib/design/tokens";

/**
 * Manifest PWA (`/manifest.webmanifest`): aplikasi bisa dipasang di layar utama HP.
 * `start_url` /login: tanpa sesi tampil halaman Masuk; dengan sesi, middleware mengalihkan ke portal Peran utama
 * (Admin Sistem tidak punya Portal Anggota, jadi /anggota bukan titik awal yang aman untuk semua).
 * Ikon dibuat oleh `scripts/buat-ikon-pwa.mjs` dari lambang racana. Tanpa service worker: data pribadi tidak disimpan di HP.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Pramuka IPB",
    short_name: "Pramuka IPB",
    description: "Presensi rapat, tugas, iuran, dan administrasi Racana Pramuka IPB University.",
    lang: "id",
    dir: "ltr",
    start_url: "/login",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    theme_color: racanaPalette.anggrek[800],
    background_color: racanaPalette.abu[50],
    categories: ["education", "productivity"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      {
        name: "Presensi rapat",
        short_name: "Presensi",
        description: "Pindai kode QR atau ketik kode presensi.",
        url: "/anggota/presensi",
        icons: [{ src: "/icons/pintas-presensi.png", sizes: "96x96", type: "image/png" }],
      },
      {
        name: "Tugas saya",
        short_name: "Tugas",
        description: "Tugas dari pengurus beserta tenggatnya.",
        url: "/anggota/tugas",
        icons: [{ src: "/icons/pintas-tugas.png", sizes: "96x96", type: "image/png" }],
      },
      {
        name: "Kegiatan & Berita",
        short_name: "Berita",
        description: "Kabar kegiatan terbaru Pramuka IPB.",
        url: "/kegiatan",
        icons: [{ src: "/icons/pintas-berita.png", sizes: "96x96", type: "image/png" }],
      },
    ],
  };
}
