import type { Metadata } from "next";
import { BebanKerja } from "@/components/desain/BebanKerja";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { requirePortalUser } from "@/lib/authz/session";
import { panelBeban } from "@/lib/services/desain";
import { muatHalaman } from "@/lib/services/guard-page";

export const metadata: Metadata = { title: "Beban Kerja Staf Huminfo" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => panelBeban(user));
  if (!r.ok) return <AccessDenied what="beban kerja staf Huminfo" />;
  return (
    <>
      <PageHeader
        title="Beban kerja staf Huminfo"
        description="Jumlah request aktif per staf (Dalam antrean, Dikerjakan, Menunggu review, dan Revisi). Gunakan angka ini saat menunjuk pengerja agar pekerjaan merata."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/huminfo/beban-kerja")}
      />
      <BebanKerja staf={r.data} />
    </>
  );
}
