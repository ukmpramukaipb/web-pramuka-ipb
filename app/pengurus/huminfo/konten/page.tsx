import { ImagePlus, PenLine } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { KontenCms } from "@/components/desain/KontenCms";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Button } from "@/components/ui/button";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { daftarKonten } from "@/lib/services/konten";

export const metadata: Metadata = { title: "Konten Publik" };

export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => daftarKonten(user));
  if (!r.ok) return <AccessDenied what="pengelolaan konten publik" />;
  const { tab } = await searchParams;
  return (
    <>
      <PageHeader
        title="Konten publik: berita dan galeri"
        description="Tulis berita kegiatan dan unggah album foto untuk situs Pramuka IPB. Draf hanya terlihat oleh pengurus sampai diterbitkan."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/huminfo/konten")}
        actions={
          <>
            <Button asChild size="lg" className="w-full sm:w-auto">
              <Link href="/pengurus/huminfo/konten/baru">
                <PenLine data-icon="inline-start" aria-hidden="true" />
                Tulis berita baru
              </Link>
            </Button>
            <Button asChild size="lg" variant="outline" className="w-full sm:w-auto">
              <Link href="/pengurus/huminfo/konten/baru?jenis=galeri">
                <ImagePlus data-icon="inline-start" aria-hidden="true" />
                Buat album galeri
              </Link>
            </Button>
          </>
        }
      />
      <KontenCms berita={r.data.berita} galeri={r.data.galeri} tabAwal={tab === "galeri" ? "galeri" : "berita"} />
    </>
  );
}
