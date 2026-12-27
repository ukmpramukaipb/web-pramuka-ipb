import type { MetadataRoute } from "next";
import { urlMutlak } from "@/lib/seo";
import { modeDemoPublik } from "@/lib/services/sistem/demo-publik";

const TERTUTUP = ["/anggota", "/pengurus", "/pembina", "/api/", "/login", "/lupa-sandi", "/reset-sandi", "/akses-ditolak", "/auth/"];

/**
 * Portal Publik boleh dirayapi; portal berlogin, API, dan halaman akun tidak.
 * Situs demonstrasi publik (mode demo + ALLOW_DEMO_MODE) tidak boleh diindeks sama sekali.
 */
export default function robots(): MetadataRoute.Robots {
  if (modeDemoPublik()) {
    return { rules: [{ userAgent: "*", disallow: ["/", ...TERTUTUP] }] };
  }
  return {
    rules: [{ userAgent: "*", allow: "/", disallow: TERTUTUP }],
    sitemap: urlMutlak("/sitemap.xml"),
  };
}
