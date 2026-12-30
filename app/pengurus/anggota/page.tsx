import { Download, MailPlus, UserPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FilterSlot, filterAnggota, JenjangCell, NamaCell, paramDaftar, RacanaCell, type SearchParams } from "@/components/anggota/cells";
import { LencanaKelengkapan } from "@/components/anggota/KelengkapanDataDiri";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { DataTable } from "@/components/patterns/DataTable";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Button } from "@/components/ui/button";
import { requirePortalUser } from "@/lib/authz/session";
import { daftarAnggota } from "@/lib/services/anggota";
import { muatHalaman } from "@/lib/services/guard-page";

export const metadata: Metadata = { title: "Buku Induk Anggota" };

const COLUMNS = [
  { key: "nama", header: "Nama & NIM" },
  { key: "racana", header: "Racana", hideOnMobile: true },
  { key: "jenjang", header: "Jenjang" },
  { key: "bidang", header: "Bidang", hideOnMobile: true },
  { key: "angkatan", header: "Angkatan", align: "right" as const, hideOnMobile: true },
  { key: "dataDiri", header: "Data diri", hideOnMobile: true },
  { key: "status", header: "Status" },
];

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(async () => daftarAnggota(user, paramDaftar(await searchParams)));
  if (!r.ok) return <AccessDenied what="buku induk anggota" />;
  const d = r.data;

  return (
    <>
      <PageHeader
        title="Buku induk anggota"
        description={
          d.periodeAktif
            ? `Anggota aktif dan nonaktif Racana Surya Tirta Kencana – Inggita Puspa Kirana · Periode ${d.periodeAktif.nama}.`
            : "Anggota aktif dan nonaktif Racana Surya Tirta Kencana – Inggita Puspa Kirana."
        }
        breadcrumbs={crumbsFor("pengurus", "/pengurus/anggota")}
        actions={
          <>
            {d.tanpaAkun ? (
              <Button asChild variant="outline">
                <Link href="/pengurus/anggota/buat-akun">
                  <MailPlus data-icon="inline-start" aria-hidden="true" />
                  Buat akun untuk yang belum punya ({d.tanpaAkun})
                </Link>
              </Button>
            ) : null}
            {d.bolehTulis ? (
              <Button asChild>
                <Link href="/pengurus/anggota/baru">
                  <UserPlus data-icon="inline-start" aria-hidden="true" />
                  Tambah anggota
                </Link>
              </Button>
            ) : null}
          </>
        }
      />
      <DataTable
        caption="Buku induk anggota"
        columns={COLUMNS}
        total={d.total}
        page={d.page}
        pageSize={d.pageSize}
        hasActiveFilters={d.adaFilter}
        searchPlaceholder="Cari nama atau NIM"
        filters={<FilterSlot filters={filterAnggota(d.bidangAktif, { status: true })} />}
        exportSlot={
          d.bolehCsv ? (
            <Button asChild variant="outline">
              <a href="/api/export/anggota" download>
                <Download data-icon="inline-start" aria-hidden="true" />
                Ekspor CSV
              </a>
            </Button>
          ) : null
        }
        emptyTitle="Buku induk masih kosong"
        emptyDescription="Tambahkan anggota satu per satu atau impor dari spreadsheet lama."
        emptyAction={
          d.bolehCsv ? (
            <Button asChild variant="outline">
              <Link href="/pengurus/anggota/impor-ekspor">Impor dari CSV</Link>
            </Button>
          ) : null
        }
        rows={d.rows.map((a) => ({
          id: a.id,
          cells: {
            nama: <NamaCell a={a} />,
            racana: <RacanaCell racana={a.racana} />,
            jenjang: <JenjangCell a={a} />,
            bidang: a.bidangNama ?? <span className="text-sm text-muted-foreground">Belum berbidang</span>,
            angkatan: a.angkatan ?? "—",
            dataDiri: <LencanaKelengkapan k={a.kelengkapan} />,
            status: <StatusBadge domain="anggota" status={a.status} />,
          },
        }))}
      />
    </>
  );
}
