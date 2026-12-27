import { Wallet } from "lucide-react";
import type { Metadata } from "next";
import { UnggahBuktiIuranDialog } from "@/components/keuangan/IuranAksi";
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
import { iuranSaya } from "@/lib/services/keuangan";

export const metadata: Metadata = { title: "Iuran Saya" };

export default async function Page() {
  const user = await requirePortalUser("anggota");
  const r = await muatHalaman(() => iuranSaya(user));
  if (!r.ok) return <AccessDenied backHref="/anggota" what="halaman iuran" />;
  const d = r.data;

  return (
    <>
      <PageHeader
        title="Iuran saya"
        description="Status iuran bulanan dan unggah bukti transfer. Bendahara memverifikasi bukti sebelum iuran berstatus lunas."
        breadcrumbs={crumbsFor("anggota", "/anggota/iuran")}
      />
      {!d.punyaProfil ? (
        <EmptyState icon={Wallet} title="Profil Anggota belum tertaut" description="Akun ini belum terhubung ke buku induk sehingga tagihan iuran belum tersedia. Hubungi Sekretaris." />
      ) : (
        <div className="flex flex-col gap-6">
          <div className="grid gap-3 sm:grid-cols-3">
            <StatCard
              label="Total tunggakan"
              value={fmtRupiah(d.tunggakan)}
              hint={d.bulanTunggak === 0 ? "Tidak ada tunggakan" : `${d.bulanTunggak} bulan belum lunas`}
              delta={d.tunggakan > 0 ? { label: "Segera lunasi", direction: "naik", tone: "danger" } : undefined}
            />
            <StatCard label="Menunggu verifikasi" value={`${d.menunggu} bulan`} hint="Bukti sudah Anda kirim" />
            <StatCard label="Iuran per bulan" value={fmtRupiah(d.nominal)} hint="Minimal Rp1.000 sesuai adat racana" />
          </div>

          {d.items.length === 0 ? (
            <EmptyState icon={Wallet} title="Belum ada tagihan" description="Tagihan pertama terbit pada awal bulan berikutnya." />
          ) : (
            <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
              <Table>
                <TableCaption className="sr-only">Status iuran 12 bulan terakhir</TableCaption>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead scope="col">Bulan</TableHead>
                    <TableHead scope="col">Status</TableHead>
                    <TableHead scope="col" className="hidden text-right sm:table-cell">
                      Nominal
                    </TableHead>
                    <TableHead scope="col">Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {d.items.map((i) => (
                    <TableRow key={i.id}>
                      <TableCell className="whitespace-normal">
                        <div className="flex flex-col">
                          <span className="font-semibold text-foreground">{fmtBulan(i.bulan)}</span>
                          <span className="nums text-xs text-muted-foreground sm:hidden">{fmtRupiah(i.nominal)}</span>
                        </div>
                      </TableCell>
                      <TableCell className="whitespace-normal">
                        <StatusBadge domain="iuran" status={i.status} />
                      </TableCell>
                      <TableCell className="nums hidden text-right sm:table-cell">{fmtRupiah(i.nominal)}</TableCell>
                      <TableCell className="whitespace-normal">
                        {i.status === "Belum Lunas" ? <UnggahBuktiIuranDialog id={i.id} bulan={fmtBulan(i.bulan)} /> : i.status === "Menunggu Verifikasi" ? <UnggahBuktiIuranDialog id={i.id} bulan={fmtBulan(i.bulan)} ulang /> : null}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </div>
      )}
    </>
  );
}
