import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import type { SessionUser } from "@/lib/authz/types";
import { daftarDokumen } from "@/lib/services/dokumen";
import { muatHalaman } from "@/lib/services/guard-page";
import type { PortalKey } from "@/lib/navigation";
import { UnggahDokumenDialog } from "./DokumenAksi";
import { DokumenTabel, KelompokJenis } from "./DokumenTabel";

type Params = Record<string, string | string[] | undefined>;

const satu = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

/** Isi halaman Dokumen & Arsip, dipakai di Portal Anggota, Pengurus, dan Pembina (tingkat akses ditegakkan service). */
export async function DokumenHalaman({ user, portal, href, params }: { user: SessionUser; portal: PortalKey; href: string; params: Params }) {
  const r = await muatHalaman(() => daftarDokumen(user, { q: satu(params.q), jenis: satu(params.jenis), periodeId: satu(params.periodeId), bidangId: satu(params.bidangId), kegiatanId: satu(params.kegiatanId), page: satu(params.page) }));
  if (!r.ok) return <AccessDenied what="arsip dokumen" backHref={`/${portal}`} />;
  const d = r.data;
  const unggah = d.bolehUnggah ? <UnggahDokumenDialog opsi={d.opsi} /> : undefined;

  return (
    <>
      <PageHeader
        title="Dokumen & arsip"
        description="Arsip LPJ, surat, risalah, dan dokumen organisasi per Periode. Anda hanya melihat dokumen sesuai tingkat akses Anda."
        breadcrumbs={crumbsFor(portal, href)}
        actions={unggah}
      />
      <div className="flex flex-col gap-4">
        <KelompokJenis basePath={href} kelompok={d.kelompok} aktif={d.filter.jenis} params={{ q: d.filter.q || undefined, periodeId: d.filter.periodeId, bidangId: d.filter.bidangId, kegiatanId: d.filter.kegiatanId }} />
        <DokumenTabel caption="Daftar dokumen arsip" rows={d.rows} total={d.total} page={d.page} pageSize={d.pageSize} adaFilter={d.adaFilter} opsi={d.opsi} tombolKosong={unggah} />
      </div>
    </>
  );
}
