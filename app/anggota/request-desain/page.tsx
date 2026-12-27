import { Palette, Plus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { KartuRequest } from "@/components/desain/KartuRequest";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requirePortalUser } from "@/lib/authz/session";
import { requestSaya } from "@/lib/services/desain";
import { muatHalaman } from "@/lib/services/guard-page";

export const metadata: Metadata = { title: "Request Desain" };

const AJUKAN = (
  <Button asChild>
    <Link href="/anggota/request-desain/baru">
      <Plus data-icon="inline-start" aria-hidden="true" />
      Ajukan request
    </Link>
  </Button>
);

export default async function Page() {
  const user = await requirePortalUser("anggota");
  const r = await muatHalaman(() => requestSaya(user));
  if (!r.ok) return <AccessDenied backHref="/anggota" what="request desain" />;
  const d = r.data;

  return (
    <>
      <PageHeader
        title="Request desain"
        description="Ajukan permintaan desain ke Huminfo dan pantau setiap tahapnya. Anda meninjau hasil, meminta revisi, lalu menyetujui."
        breadcrumbs={crumbsFor("anggota", "/anggota/request-desain")}
        actions={AJUKAN}
      />
      {d.perluTindakan > 0 ? (
        <p className="mb-4 flex items-center gap-2 rounded-lg bg-warning-subtle px-3 py-2 text-sm text-warning-text" role="status">
          <Badge variant="warning" className="nums">
            {d.perluTindakan}
          </Badge>
          request menunggu review Anda: setujui atau minta revisi.
        </p>
      ) : null}
      {d.items.length === 0 ? (
        <EmptyState icon={Palette} title="Belum ada request" description="Request yang Anda ajukan ke Huminfo tampil di sini beserta statusnya." action={AJUKAN} />
      ) : (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Request desain saya">
          {d.items.map((i) => (
            <li key={i.id}>
              <KartuRequest item={i} href={`/anggota/request-desain/${i.id}`} tampilPemohon={false} tampilStatus tingkatJudul={2} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
