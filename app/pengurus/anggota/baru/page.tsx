import type { Metadata } from "next";
import { AnggotaForm } from "@/components/anggota/AnggotaForm";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { can } from "@/lib/authz/can";
import { authorize } from "@/lib/authz/guard";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { bidangPeriodeAktif } from "@/lib/services/organisasi";
import { hariIni } from "@/lib/services/organisasi/types";

export const metadata: Metadata = { title: "Tambah Anggota" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(async () => {
    await authorize(user, "anggota.tulis", { anggotaId: null });
    return bidangPeriodeAktif();
  });
  if (!r.ok) return <AccessDenied what="penambahan anggota" />;
  return (
    <>
      <PageHeader title="Tambah anggota" description="Tambahkan satu anggota ke buku induk. Untuk banyak data sekaligus, gunakan Impor CSV." breadcrumbs={crumbsFor("pengurus", "/pengurus/anggota", [{ title: "Tambah anggota" }])} />
      <div className="max-w-3xl">
        <AnggotaForm mode="baru" bidang={r.data.map((b) => ({ value: b.id, label: b.nama }))} hariIni={hariIni()} kesehatan={can(user, "anggota.kesehatan", { anggotaId: null })} />
      </div>
    </>
  );
}
