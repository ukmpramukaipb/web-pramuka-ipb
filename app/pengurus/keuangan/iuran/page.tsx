import { Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BayarIuranButton, NominalIuranDialog, VerifikasiIuranAksi } from "@/components/keuangan/IuranAksi";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatCard } from "@/components/patterns/StatCard";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtBulan, fmtRupiah } from "@/lib/format";
import { muatHalaman } from "@/lib/services/guard-page";
import { daftarIuran } from "@/lib/services/keuangan";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Iuran" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePortalUser("pengurus");
  const q = await searchParams;
  const bulanQ = Array.isArray(q.bulan) ? q.bulan[0] : q.bulan;
  const r = await muatHalaman(() => daftarIuran(user, bulanQ));
  if (!r.ok) return <AccessDenied what="iuran anggota" />;
  const d = r.data;

  return (
    <>
      <PageHeader
        title="Iuran"
        description={`Tagihan bulanan dibuat otomatis tiap awal bulan untuk seluruh Anggota aktif. Nominal saat ini ${fmtRupiah(d.nominal)} per Anggota.`}
        breadcrumbs={crumbsFor("pengurus", "/pengurus/keuangan/iuran")}
        actions={d.bolehKelola ? <NominalIuranDialog nominal={d.nominal} /> : undefined}
      />
      <div className="flex flex-col gap-6">
        <nav aria-label="Pilih bulan tagihan" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          {d.opsiBulan.map((b) => (
            <Link
              key={b.value}
              href={`/pengurus/keuangan/iuran?bulan=${b.value}`}
              aria-current={b.value === d.bulan ? "page" : undefined}
              className={cn(
                "inline-flex h-9 shrink-0 items-center rounded-full px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
                b.value === d.bulan ? "bg-primary text-primary-foreground" : "bg-muted text-label hover:bg-primary-subtle hover:text-primary-hover",
              )}
            >
              {b.label}
            </Link>
          ))}
        </nav>

        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard label="Lunas" value={`${d.ringkasan.lunas.jumlah} Anggota`} hint={fmtRupiah(d.ringkasan.lunas.total)} />
          <StatCard label="Menunggu verifikasi" value={`${d.ringkasan.menunggu.jumlah} Anggota`} hint={fmtRupiah(d.ringkasan.menunggu.total)} />
          <StatCard label="Belum lunas" value={`${d.ringkasan.belum.jumlah} Anggota`} hint={fmtRupiah(d.ringkasan.belum.total)} />
        </div>

        {d.rows.length === 0 ? (
          <EmptyState icon={Users} title={`Belum ada tagihan ${fmtBulan(d.bulan)}`} description="Tagihan dibuat otomatis oleh pekerjaan harian pada awal bulan untuk Anggota yang berstatus aktif." />
        ) : (
          <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
            <Table>
              <TableCaption className="sr-only">Tagihan iuran {fmtBulan(d.bulan)} per Anggota</TableCaption>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead scope="col">Anggota</TableHead>
                  <TableHead scope="col">Status</TableHead>
                  <TableHead scope="col" className="hidden text-right sm:table-cell">
                    Nominal
                  </TableHead>
                  <TableHead scope="col">Aksi</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.rows.map((i) => (
                  <TableRow key={i.id}>
                    <TableCell className="min-w-0 whitespace-normal">
                      <div className="flex flex-col">
                        <span className="font-semibold text-foreground">{i.nama}</span>
                        <span className="nums text-xs text-muted-foreground sm:hidden">{fmtRupiah(i.nominal)}</span>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-normal">
                      <StatusBadge domain="iuran" status={i.status} />
                    </TableCell>
                    <TableCell className="nums hidden text-right sm:table-cell">{fmtRupiah(i.nominal)}</TableCell>
                    <TableCell className="whitespace-normal">
                      {!d.bolehKelola || i.status === "Lunas" ? null : i.status === "Menunggu Verifikasi" ? (
                        <VerifikasiIuranAksi id={i.id} nama={i.nama} bulan={fmtBulan(i.bulan)} nominal={i.nominal} />
                      ) : (
                        <BayarIuranButton id={i.id} nama={i.nama} bulan={fmtBulan(i.bulan)} nominal={i.nominal} />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </>
  );
}
