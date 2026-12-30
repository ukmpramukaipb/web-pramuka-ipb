import type { NextConfig } from "next";

/**
 * Header keamanan untuk semua halaman. CSP sengaja ringan (tanpa daftar sumber skrip) agar tidak
 * memutus skrip Next.js; yang dikunci: pembingkaian situs lain (clickjacking), tag <base>, plugin,
 * dan tujuan pengiriman formulir. Peta Google di halaman Kontak tetap boleh (frame-src tidak dibatasi).
 */
const HEADER_KEAMANAN = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'; form-action 'self'; upgrade-insecure-requests" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // Kamera hanya untuk pemindai QR presensi di situs ini sendiri.
  { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
  { key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
];

const nextConfig: NextConfig = {
  // Folder build bisa dipisah lewat NEXT_DIST_DIR (mis. beberapa server lokal sekaligus). Vercel memakai bawaan.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Tidak mengiklankan kerangka kerja di header respons.
  poweredByHeader: false,
  // exceljs (ekspor XLSX, tugas 15.4) memuat banyak modul Node; biarkan dimuat apa adanya oleh runtime server.
  serverExternalPackages: ["exceljs"],
  // Batas badan Server Action. Di Vercel badan permintaan tetap dibatasi platform (~4,5 MB) berapa pun nilai ini, maka
  // formulir berkas mengunggah langsung ke Supabase Storage dan hanya mengirim tiket (lib/unggah/tiket.ts). Nilai ini
  // hanya berpengaruh di server lokal dan untuk berkas yang dikirim bersama formulir (mis. uji atau peramban tanpa JS).
  experimental: { serverActions: { bodySizeLimit: "26mb" } },
  async headers() {
    return [{ source: "/:path*", headers: HEADER_KEAMANAN }];
  },
};
export default nextConfig;
