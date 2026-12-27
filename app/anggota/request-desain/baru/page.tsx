import type { Metadata } from "next";
import { FormRequest } from "@/components/desain/FormRequest";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Card, CardContent } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { requestSaya } from "@/lib/services/desain";
import { muatHalaman } from "@/lib/services/guard-page";

export const metadata: Metadata = { title: "Ajukan Request Desain" };

export default async function Page() {
  const user = await requirePortalUser("anggota");
  const r = await muatHalaman(() => requestSaya(user));
  if (!r.ok) return <AccessDenied backHref="/anggota" what="pengajuan request desain" />;
  const { opsiUntuk, hari } = r.data;

  return (
    <>
      <PageHeader
        title="Ajukan request desain"
        description="Lengkapi brief agar Huminfo dapat langsung mengerjakan. Kepala Bidang Huminfo diberi tahu begitu request terkirim."
        breadcrumbs={crumbsFor("anggota", "/anggota/request-desain", [{ title: "Ajukan request" }])}
      />
      {opsiUntuk.length === 0 ? (
        <EmptyState title="Belum ada Bidang atau Kegiatan" description="Request diajukan atas nama Bidang yang Anda pimpin atau Kegiatan yang Anda pimpin. Hubungi Admin Sistem bila data tersebut belum tercatat." />
      ) : (
        <Card className="max-w-4xl">
          <CardContent>
            <FormRequest opsiUntuk={opsiUntuk} hari={hari} />
          </CardContent>
        </Card>
      )}
    </>
  );
}
