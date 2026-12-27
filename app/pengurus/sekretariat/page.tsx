import type { Metadata } from "next";
import { SuratKeluarDialog, SuratMasukDialog } from "@/components/dokumen/DokumenAksi";
import { DokumenTabel } from "@/components/dokumen/DokumenTabel";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatCard } from "@/components/patterns/StatCard";
import { requirePortalUser } from "@/lib/authz/session";
import { daftarSurat } from "@/lib/services/dokumen";
import { muatHalaman } from "@/lib/services/guard-page";

export const metadata: Metadata = { title: "Surat Masuk/Keluar" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const satu = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePortalUser("pengurus");
  const q = await searchParams;
  const r = await muatHalaman(() => daftarSurat(user, { q: satu(q.q), jenis: satu(q.jenis), page: satu(q.page) }));
  if (!r.ok) return <AccessDenied what="surat masuk dan keluar" />;
  const d = r.data;

  return (
    <>
      <PageHeader
        title="Surat masuk dan keluar"
        description="Surat Keluar mendapat nomor urut otomatis sesuai format yang ditetapkan Admin Sistem. Surat Masuk dicatat beserta pindaiannya."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/sekretariat")}
        actions={
          d.bolehBuat ? (
            <>
              <SuratMasukDialog tingkat={d.opsi.tingkat} />
              <SuratKeluarDialog opsi={d.opsi} nomorBerikut={d.nomorBerikut} formatNomor={d.formatNomor} />
            </>
          ) : undefined
        }
      />
      <div className="flex flex-col gap-6">
        <div className="grid gap-3 sm:grid-cols-2">
          <StatCard label="Nomor surat berikutnya" value={d.nomorBerikut ?? "—"} hint={d.nomorBerikut ? "Diberikan otomatis saat surat dibuat" : "Format nomor perlu diperbaiki Admin Sistem"} />
          <StatCard label="Surat tercatat" value={String(d.total)} hint="Masuk dan keluar yang dapat Anda baca" />
        </div>
        <DokumenTabel hanyaSurat caption="Daftar surat masuk dan keluar" rows={d.rows} total={d.total} page={d.page} pageSize={d.pageSize} adaFilter={d.adaFilter} opsi={{ periode: d.opsi.periode, bidangSemua: d.opsi.bidangSemua, kegiatan: d.opsi.kegiatan }} />
      </div>
    </>
  );
}
