import type { Metadata } from "next";
import Link from "next/link";
import { BebanKerja } from "@/components/desain/BebanKerja";
import { PapanAntrean } from "@/components/desain/PapanAntrean";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatCard } from "@/components/patterns/StatCard";
import { Button } from "@/components/ui/button";
import { requirePortalUser } from "@/lib/authz/session";
import { papanAntrean } from "@/lib/services/desain";
import { muatHalaman } from "@/lib/services/guard-page";

export const metadata: Metadata = { title: "Antrean Request Desain" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => papanAntrean(user));
  if (!r.ok) return <AccessDenied what="antrean Request Desain Huminfo" />;
  const d = r.data;

  return (
    <>
      <PageHeader
        title="Antrean request desain"
        description="Terima atau tolak request, tunjuk pengerja, dan pantau setiap request dari Diajukan sampai Selesai. Kartu diurutkan Mendesak lebih dulu, lalu tenggat terdekat."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/huminfo")}
        actions={
          <Button asChild variant="outline">
            <Link href="/pengurus/huminfo/laporan">Laporan bulanan</Link>
          </Button>
        }
      />
      <div className="flex min-w-0 flex-col gap-6">
        <section aria-label="Ringkasan antrean" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Request aktif" value={String(d.ringkasan.aktif)} hint={d.kepala ? `${d.ringkasan.menungguKeputusan} menunggu keputusan` : "Belum Disetujui"} />
          <StatCard label="Mendesak" value={String(d.ringkasan.mendesak)} hint="Tenggat kurang dari 3 hari kerja" />
          <StatCard label="Menunggu review" value={String(d.ringkasan.menungguReview)} hint="Menunggu persetujuan pemohon" />
          <StatCard label="Lewat tenggat" value={String(d.ringkasan.terlambat)} hint="Belum Disetujui" />
        </section>

        <section aria-labelledby="judul-beban" className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h2 id="judul-beban" className="text-base font-semibold text-foreground">
              Beban kerja staf
            </h2>
            <Button asChild variant="ghost" size="sm">
              <Link href="/pengurus/huminfo/beban-kerja">Lihat rincian</Link>
            </Button>
          </div>
          <BebanKerja staf={d.beban} ringkas />
        </section>

        <section aria-labelledby="judul-papan" className="flex min-w-0 flex-col gap-3">
          <h2 id="judul-papan" className="text-base font-semibold text-foreground">
            Papan antrean
          </h2>
          <PapanAntrean data={d} />
        </section>
      </div>
    </>
  );
}
