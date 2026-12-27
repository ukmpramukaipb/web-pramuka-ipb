import { Inbox } from "lucide-react";
import type { Metadata } from "next";
import { Bagian } from "@/components/dasbor/Bagian";
import { ApprovalCard } from "@/components/pembina/ApprovalCard";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { daftarPersetujuan } from "@/lib/services/pembinaan";

export const metadata: Metadata = { title: "Persetujuan" };

export default async function Page() {
  const user = await requirePortalUser("pembina");
  const r = await muatHalaman(() => daftarPersetujuan(user));
  if (!r.ok) return <AccessDenied what="daftar persetujuan" backHref="/pembina" />;
  const { menunggu, diputuskan, boleh } = r.data;

  return (
    <>
      <PageHeader
        title="Persetujuan"
        description="Pengajuan Dewan Racana untuk pemberhentian, rehabilitasi, kenaikan jenjang Pandega, dan penghargaan. Keputusan dan catatan Anda tersimpan di Log Audit; pelaksanaannya oleh Dewan Racana."
        breadcrumbs={crumbsFor("pembina", "/pembina/persetujuan")}
      />
      <div className="flex flex-col gap-10">
        <Bagian id="judul-menunggu" judul={`Menunggu keputusan (${menunggu.length})`} keterangan="Pengajuan terlama di atas.">
          {menunggu.length === 0 ? (
            <EmptyState icon={Inbox} title="Tidak ada pengajuan yang menunggu" description="Pengajuan baru dari Dewan Racana akan muncul di sini dan memberi notifikasi kepada Anda." />
          ) : (
            <ul className="grid gap-4 xl:grid-cols-2">
              {menunggu.map((p) => (
                <li key={p.id}>
                  <ApprovalCard p={p} bolehPutuskan={boleh.putuskan} />
                </li>
              ))}
            </ul>
          )}
        </Bagian>
        <Bagian id="judul-riwayat" judul={`Riwayat keputusan (${diputuskan.length})`}>
          {diputuskan.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada pengajuan yang diputuskan.</p>
          ) : (
            <ul className="grid gap-4 xl:grid-cols-2">
              {diputuskan.map((p) => (
                <li key={p.id}>
                  <ApprovalCard p={p} bolehPutuskan={false} />
                </li>
              ))}
            </ul>
          )}
        </Bagian>
      </div>
    </>
  );
}
