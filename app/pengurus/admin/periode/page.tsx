import { ArrowRight, RefreshCcw } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BuatPeriodeDialog } from "@/components/admin/PeriodeBidangForms";
import { crumbsFor } from "@/components/patterns/crumbs";
import { DataTable } from "@/components/patterns/DataTable";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Button } from "@/components/ui/button";
import { requirePortalUser } from "@/lib/authz/session";
import { daftarPeriode, hariIni } from "@/lib/services/organisasi";
import { saranPeriode } from "@/lib/services/organisasi/rencana";

export const metadata: Metadata = { title: "Periode" };

const tgl = new Intl.DateTimeFormat("id-ID", { dateStyle: "long", timeZone: "UTC" });
const fmt = (d: string) => tgl.format(new Date(`${d}T00:00:00Z`));

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const periode = await daftarPeriode(user);
  const aktif = periode.find((p) => p.aktif) ?? null;
  const today = hariIni();
  return (
    <>
      <PageHeader
        title="Periode kepengurusan"
        description="Riwayat periode kepengurusan. Hanya satu periode yang aktif. Untuk serah terima tahunan, pakai Ganti Kepengurusan."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/admin/periode")}
        actions={
          <Button asChild>
            <Link href="/pengurus/admin/ganti-kepengurusan">
              <RefreshCcw data-icon="inline-start" aria-hidden="true" />
              Ganti Kepengurusan
              <ArrowRight data-icon="inline-end" aria-hidden="true" />
            </Link>
          </Button>
        }
      />
      <DataTable
        caption="Daftar Periode"
        columns={[
          { key: "nama", header: "Periode" },
          { key: "rentang", header: "Rentang" },
          { key: "bidang", header: "Bidang", align: "right", hideOnMobile: true },
          { key: "status", header: "Status" },
        ]}
        total={periode.length}
        page={1}
        pageSize={Math.max(1, periode.length)}
        emptyTitle="Belum ada Periode"
        emptyDescription="Susun kepengurusan pertama lewat Ganti Kepengurusan."
        rows={periode.map((p) => ({
          id: p.id,
          cells: {
            nama: <span className="font-semibold text-foreground">{p.nama}</span>,
            rentang: (
              <span className="nums text-sm text-label">
                {fmt(p.mulai)} – {fmt(p.selesai)}
              </span>
            ),
            bidang: <span className="nums">{p.jumlahBidang}</span>,
            status: <StatusBadge domain="periode" status={p.aktif ? "aktif" : p.mulai > today ? "mendatang" : "selesai"} />,
          },
        }))}
      />
      <details className="mt-8 rounded-lg border border-border bg-surface px-4 py-3">
        <summary className="min-h-6 cursor-pointer text-sm font-medium text-label">Cara lanjutan: buat periode kosong tanpa menyusun pengurus</summary>
        <div className="mt-3 flex flex-col items-start gap-3">
          <p className="max-w-[70ch] text-sm text-muted-foreground">
            Hanya untuk keadaan khusus, misalnya memperbaiki data. Semua Peran kepengurusan langsung berakhir dan struktur organisasi kosong sampai diisi ulang satu per satu.
          </p>
          <BuatPeriodeDialog saran={saranPeriode(aktif?.selesai, today)} periodeAktif={aktif?.nama ?? null} />
        </div>
      </details>
    </>
  );
}
