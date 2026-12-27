import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Folder build bisa dipisah lewat NEXT_DIST_DIR (mis. beberapa server lokal sekaligus). Vercel memakai bawaan.
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // exceljs (ekspor XLSX, tugas 15.4) memuat banyak modul Node; biarkan dimuat apa adanya oleh runtime server.
  serverExternalPackages: ["exceljs"],
  // Unggahan versi desain dan media konten hingga 25 MB lewat Server Action (aturan di lib/validation/upload.ts).
  experimental: { serverActions: { bodySizeLimit: "26mb" } },
};

export default nextConfig;
