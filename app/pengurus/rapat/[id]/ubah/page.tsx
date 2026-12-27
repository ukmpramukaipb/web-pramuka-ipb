import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { PageHeader } from "@/components/patterns/PageHeader";
import { keInputWaktuWIB } from "@/lib/validation/rapat";
import { RapatForm } from "@/components/rapat/RapatForm";
import { aksiUbahRapat } from "@/lib/actions/rapat";
import { requirePortalUser } from "@/lib/authz/session";
import { muatDetail } from "@/lib/services/guard-page";
import { opsiFormRapat, rapatUntukUbah } from "@/lib/services/rapat";

export const metadata: Metadata = { title: "Ubah Rapat" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requirePortalUser("pengurus");
  const r = await muatDetail(async () => ({ rapat: await rapatUntukUbah(user, id), opsi: await opsiFormRapat(user) }));
  if (!r.ok) return <AccessDenied what="perubahan rapat ini" backHref="/pengurus/rapat" />;
  const { rapat, opsi } = r.data;
  return (
    <>
      <PageHeader
        title="Ubah rapat"
        description="Peserta wajib dihitung ulang dan seluruh peserta diberi tahu bila jadwal berubah."
        breadcrumbs={[
          { title: "Portal Pengurus", href: "/pengurus" },
          { title: "Rapat", href: "/pengurus/rapat" },
          { title: rapat.judul, href: `/pengurus/rapat/${rapat.id}` },
          { title: "Ubah" },
        ]}
      />
      <RapatForm
        action={aksiUbahRapat}
        bidang={opsi.bidang}
        jenisBoleh={opsi.jenisBoleh.includes(rapat.jenisRapat) ? opsi.jenisBoleh : [...opsi.jenisBoleh, rapat.jenisRapat]}
        batalHref={`/pengurus/rapat/${rapat.id}`}
        nilai={{
          id: rapat.id,
          jenisRapat: rapat.jenisRapat,
          judul: rapat.judul,
          mulai: keInputWaktuWIB(rapat.mulai),
          selesai: rapat.selesai ? keInputWaktuWIB(rapat.selesai) : "",
          lokasi: rapat.lokasi ?? "",
          tautan: rapat.tautan ?? "",
          agenda: rapat.agenda ?? "",
          bidangId: rapat.bidangId ?? "",
        }}
      />
    </>
  );
}
