import { CalendarX } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { FilterSlot, filterAnggota, NamaCell, paramDaftar, RacanaCell, type SearchParams } from "@/components/anggota/cells";
import { DaftarUlangButton } from "@/components/anggota/DetailActions";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { DataTable } from "@/components/patterns/DataTable";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatCard } from "@/components/patterns/StatCard";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Button } from "@/components/ui/button";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtTanggal } from "@/lib/format";
import { ringkasanDaftarUlang } from "@/lib/services/anggota";
import { muatHalaman } from "@/lib/services/guard-page";

export const metadata: Metadata = { title: "Daftar Ulang" };

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(async () => ringkasanDaftarUlang(user, paramDaftar(await searchParams)));
  if (!r.ok) return <AccessDenied what="daftar ulang anggota" />;
  const d = r.data;
  const crumbs = crumbsFor("pengurus", "/pengurus/anggota/daftar-ulang");

  if (!d.periodeAktif) {
    return (
      <>
        <PageHeader title="Daftar ulang" breadcrumbs={crumbs} />
        <EmptyState
          variant="page"
          icon={CalendarX}
          title="Belum ada Periode aktif"
          description="Daftar ulang dibuka otomatis saat Admin Sistem membuat Periode baru."
          action={
            <Button asChild variant="outline">
              <Link href="/pengurus/anggota">Ke buku induk</Link>
            </Button>
          }
        />
      </>
    );
  }
  const pct = d.jumlah.total ? Math.round((d.jumlah.sudah / d.jumlah.total) * 100) : 0;

  return (
    <>
      <PageHeader
        title={`Daftar ulang Periode ${d.periodeAktif.nama}`}
        description={`Dibuka sejak ${fmtTanggal(d.periodeAktif.mulai)}. Anggota dapat mengisi sendiri dari Profil Portal Anggota, atau Sekretaris mencatatkannya.`}
        breadcrumbs={crumbs}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Sudah daftar ulang" value={String(d.jumlah.sudah)} unit={`dari ${d.jumlah.total}`} hint={`${pct}% Anggota aktif & nonaktif`} />
        <StatCard label="Belum daftar ulang" value={String(d.jumlah.belum)} unit="orang" hint="Ingatkan sebelum Musyawarah Racana" />
        <StatCard label="Periode" value={d.periodeAktif.nama} hint={`${fmtTanggal(d.periodeAktif.mulai, "pendek")} – ${fmtTanggal(d.periodeAktif.selesai, "pendek")}`} />
      </div>
      <DataTable
        caption="Status daftar ulang anggota"
        columns={[
          { key: "nama", header: "Nama & NIM" },
          { key: "racana", header: "Racana", hideOnMobile: true },
          { key: "bidang", header: "Bidang", hideOnMobile: true },
          { key: "status", header: "Status daftar ulang" },
          { key: "aksi", header: "Aksi", align: "right" },
        ]}
        total={d.total}
        page={d.page}
        pageSize={d.pageSize}
        hasActiveFilters={d.adaFilter}
        searchPlaceholder="Cari nama atau NIM"
        filters={<FilterSlot filters={filterAnggota(d.bidangAktif, { daftarUlang: true })} />}
        rows={d.rows.map((a) => ({
          id: a.id,
          cells: {
            nama: <NamaCell a={a} />,
            racana: <RacanaCell racana={a.racana} />,
            bidang: a.bidangNama ?? <span className="text-sm text-muted-foreground">Belum berbidang</span>,
            status: <StatusBadge domain="daftar_ulang" status={a.sudahDaftarUlang ? "sudah" : "belum"} />,
            aksi: !a.sudahDaftarUlang && d.bolehTulis ? <DaftarUlangButton anggotaId={a.id} periode={d.periodeAktif!.nama} nama={a.nama} label="Catat" /> : null,
          },
        }))}
      />
    </>
  );
}
