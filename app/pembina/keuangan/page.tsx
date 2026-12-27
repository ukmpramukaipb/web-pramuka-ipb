import type { Metadata } from "next";
import { CashflowChart } from "@/components/charts/lazy";
import { Bagian } from "@/components/dasbor/Bagian";
import { SaldoKas } from "@/components/dasbor/SaldoKas";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatCard } from "@/components/patterns/StatCard";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtRupiah } from "@/lib/format";
import { keuanganPembina } from "@/lib/services/dasbor";
import { muatHalaman } from "@/lib/services/guard-page";

export const metadata: Metadata = { title: "Ringkasan Keuangan" };

export default async function Page() {
  const user = await requirePortalUser("pembina");
  const r = await muatHalaman(() => keuanganPembina(user));
  if (!r.ok) return <AccessDenied what="ringkasan keuangan" backHref="/pembina" />;
  const d = r.data;

  return (
    <>
      <PageHeader title="Ringkasan keuangan" description="Saldo setiap buku kas dan cashflow bulanan. Hanya baca: pencatatan dan persetujuan dana dilakukan Bendahara dan Ketua DR." breadcrumbs={crumbsFor("pembina", "/pembina/keuangan")} />
      <div className="flex flex-col gap-10">
        <section aria-label="Saldo" className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <StatCard label="Total saldo" value={fmtRupiah(d.totalSaldo)} hint={`${d.bukuKas.length} buku kas`} className="md:col-span-2 xl:col-span-1" />
          {d.bukuKas.map((b) => (
            <StatCard
              key={b.id}
              label={b.nama}
              value={fmtRupiah(b.saldo)}
              hint={`${d.labelBulan}: +${fmtRupiah(b.bulanIni.pemasukan)} / −${fmtRupiah(b.bulanIni.pengeluaran)}`}
            />
          ))}
        </section>
        <Bagian id="judul-cashflow" judul="Cashflow 12 bulan terakhir" keterangan="Batang pemasukan dan pengeluaran, garis selisih per bulan.">
          <Card>
            <CardContent>
              <CashflowChart data={d.cashflow} />
            </CardContent>
          </Card>
        </Bagian>
        <div className="grid gap-6 lg:grid-cols-2">
          <SaldoKas bukuKas={d.bukuKas} />
          <Card className="h-full">
            <CardHeader>
              <CardTitle className="flex items-center justify-between gap-2">
                Kegiatan melebihi anggaran
                <Badge variant={d.melebihiAnggaran.length ? "danger" : "neutral"}>{d.melebihiAnggaran.length}</Badge>
              </CardTitle>
              <CardDescription>Total pengajuan dana yang disetujui melampaui anggaran kegiatan.</CardDescription>
            </CardHeader>
            <CardContent>
              {d.melebihiAnggaran.length === 0 ? (
                <p className="text-sm text-muted-foreground">Tidak ada kegiatan yang melebihi anggaran.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-border">
                  {d.melebihiAnggaran.map((k) => (
                    <li key={k.kegiatanId} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                      <span className="font-semibold text-foreground">{k.nama}</span>
                      <p className="nums text-xs text-muted-foreground">
                        Anggaran {k.anggaran === null ? "—" : fmtRupiah(k.anggaran)} · disetujui {fmtRupiah(k.totalDisetujui)}
                      </p>
                      <Badge variant="danger" className="w-fit">
                        Melebihi anggaran
                      </Badge>
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
