import type { Metadata } from "next";
import { GantiKepengurusanWizard, RencanaTerjadwal } from "@/components/admin/GantiKepengurusanWizard";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { requirePortalUser } from "@/lib/authz/session";
import { muatGantiKepengurusan } from "@/lib/services/organisasi/kepengurusan";

export const metadata: Metadata = { title: "Ganti Kepengurusan" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const data = await muatGantiKepengurusan(user);
  return (
    <>
      <PageHeader
        title="Ganti Kepengurusan"
        description="Serah terima pengurus setiap tahun dalam empat langkah. Susunan bisa disimpan sebagai draf dan dilanjutkan nanti. Anggota, Pembina, dan seluruh data tetap; yang berganti hanya jabatan."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/admin/ganti-kepengurusan")}
      />
      {data.rencana?.status === "terjadwal" ? <RencanaTerjadwal data={data} /> : <GantiKepengurusanWizard data={data} />}
    </>
  );
}
