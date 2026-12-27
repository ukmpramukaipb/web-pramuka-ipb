import type { Metadata } from "next";
import { KegiatanForm } from "@/components/kegiatan/KegiatanForm";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { PageHeader } from "@/components/patterns/PageHeader";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { opsiFormKegiatan } from "@/lib/services/kegiatan";

export const metadata: Metadata = { title: "Kegiatan Baru" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => opsiFormKegiatan(user));
  if (!r.ok || !r.data.bolehBuat) return <AccessDenied what="pembuatan kegiatan" backHref="/pengurus/program/kegiatan" />;
  const d = r.data;
  return (
    <>
      <PageHeader
        title="Kegiatan baru"
        description="Lengkapi tanggal, lokasi, Ketua Reka Kerja, dan susunan panitia. Anggota Reka Kerja langsung diberi tahu."
        breadcrumbs={[
          { title: "Portal Pengurus", href: "/pengurus" },
          { title: "Program Kerja & Kegiatan", href: "/pengurus/program" },
          { title: "Linimasa Kegiatan", href: "/pengurus/program/kegiatan" },
          { title: "Kegiatan baru" },
        ]}
      />
      <KegiatanForm anggota={d.anggota} program={d.program} bidang={d.bidangBoleh} batalHref="/pengurus/program/kegiatan" />
    </>
  );
}
