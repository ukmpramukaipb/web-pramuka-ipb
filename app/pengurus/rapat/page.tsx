import { CalendarPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { KalenderBulan } from "@/components/rapat/KalenderBulan";
import { RapatTabel } from "@/components/rapat/RapatTabel";
import { Button } from "@/components/ui/button";
import { requirePortalUser } from "@/lib/authz/session";
import { jadwalPengurus } from "@/lib/services/rapat";
import { muatHalaman } from "@/lib/services/guard-page";

export const metadata: Metadata = { title: "Jadwal Rapat" };

export default async function Page({ searchParams }: { searchParams: Promise<{ bulan?: string }> }) {
  const user = await requirePortalUser("pengurus");
  const { bulan } = await searchParams;
  const r = await muatHalaman(() => jadwalPengurus(user, bulan));
  if (!r.ok) return <AccessDenied what="jadwal rapat" />;
  const d = r.data;
  const detailHref = (id: string) => `/pengurus/rapat/${id}`;

  return (
    <>
      <PageHeader
        title="Jadwal rapat"
        description="Rapat Dewan Racana menurut jenisnya di Adat Racana. Peserta wajib diisi otomatis dan diundang lewat notifikasi."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/rapat")}
        actions={
          <Button asChild>
            <Link href="/pengurus/rapat/baru">
              <CalendarPlus data-icon="inline-start" aria-hidden="true" />
              Jadwalkan rapat
            </Link>
          </Button>
        }
      />
      <div className="flex flex-col gap-8">
        <KalenderBulan bulan={d.bulan} items={d.rapat.map((r) => ({ id: r.id, judul: r.judul, jenisRapat: r.jenisRapat, mulai: r.mulai, status: r.status }))} basePath="/pengurus/rapat" detailHref={detailHref} />
        <section aria-labelledby="judul-daftar" className="flex flex-col gap-3">
          <h2 id="judul-daftar" className="text-base font-semibold text-foreground">
            Daftar rapat bulan ini
          </h2>
          <RapatTabel items={d.rapat} caption="Daftar rapat bulan ini" emptyTitle="Belum ada rapat bulan ini" emptyDescription="Jadwalkan rapat BPH, Pimpinan, atau Bidang. Adat Racana mensyaratkan minimal satu kali per bulan." detailHref={detailHref} />
        </section>
      </div>
    </>
  );
}
