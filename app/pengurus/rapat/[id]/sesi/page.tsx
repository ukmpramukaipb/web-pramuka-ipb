import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { PageHeader } from "@/components/patterns/PageHeader";
import { rentangJamWIB, tanggalWIB } from "@/components/rapat/format";
import { QrPanel } from "@/components/rapat/QrPanel";
import { requirePortalUser } from "@/lib/authz/session";
import { LABEL_JENIS_RAPAT } from "@/lib/domain/rapat";
import { muatDetail } from "@/lib/services/guard-page";
import { statusSesi } from "@/lib/services/rapat";

export const metadata: Metadata = { title: "Layar QR Presensi" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requirePortalUser("pengurus");
  const r = await muatDetail(() => statusSesi(user, id));
  if (!r.ok) return <AccessDenied what="sesi presensi rapat ini" backHref="/pengurus/rapat" />;
  const s = r.data;
  const mulai = new Date(s.rapat.mulai);
  return (
    <>
      <PageHeader
        title={s.rapat.judul}
        description={`${LABEL_JENIS_RAPAT[s.rapat.jenisRapat]} · ${tanggalWIB(mulai)}, ${rentangJamWIB(mulai, null)}. Tampilkan layar ini ke peserta; kode berganti tiap 60 detik.`}
        breadcrumbs={[
          { title: "Portal Pengurus", href: "/pengurus" },
          { title: "Rapat", href: "/pengurus/rapat" },
          { title: s.rapat.judul, href: `/pengurus/rapat/${s.rapat.id}` },
          { title: "Presensi" },
        ]}
      />
      <QrPanel awal={s} />
    </>
  );
}
