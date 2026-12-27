import type { Metadata } from "next";
import { FilterSlot, NamaCell, paramDaftar, RacanaCell, type SearchParams } from "@/components/anggota/cells";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { DataTable } from "@/components/patterns/DataTable";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { requirePortalUser } from "@/lib/authz/session";
import { daftarAnggota } from "@/lib/services/anggota";
import { muatHalaman } from "@/lib/services/guard-page";

export const metadata: Metadata = { title: "Alumni" };

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePortalUser("pengurus");
  const p = paramDaftar(await searchParams);
  const r = await muatHalaman(() => daftarAnggota(user, { ...p, status: "alumni", bidangId: undefined }, ["alumni"]));
  if (!r.ok) return <AccessDenied what="basis data alumni" />;
  const d = r.data;

  return (
    <>
      <PageHeader
        title="Alumni"
        description="Orang yang keanggotaannya telah berakhir beserta alasannya. Pindahkan Anggota ke sini melalui tombol Akhiri keanggotaan di halaman detail."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/anggota/alumni")}
      />
      <DataTable
        caption="Basis data alumni"
        columns={[
          { key: "nama", header: "Nama & NIM" },
          { key: "racana", header: "Racana", hideOnMobile: true },
          { key: "jenjang", header: "Jenjang terakhir" },
          { key: "angkatan", header: "Angkatan", align: "right", hideOnMobile: true },
          { key: "alasan", header: "Alasan berakhir" },
        ]}
        total={d.total}
        page={d.page}
        pageSize={d.pageSize}
        hasActiveFilters={Boolean(p.q || p.racana || p.jenjang)}
        searchPlaceholder="Cari nama atau NIM"
        filters={
          <FilterSlot
            filters={[
              { param: "racana", label: "Racana", options: [{ value: "stk", label: "Surya Tirta Kencana" }, { value: "ipk", label: "Inggita Puspa Kirana" }] },
              { param: "jenjang", label: "Jenjang", options: [{ value: "tamu", label: "Tamu Racana" }, { value: "calon_pandega", label: "Calon Pandega" }, { value: "pandega", label: "Pandega" }] },
            ]}
          />
        }
        emptyTitle="Belum ada alumni"
        emptyDescription="Alumni tercatat saat keanggotaan seseorang diakhiri dari buku induk."
        rows={d.rows.map((a) => ({
          id: a.id,
          cells: {
            nama: <NamaCell a={a} />,
            racana: <RacanaCell racana={a.racana} />,
            jenjang: <StatusBadge domain="jenjang" status={a.jenjang} />,
            angkatan: a.angkatan ?? "—",
            alasan: <span className="block max-w-xs text-sm whitespace-normal text-label">{a.alasanBerakhir ?? "—"}</span>,
          },
        }))}
      />
    </>
  );
}
