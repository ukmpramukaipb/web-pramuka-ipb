import type { Metadata } from "next";
import { AjukanDanaDialog } from "@/components/keuangan/DanaAksi";
import { PengajuanDaftar } from "@/components/keuangan/PengajuanDaftar";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { pengajuanSaya } from "@/lib/services/keuangan";
import { hariIni } from "@/lib/services/organisasi/types";

export const metadata: Metadata = { title: "Pengajuan Dana" };

export default async function Page() {
  const user = await requirePortalUser("anggota");
  const r = await muatHalaman(() => pengajuanSaya(user));
  if (!r.ok) return <AccessDenied backHref="/anggota" what="pengajuan dana" />;
  const d = r.data;
  const hari = hariIni();

  return (
    <>
      <PageHeader
        title="Pengajuan dana"
        description="Ajukan dana untuk kegiatan yang Anda pimpin dan pantau persetujuan Bendahara dan Ketua DR."
        breadcrumbs={crumbsFor("anggota", "/anggota/pengajuan-dana")}
        actions={<AjukanDanaDialog kegiatan={d.kegiatanBoleh} hari={hari} />}
      />
      <PengajuanDaftar items={d.items} hari={hari} kosongJudul="Belum ada pengajuan" kosongDeskripsi="Pengajuan yang Anda kirim tampil di sini beserta status persetujuannya." />
    </>
  );
}
