import type { Metadata } from "next";
import { PublicFooter } from "@/components/patterns/PublicFooter";
import { PublicHeader } from "@/components/patterns/PublicHeader";
import { BersihkanSesiPortal } from "@/components/situs/BersihkanSesiPortal";
import { BannerDemo } from "@/components/sistem/BannerDemo";
import { modeDemoPublik } from "@/lib/services/sistem/demo-publik";

/** Situs demonstrasi publik tidak boleh muncul di mesin pencari; mode sungguhan tidak berubah. */
export function generateMetadata(): Metadata {
  return modeDemoPublik() ? { robots: { index: false, follow: false, googleBot: { index: false, follow: false } } } : {};
}

export default function PublikLayout({ children }: { children: React.ReactNode }) {
  const demo = modeDemoPublik();
  return (
    <div className="flex min-h-dvh flex-col bg-accent-subtle">
      <a
        href="#konten"
        className="sr-only z-50 rounded-md bg-surface px-4 py-3 text-sm font-semibold text-primary focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:ring-2 focus:ring-ring"
      >
        Lewati ke konten utama
      </a>
      {demo ? <BannerDemo /> : null}
      <BersihkanSesiPortal />
      <PublicHeader />
      <main id="konten" tabIndex={-1} className="flex-1 outline-none">
        {children}
      </main>
      <PublicFooter />
    </div>
  );
}
