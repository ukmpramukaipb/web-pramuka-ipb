import type { Metadata } from "next";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { KalenderBulan } from "@/components/rapat/KalenderBulan";
import { RapatTabel } from "@/components/rapat/RapatTabel";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { kalenderSaya } from "@/lib/services/rapat";

export const metadata: Metadata = { title: "Kalender Rapat" };

export default async function Page({ searchParams }: { searchParams: Promise<{ bulan?: string }> }) {
  const user = await requirePortalUser("anggota");
  const { bulan } = await searchParams;
  const r = await muatHalaman(() => kalenderSaya(user, bulan));
  if (!r.ok) return <AccessDenied what="kalender rapat" />;
  const d = r.data;
  const detailHref = (id: string) => `/anggota/kalender/${id}`;
  return (
    <>
      <PageHeader title="Kalender rapat" description="Rapat yang mewajibkan Anda. Anda mendapat undangan dan pengingat 24 jam serta 1 jam sebelum mulai." breadcrumbs={crumbsFor("anggota", "/anggota/kalender")} />
      {!d.punyaProfil ? (
        <EmptyState title="Profil Anggota belum tertaut" description="Akun ini belum terhubung ke buku induk sehingga jadwal rapat belum dapat ditampilkan. Hubungi Sekretaris." />
      ) : (
        <div className="flex flex-col gap-8">
          <KalenderBulan
            bulan={d.bulan}
            basePath="/anggota/kalender"
            detailHref={detailHref}
            items={d.rapat.map((r) => ({ id: r.id, judul: r.judul, jenisRapat: r.jenisRapat, mulai: r.mulai, status: r.status, catatan: r.presensiSaya ? <StatusBadge domain="presensi" status={r.presensiSaya} /> : null }))}
          />
          <section aria-labelledby="judul-daftar" className="flex flex-col gap-3">
            <h2 id="judul-daftar" className="text-base font-semibold text-foreground">
              Daftar rapat bulan ini
            </h2>
            <RapatTabel items={d.rapat} caption="Daftar rapat bulan ini" emptyTitle="Tidak ada rapat bulan ini" emptyDescription="Rapat yang mewajibkan Anda akan tampil di sini." detailHref={detailHref} />
          </section>
        </div>
      )}
    </>
  );
}
