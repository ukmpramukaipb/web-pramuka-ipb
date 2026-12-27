import { Landmark } from "lucide-react";
import type { Metadata } from "next";
import { FilterSlot } from "@/components/anggota/cells";
import { CashflowChart } from "@/components/charts/lazy";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { DataTable } from "@/components/patterns/DataTable";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatCard } from "@/components/patterns/StatCard";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtBulan, fmtRupiah, fmtTanggal, fmtWaktu } from "@/lib/format";
import { muatHalaman } from "@/lib/services/guard-page";
import { dataTransparansi } from "@/lib/services/keuangan/transparansi";
import { bacaFilterTransparansi } from "@/lib/validation/keuangan";

export const metadata: Metadata = { title: "Transparansi Keuangan" };

/** Data keuangan harus tampak paling lambat 1 menit setelah Bendahara menyimpan (Req 20.6); Server Action juga me-revalidate halaman ini. */
export const revalidate = 60;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const COLUMNS = [
  { key: "tanggal", header: "Tanggal", hideOnMobile: true },
  { key: "uraian", header: "Uraian", className: "min-w-0 whitespace-normal" },
  { key: "buku", header: "Buku kas", hideOnMobile: true },
  { key: "nominal", header: "Nominal", align: "right" as const },
  { key: "bukti", header: "Bukti", hideOnMobile: true },
];

