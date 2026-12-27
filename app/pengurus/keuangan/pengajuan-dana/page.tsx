import type { Metadata } from "next";
import { PengajuanDaftar } from "@/components/keuangan/PengajuanDaftar";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { daftarPengajuan } from "@/lib/services/keuangan";
import { hariIni } from "@/lib/services/organisasi/types";

export const metadata: Metadata = { title: "Pengajuan Dana" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => daftarPengajuan(user));
  if (!r.ok) return <AccessDenied what="pengajuan dana" />;
  const d = r.data;
  const menunggu = d.items.filter((p) => p.status === "Diajukan").length;

  return (
    <>
      <PageHeader
        title="Pengajuan dana"
        description={`Pencairan membutuhkan persetujuan Bendahara dan Ketua DR (dua orang berbeda). ${menunggu > 0 ? `${menunggu} pengajuan menunggu keputusan.` : "Tidak ada pengajuan yang menunggu keputusan."}`}
        breadcrumbs={crumbsFor("pengurus", "/pengurus/keuangan/pengajuan-dana")}
      />
      <PengajuanDaftar
        items={d.items}
        bukuKas={d.bukuKas}
        hari={hariIni()}
        kosongJudul="Belum ada pengajuan dana"
        kosongDeskripsi="Kepala Bidang dan Ketua Reka Kerja mengajukan dana dari menu Pengajuan Dana di Portal Anggota."
      />
    </>
  );
}
