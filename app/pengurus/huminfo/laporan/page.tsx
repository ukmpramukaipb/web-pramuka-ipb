import { BarChart3 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { LaporanDesainChart } from "@/components/charts/lazy";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatCard } from "@/components/patterns/StatCard";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtBulan } from "@/lib/format";
import { laporanBulananDesain } from "@/lib/services/desain";
import { muatHalaman } from "@/lib/services/guard-page";

export const metadata: Metadata = { title: "Laporan Bulanan Huminfo" };

const satu = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const persen = (n: number | null) => (n === null ? undefined : `${n.toLocaleString("id-ID")}%`);

export default async function Page({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const user = await requirePortalUser("pengurus");
  const q = await searchParams;
  const r = await muatHalaman(() => laporanBulananDesain(user, satu(q.bulan)));
  if (!r.ok) return <AccessDenied what="laporan bulanan Huminfo" />;
  const { laporan: l, opsiBulan, sebelumnya, bulanSebelumnya } = r.data;

  return (
    <>
      <PageHeader
        title="Laporan bulanan huminfo"
        description="Jumlah request per Bidang, persentase request yang disetujui sebelum tenggat, dan rata-rata revisi. Bulan mengikuti tanggal pengajuan."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/huminfo/laporan")}
      />
      <div className="flex min-w-0 flex-col gap-6">
        <nav aria-label="Pilih bulan" className="-mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1">
          {opsiBulan.map((b) => (
            <Button key={b} asChild size="sm" variant={b === l.bulan ? "default" : "outline"} className="shrink-0">
              <Link href={`/pengurus/huminfo/laporan?bulan=${b}`} aria-current={b === l.bulan ? "page" : undefined}>
                {fmtBulan(`${b}-01`)}
              </Link>
            </Button>
          ))}
        </nav>

        <section aria-label={`Ringkasan ${fmtBulan(`${l.bulan}-01`)}`} className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Request diajukan" value={String(l.total)} hint={sebelumnya ? `${sebelumnya.total} pada ${fmtBulan(`${bulanSebelumnya}-01`)}` : `${l.ditolak} ditolak`} />
          <StatCard label="Disetujui atau selesai" value={String(l.selesai)} hint={`${l.ditolak} ditolak`} />
          <StatCard
            label="Selesai sebelum tenggat"
            value={persen(l.persenTepatWaktu)}
            state={l.persenTepatWaktu === null ? "empty" : "ready"}
            emptyText="Belum ada request jatuh tempo"
            hint={`${l.tepatWaktu} dari ${l.jatuhTempo} request jatuh tempo`}
          />
          <StatCard
            label="Rata-rata revisi"
            value={l.rataRevisi === null ? undefined : l.rataRevisi.toLocaleString("id-ID")}
            unit="per request"
            state={l.rataRevisi === null ? "empty" : "ready"}
            emptyText="Belum ada request disetujui"
            hint="Dari request yang disetujui atau selesai"
          />
        </section>

        <Card>
          <CardHeader>
            <CardTitle>Request per Bidang</CardTitle>
            <CardDescription>Jumlah request yang diajukan dan yang sudah disetujui atau selesai, per Bidang pemohon.</CardDescription>
          </CardHeader>
          <CardContent>
            {l.perBidang.length === 0 ? (
              <EmptyState icon={BarChart3} title="Belum ada request" description="Tidak ada request desain yang diajukan pada bulan ini." />
            ) : (
              <div className="grid gap-6 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] lg:items-center">
                <LaporanDesainChart data={l.perBidang} />
                <table className="w-full text-sm">
                  <caption className="sr-only">Rincian request per Bidang</caption>
                  <thead>
                    <tr className="border-b border-border text-left text-xs text-muted-foreground">
                      <th scope="col" className="py-2 font-medium">
                        Bidang
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Diajukan
                      </th>
                      <th scope="col" className="py-2 text-right font-medium">
                        Selesai
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {l.perBidang.map((b) => (
                      <tr key={b.bidang} className="border-b border-border last:border-0">
                        <th scope="row" className="py-2 text-left font-medium text-foreground">
                          {b.bidang}
                        </th>
                        <td className="nums py-2 text-right">{b.jumlah}</td>
                        <td className="nums py-2 text-right">{b.selesai}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>

        <p className="text-xs text-muted-foreground">
          Selesai sebelum tenggat = disetujui pemohon pada atau sebelum tenggat, dihitung dari request yang tidak ditolak dan sudah disetujui atau tenggatnya telah lewat.
        </p>
      </div>
    </>
  );
}
