import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DetailRequest } from "@/components/desain/DetailRequest";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { requirePortalUser } from "@/lib/authz/session";
import { detailRequest } from "@/lib/services/desain";
import { muatDetail } from "@/lib/services/guard-page";

export const metadata: Metadata = { title: "Detail Request Desain" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requirePortalUser("pengurus");
  const r = await muatDetail(() => detailRequest(user, id));
  if (!r.ok) return <AccessDenied what="request desain ini" />;
  return (
    <>
      <PageHeader
        title="Detail request desain"
        description="Versi berkas, catatan revisi, dan seluruh perubahan status request ini."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/huminfo", [{ title: r.data.item.nomorTiket }])}
      />
      <DetailRequest d={r.data} kembali="/pengurus/huminfo" />
    </>
  );
}
