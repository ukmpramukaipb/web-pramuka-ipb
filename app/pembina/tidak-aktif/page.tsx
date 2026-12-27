import type { Metadata } from "next";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { DaftarTidakAktif } from "@/components/pembinaan/DaftarTidakAktif";
import { keTampilanTidakAktif } from "@/components/pembinaan/siapkan";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { daftarTidakAktif } from "@/lib/services/pembinaan";

export const metadata: Metadata = { title: "Anggota Tidak Aktif" };

export default async function Page() {
  const user = await requirePortalUser("pembina");
  const r = await muatHalaman(() => daftarTidakAktif(user));
  if (!r.ok) return <AccessDenied what="daftar Anggota tidak aktif" backHref="/pembina" />;
  const d = r.data;

  return (
    <>
      <PageHeader
        title="Anggota tidak aktif"
        description="Kirim pesan kepada satu atau beberapa anggota sekaligus; setiap penerima mendapat percakapan sendiri dan email. Catat hasil pembinaan di halaman detail anggota."
        breadcrumbs={crumbsFor("pembina", "/pembina/tidak-aktif")}
      />
      <DaftarTidakAktif baris={keTampilanTidakAktif(d.baris)} ambang={d.ambang} bolehPesan={d.boleh.pesan} detailHref="/pembina/anggota" pembinaanHref="/pembina/anggota/{id}#pembinaan" />
    </>
  );
}
