import type { Metadata } from "next";
import { PeringkatTabel } from "@/components/keaktifan/PeringkatTabel";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatCard } from "@/components/patterns/StatCard";
import { can } from "@/lib/authz/can";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { peringkatKeaktifan } from "@/lib/services/keaktifan";

export const metadata: Metadata = { title: "Kinerja & Keaktifan" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => peringkatKeaktifan(user));
  if (!r.ok) return <AccessDenied what="peringkat keaktifan" />;
  const d = r.data;
  const lihatAnggota = can(user, "anggota.baca");

  return (
    <>
      <PageHeader
        title="Kinerja & keaktifan"
        description={`Peringkat Skor Keaktifan Anggota aktif selama ${d.jendelaHari} hari terakhir. Anggota dengan skor di bawah ${d.ambang} atau 3 Alpa berturut-turut ditandai tidak aktif.`}
        breadcrumbs={crumbsFor("pengurus", "/pengurus/kinerja")}
      />
      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Anggota aktif" value={String(d.ringkas.jumlah)} unit="orang" />
        <StatCard label="Rata-rata skor" value={d.ringkas.rata === null ? undefined : String(d.ringkas.rata)} unit="dari 100" emptyText="Belum ada data" />
        <StatCard label="Tidak aktif" value={String(d.ringkas.tidakAktif)} unit="orang" hint={`Ambang ${d.ambang}`} />
        <StatCard label="Mendekati 1 tahun" value={String(d.ringkas.mendekatiBatas)} unit="orang" hint="Tanpa aktivitas ≥300 hari" />
      </div>
      <PeringkatTabel baris={d.baris} ambang={d.ambang} detailHref={lihatAnggota ? (id) => `/pengurus/anggota/${id}` : undefined} />
    </>
  );
}
