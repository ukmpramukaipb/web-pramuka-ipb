import { BookOpen } from "lucide-react";
import type { Metadata } from "next";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtRupiah, fmtTanggal } from "@/lib/format";
import { muatHalaman } from "@/lib/services/guard-page";
import { ringkasanBukuKas } from "@/lib/services/keuangan";

export const metadata: Metadata = { title: "Buku Kas" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => ringkasanBukuKas(user));
  if (!r.ok) return <AccessDenied what="buku kas" />;
  const d = r.data;

  return (
    <>
      <PageHeader
        title="Buku kas"
        description="Empat buku kas racana. Saldo = saldo awal + total pemasukan − total pengeluaran, tanpa transaksi yang dibatalkan."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/keuangan/buku-kas")}
      />
      {d.bukuKas.length === 0 ? (
        <EmptyState icon={BookOpen} title="Buku kas belum tersedia" description="Jalankan seed data untuk membuat empat buku kas bawaan." />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {d.bukuKas.map((b) => (
            <Card key={b.id}>
              <CardHeader>
                <CardTitle>{b.nama}</CardTitle>
                <CardDescription>Bulan {d.labelBulan}: masuk {fmtRupiah(b.bulanIni.pemasukan)}, keluar {fmtRupiah(b.bulanIni.pengeluaran)}</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <p className={b.saldo < 0 ? "nums text-3xl font-semibold text-danger-text" : "nums text-3xl font-semibold text-foreground"}>{fmtRupiah(b.saldo)}</p>
                <dl className="nums grid grid-cols-3 gap-2 text-sm">
                  <div className="flex flex-col">
                    <dt className="text-xs text-muted-foreground">Saldo awal</dt>
                    <dd className="font-medium text-foreground">{fmtRupiah(b.saldoAwal)}</dd>
                  </div>
                  <div className="flex flex-col">
                    <dt className="text-xs text-muted-foreground">Pemasukan</dt>
                    <dd className="font-medium text-success-text">{fmtRupiah(b.pemasukan)}</dd>
                  </div>
                  <div className="flex flex-col">
                    <dt className="text-xs text-muted-foreground">Pengeluaran</dt>
                    <dd className="font-medium text-foreground">{fmtRupiah(b.pengeluaran)}</dd>
                  </div>
                </dl>
                <div className="flex flex-col gap-2">
                  <p className="text-sm font-semibold text-foreground">Mutasi terbaru</p>
                  {b.terbaru.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Belum ada mutasi.</p>
                  ) : (
                    <ul className="flex flex-col divide-y divide-border">
                      {b.terbaru.map((t) => (
                        <li key={t.id} className="flex items-start justify-between gap-3 py-2">
                          <div className="flex min-w-0 flex-col gap-1">
                            <span className="truncate text-sm font-medium text-foreground">{t.keterangan}</span>
                            <span className="nums text-xs text-muted-foreground">
                              {fmtTanggal(t.tanggal, "pendek")} · {t.kategori}
                            </span>
                            <StatusBadge domain="jenis_transaksi" status={t.jenis} />
                          </div>
                          <span className={t.jenis === "Pemasukan" ? "nums shrink-0 text-sm font-semibold text-success-text" : "nums shrink-0 text-sm font-semibold text-foreground"}>
                            {t.jenis === "Pemasukan" ? "+" : "−"}
                            {fmtRupiah(t.nominal)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
