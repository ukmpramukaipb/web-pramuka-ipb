import { Lock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { TambahBidangDialog, UbahBidangDialog } from "@/components/admin/PeriodeBidangForms";
import { crumbsFor } from "@/components/patterns/crumbs";
import { DataTable } from "@/components/patterns/DataTable";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Badge } from "@/components/ui/badge";
import { requirePortalUser } from "@/lib/authz/session";
import { daftarBidang } from "@/lib/services/organisasi";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Bidang" };

export default async function Page({ searchParams }: { searchParams: Promise<{ periode?: string }> }) {
  const user = await requirePortalUser("pengurus");
  const { periode: periodeId } = await searchParams;
  const { periode, dipilih, bidang, kandidatKepala } = await daftarBidang(user, periodeId);
  const kandidat = kandidatKepala.map((k) => ({ value: k.id, label: k.punyaAkun ? k.nama : `${k.nama} (belum punya akun)` }));
  return (
    <>
      <PageHeader
        title="Bidang per Periode"
        description="Struktur Bidang setiap Periode. Kepala bidang yang dipilih di sini otomatis mendapat hak Kepala Bidang. Untuk menyusun pengurus tahun baru, pakai Ganti Kepengurusan."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/admin/bidang")}
        actions={dipilih ? <TambahBidangDialog periodeId={dipilih.id} periodeNama={dipilih.nama} kandidat={kandidat} /> : null}
      />
      {periode.length > 1 ? (
        <nav aria-label="Pilih Periode" className="mb-4 flex flex-wrap gap-1 rounded-lg bg-muted p-1 sm:w-fit">
          {periode.map((p) => {
            const aktif = p.id === dipilih?.id;
            return (
              <Link
                key={p.id}
                href={`/pengurus/admin/bidang?periode=${p.id}`}
                aria-current={aktif ? "page" : undefined}
                className={cn(
                  "nums flex min-h-11 items-center rounded-md px-4 text-sm font-medium text-muted-foreground transition-colors duration-150 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                  aktif && "bg-surface text-foreground shadow-sm",
                )}
              >
                {p.nama}
                {p.aktif ? <span className="ml-1.5 text-xs text-primary">· aktif</span> : null}
              </Link>
            );
          })}
        </nav>
      ) : null}
      <DataTable
        caption={`Bidang Periode ${dipilih?.nama ?? ""}`}
        columns={[
          { key: "nama", header: "Bidang" },
          { key: "kepala", header: "Kepala bidang" },
          { key: "aksi", header: "Aksi", align: "right" },
        ]}
        total={bidang.length}
        page={1}
        pageSize={Math.max(1, bidang.length)}
        emptyTitle={dipilih ? "Belum ada Bidang" : "Belum ada Periode"}
        emptyDescription={dipilih ? "Tambahkan Bidang untuk Periode ini." : "Buat kepengurusan pertama di Ganti Kepengurusan."}
        rows={bidang.map((b) => ({
          id: b.id,
          cells: {
            nama: (
              <div className="flex flex-col gap-1">
                <span className="font-semibold text-foreground">{b.nama}</span>
                {b.kodeSistem ? (
                  <Badge variant="neutral" className="gap-1">
                    <Lock aria-hidden="true" />
                    Mengatur hak berita dan desain
                  </Badge>
                ) : null}
              </div>
            ),
            kepala: b.kepalaNama ?? <span className="text-sm text-muted-foreground">Belum ditentukan</span>,
            aksi: <UbahBidangDialog bidang={b} kandidat={kandidat} periodeAktif={dipilih?.aktif ?? false} />,
          },
        }))}
      />
    </>
  );
}