function Persamaan({ label, nilai, tanda }: { label: string; nilai: number; tanda?: "+" | "−" | "=" }) {
  return (
    <div className="flex min-w-0 flex-col">
      <dt className="text-xs text-muted-foreground">
        {tanda ? (
          <span className="mr-1 text-sm" aria-hidden="true">
            {tanda}
          </span>
        ) : null}
        {label}
      </dt>
      <dd className="nums text-base font-semibold break-words text-foreground">{fmtRupiah(nilai)}</dd>
    </div>
  );
}

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePortalUser("anggota");
  const filter = bacaFilterTransparansi(await searchParams);
  const r = await muatHalaman(() => dataTransparansi(user, filter));
  if (!r.ok) return <AccessDenied backHref="/anggota" what="transparansi keuangan" />;
  const d = r.data;
  const bulanan = [...d.cashflow].reverse();

  return (
    <>
      <PageHeader
        title="Transparansi keuangan"
        description="Arus kas racana terbuka bagi seluruh Anggota. Identitas pembayar iuran tidak ditampilkan; hanya total iuran per bulan."
        breadcrumbs={crumbsFor("anggota", "/anggota/transparansi")}
      />
      <div className="flex flex-col gap-8">
        <section aria-labelledby="judul-saldo" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h2 id="judul-saldo" className="text-base font-semibold text-foreground">
              Saldo setiap buku kas
            </h2>
            <p className="text-xs text-muted-foreground">
              Diperbarui <span className="nums">{fmtWaktu(d.diperbarui)} WIB</span>
            </p>
          </div>
          <div className="grid gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
            <Card className="justify-center bg-primary text-primary-foreground ring-0">
              <CardHeader>
                <CardDescription className="text-primary-foreground">Total saldo seluruh buku kas</CardDescription>
                <CardTitle className="nums text-3xl font-semibold tracking-tight sm:text-4xl" data-testid="total-saldo">
                  {fmtRupiah(d.totalSaldo)}
                </CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-xs text-primary-foreground">Saldo awal ditambah seluruh pemasukan, dikurangi seluruh pengeluaran. Transaksi yang dibatalkan tidak dihitung.</p>
              </CardContent>
            </Card>
            <div className="grid grid-cols-1 gap-3 min-[420px]:grid-cols-2">
              {d.bukuKas.map((b) => (
                <StatCard key={b.id} label={b.nama} value={fmtRupiah(b.saldo)} className="min-w-0" />
              ))}
            </div>
          </div>
        </section>

        <section aria-labelledby="judul-cashflow" className="flex flex-col gap-3">
          <h2 id="judul-cashflow" className="text-base font-semibold text-foreground">
            Arus kas 12 bulan terakhir
          </h2>
          <div className="grid gap-4 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
            <Card>
              <CardContent>
                <CashflowChart data={d.cashflow} />
              </CardContent>
            </Card>
            <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
              <Table>
                <TableCaption className="sr-only">Total pemasukan dan pengeluaran per bulan</TableCaption>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead scope="col">Bulan</TableHead>
                    <TableHead scope="col" className="text-right">
                      Masuk
                    </TableHead>
                    <TableHead scope="col" className="text-right">
                      Keluar
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody data-testid="tabel-bulanan">
                  {bulanan.map((b) => (
                    <TableRow key={b.bulan}>
                      <TableCell className="px-2 text-xs whitespace-normal text-label sm:text-sm">{fmtBulan(`${b.bulan}-01`)}</TableCell>
                      <TableCell className="nums px-2 text-right text-xs whitespace-normal text-success-text sm:text-sm">{fmtRupiah(b.pemasukan)}</TableCell>
                      <TableCell className="nums px-2 text-right text-xs whitespace-normal text-foreground sm:text-sm">{fmtRupiah(b.pengeluaran)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </div>
        </section>

        <section aria-labelledby="judul-transaksi" className="flex flex-col gap-3">
          <h2 id="judul-transaksi" className="text-base font-semibold text-foreground">
            Daftar transaksi
          </h2>
          <Card size="sm">
            <CardHeader>
              <CardTitle>Rekonsiliasi {d.labelBulanRingkasan}</CardTitle>
              <CardDescription>Selisih pemasukan dan pengeluaran selalu sama dengan selisih saldo akhir dan saldo awal bulan.</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-3 sm:grid-cols-4" data-testid="rekonsiliasi">
                <Persamaan label="Saldo awal" nilai={d.ringkasanBulan.saldoAwal} />
                <Persamaan label="Pemasukan" nilai={d.ringkasanBulan.pemasukan} tanda="+" />
                <Persamaan label="Pengeluaran" nilai={d.ringkasanBulan.pengeluaran} tanda="−" />
                <Persamaan label="Saldo akhir" nilai={d.ringkasanBulan.saldoAkhir} tanda="=" />
              </dl>
            </CardContent>
          </Card>

          <DataTable
            caption="Daftar transaksi keuangan racana"
            columns={COLUMNS}
            total={d.total}
            page={d.halaman}
            pageSize={d.ukuranHalaman}
            hasActiveFilters={d.saringanAktif}
            filters={
              <FilterSlot
                filters={[
                  { param: "bulan", label: "Bulan", options: d.opsi.bulan },
                  { param: "kategori", label: "Kategori", options: d.opsi.kategori.map((k) => ({ value: k, label: k })) },
                  { param: "buku", label: "Buku kas", options: d.opsi.bukuKas },
                  { param: "kegiatan", label: "Kegiatan", options: d.opsi.kegiatan },
                ]}
              />
            }
            emptyTitle="Belum ada transaksi"
            emptyDescription="Transaksi yang dicatat Bendahara tampil di sini paling lambat satu menit kemudian."
            rows={d.transaksi.map((t) => ({
              id: t.id,
              cells: {
                tanggal: <span className="nums text-sm whitespace-nowrap">{fmtTanggal(t.tanggal, "pendek")}</span>,
                uraian: (
                  <div className="flex min-w-0 flex-col gap-1">
                    <span className="font-semibold text-foreground">{t.keterangan}</span>
                    <span className="text-xs text-muted-foreground">
                      {t.kategori}
                      {t.kegiatanNama ? ` · ${t.kegiatanNama}` : ""}
                      <span className="sm:hidden nums"> · {fmtTanggal(t.tanggal, "pendek")} · {t.bukuKasNama}</span>
                    </span>
                    <div>
                      <StatusBadge domain="jenis_transaksi" status={t.jenis} />
                    </div>
                  </div>
                ),
                buku: <span className="text-sm text-label">{t.bukuKasNama}</span>,
                nominal: (
                  <span className={t.jenis === "Pemasukan" ? "font-semibold text-success-text" : "font-semibold text-foreground"}>
                    {t.jenis === "Pemasukan" ? "+" : "−"}
                    {fmtRupiah(t.nominal)}
                  </span>
                ),
                bukti: t.adaBukti ? (
                  <a className="text-sm font-medium text-primary underline-offset-4 hover:underline" href={`/api/export/bukti-transaksi?id=${t.id}`} target="_blank" rel="noopener noreferrer">
                    Lihat bukti
                  </a>
                ) : t.agregatIuran ? (
                  <span className="text-xs text-muted-foreground">Total bulanan</span>
                ) : null,
              },
            }))}
          />
          {d.total > 0 ? (
            <p className="nums text-sm text-muted-foreground" data-testid="total-saringan">
              {d.saringanAktif ? "Pada saringan ini" : "Seluruh transaksi"}: pemasukan <span className="font-semibold text-success-text">{fmtRupiah(d.totalSaringan.pemasukan)}</span>, pengeluaran{" "}
              <span className="font-semibold text-foreground">{fmtRupiah(d.totalSaringan.pengeluaran)}</span>.
            </p>
          ) : null}
        </section>
        {d.bukuKas.length === 0 ? <EmptyState icon={Landmark} title="Buku kas belum tersedia" description="Data keuangan akan tampil setelah Bendahara mencatat transaksi." /> : null}
      </div>
    </>
  );
}
