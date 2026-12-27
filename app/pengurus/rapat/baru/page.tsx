import type { Metadata } from "next";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { PageHeader } from "@/components/patterns/PageHeader";
import { RapatForm } from "@/components/rapat/RapatForm";
import { requirePortalUser } from "@/lib/authz/session";
import { aksiBuatRapat } from "@/lib/actions/rapat";
import { muatHalaman } from "@/lib/services/guard-page";
import { opsiFormRapat } from "@/lib/services/rapat";

export const metadata: Metadata = { title: "Jadwalkan Rapat" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => opsiFormRapat(user));
  if (!r.ok) return <AccessDenied what="penjadwalan rapat" backHref="/pengurus/rapat" />;
  return (
    <>
      <PageHeader
        title="Jadwalkan rapat"
        description="Peserta wajib diisi otomatis menurut jenis rapat dan langsung menerima undangan. Pengingat dikirim 24 jam dan 1 jam sebelum mulai."
        breadcrumbs={[
          { title: "Portal Pengurus", href: "/pengurus" },
          { title: "Rapat", href: "/pengurus/rapat" },
          { title: "Jadwalkan rapat" },
        ]}
      />
      <RapatForm action={aksiBuatRapat} bidang={r.data.bidang} jenisBoleh={r.data.jenisBoleh} batalHref="/pengurus/rapat" />
    </>
  );
}
