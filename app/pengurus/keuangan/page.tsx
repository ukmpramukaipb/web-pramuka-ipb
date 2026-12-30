import { FileWarning } from "lucide-react";
import type { Metadata } from "next";
import { FilterSlot } from "@/components/anggota/cells";
import { CatatTransaksiDialog, BatalkanTransaksiDialog, LampirkanBuktiDialog, UbahTransaksiDialog } from "@/components/keuangan/TransaksiAksi";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { DataTable } from "@/components/patterns/DataTable";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatCard } from "@/components/patterns/StatCard";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtRupiah, fmtTanggal } from "@/lib/format";
import { muatHalaman } from "@/lib/services/guard-page";
import { daftarTransaksi, opsiFormTransaksi, UKURAN_HALAMAN } from "@/lib/services/keuangan";
import { hariIni } from "@/lib/services/organisasi/types";

export const metadata: Metadata = { title: "Transaksi" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const COLUMNS = [
  { key: "tanggal", header: "Tanggal", hideOnMobile: true },
  { key: "uraian", header: "Uraian", className: "min-w-0 whitespace-normal" },
  { key: "buku", header: "Buku kas", hideOnMobile: true },
  { key: "nominal", header: "Nominal", align: "right" as const },
  { key: "bukti", header: "Bukti", hideOnMobile: true },
  { key: "aksi", header: "Aksi" },
];

const satu = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) || undefined;

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePortalUser("pengurus");
  const q = await searchParams;
  const halaman = Number(satu(q.page));
  const r = await muatHalaman(async () => {
    const [d, opsi] = await Promise.all([
      daftarTransaksi(user, { bulan: satu(q.bulan), bukuKasId: satu(q.buku), jenis: satu(q.jenis), halaman: Number.isInteger(halaman) && halaman >= 1 ? halaman : 1 }),
      opsiFormTransaksi(user),
    ]);
    return { d, opsi };
  });
  if (!r.ok) return <AccessDenied what="pencatatan keuangan" />;
  const { d, opsi } = r.data;
  const hari = hariIni();
  const opsiForm = { bukuKas: opsi.bukuKas, kegiatan: opsi.kegiatan, hari };
  const adaFilter = Boolean(satu(q.bulan) || satu(q.buku) || satu(q.jenis));
  const totalSaldo = d.bukuKas.reduce((s, b) => s + b.saldo, 0);

  return (
    <>
      <PageHeader
        title="Transaksi"
        description="Catatan pemasukan dan pengeluaran seluruh buku kas. Saldo dihitung dari transaksi, bukan disimpan."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/keuangan")}
        actions={d.bolehKelola ? <CatatTransaksiDialog opsi={opsiForm} /> : undefined}
      />
      <div className="flex flex-col gap-6">
        <section aria-labelledby="judul-saldo" className="flex flex-col gap-3">
          <h2 id="judul-saldo" className="text-base font-semibold text-foreground">
            Saldo buku kas
            <span className="nums ml-2 text-sm font-normal text-muted-foreground">Total {fmtRupiah(totalSaldo)}</span>
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            {d.bukuKas.map((b) => (
              <StatCard key={b.id} label={b.nama} value={fmtRupiah(b.saldo)} hint={b.saldo < 0 ? "Saldo negatif" : undefined} />
            ))}
          </div>
        </section>

        {d.tunggakan.length > 0 ? (
          <section aria-labelledby="judul-tunggakan" className="flex flex-col gap-3">
            <Alert className="bg-warning-subtle text-warning-text *:data-[slot=alert-description]:text-warning-text">
              <FileWarning aria-hidden="true" />
              <AlertTitle id="judul-tunggakan">{d.tunggakan.length} pengeluaran bukti belum lengkap</AlertTitle>
              <AlertDescription>Lampirkan nota atau kuitansi agar laporan dapat dipertanggungjawabkan.</AlertDescription>
            </Alert>
            <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10" aria-label="Daftar tunggakan bukti">
              {d.tunggakan.map((t) => {
                const ringkas = `${t.kategori} ${fmtRupiah(t.nominal)}`;
                return (
                  <li key={t.id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 flex-col">
                      <span className="truncate font-semibold text-foreground">{t.keterangan}</span>
                      <span className="nums text-xs text-muted-foreground">
                        {fmtTanggal(t.tanggal, "pendek")} · {t.bukuKasNama} · {fmtRupiah(t.nominal)}
                      </span>
                    </div>
                    {d.bolehKelola ? <LampirkanBuktiDialog id={t.id} ringkas={ringkas} /> : null}
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        <section aria-labelledby="judul-daftar" className="flex flex-col gap-3">
          <h2 id="judul-daftar" className="sr-only">
            Daftar transaksi
          </h2>
          <DataTable
            caption="Daftar transaksi keuangan"
            columns={COLUMNS}
            total={d.total}
            page={d.halaman}
            pageSize={UKURAN_HALAMAN}
            hasActiveFilters={adaFilter}
            filters={
              <FilterSlot
                filters={[
                  { param: "bulan", label: "Bulan", options: d.opsiBulan },
                  { param: "buku", label: "Buku kas", options: d.bukuKas.map((b) => ({ value: b.id, label: b.nama })) },
                  { param: "jenis", label: "Jenis", options: [{ value: "Pemasukan", label: "Pemasukan" }, { value: "Pengeluaran", label: "Pengeluaran" }] },
                ]}
              />
            }
            emptyTitle="Belum ada transaksi"
            emptyDescription="Catat pemasukan atau pengeluaran pertama untuk mulai membangun buku kas."
            rows={d.items.map((t) => ({
              id: t.id,
              cells: {
                tanggal: <span className="nums text-sm whitespace-nowrap">{fmtTanggal(t.tanggal, "pendek")}</span>,
                uraian: (
                  <div className={t.dibatalkan ? "flex min-w-0 flex-col gap-1 opacity-60" : "flex min-w-0 flex-col gap-1"}>
                    <span className={t.dibatalkan ? "font-semibold text-foreground line-through" : "font-semibold text-foreground"}>{t.keterangan}</span>
                    <span className="text-xs text-muted-foreground">
                      {t.kategori}
                      {t.kegiatanNama ? ` · ${t.kegiatanNama}` : ""}
                      <span className="sm:hidden nums"> · {fmtTanggal(t.tanggal, "pendek")} · {t.bukuKasNama}</span>
                    </span>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <StatusBadge domain="jenis_transaksi" status={t.jenis} />
                      {t.dibatalkan ? <span className="text-xs text-danger-text">Dibatalkan: {t.alasanUbah}</span> : null}
                      {!t.dibatalkan && t.buktiStatus === "belum" ? (
                        <span className="sm:hidden">
                          <StatusBadge domain="bukti_transaksi" status="belum" />
                        </span>
                      ) : null}
                    </div>
                  </div>
                ),
                buku: <span className="text-sm text-label">{t.bukuKasNama}</span>,
                nominal: <span className={t.jenis === "Pemasukan" ? "font-semibold text-success-text" : "font-semibold text-foreground"}>{t.jenis === "Pemasukan" ? "+" : "−"}{fmtRupiah(t.nominal)}</span>,
                bukti: t.dibatalkan ? null : t.jenis === "Pengeluaran" || t.adaBukti ? (
                  t.adaBukti ? (
                    <a className="text-sm font-medium text-primary underline-offset-4 hover:underline" href={`/api/export/bukti-transaksi?id=${t.id}`} target="_blank" rel="noopener noreferrer">
                      Lihat bukti
                    </a>
                  ) : (
                    <StatusBadge domain="bukti_transaksi" status="belum" />
                  )
                ) : null,
                aksi:
                  t.bolehUbah && d.bolehKelola ? (
                    <div className="flex flex-wrap items-center gap-1">
                      <UbahTransaksiDialog nilai={{ id: t.id, jenis: t.jenis, tanggal: t.tanggal, nominal: t.nominal, kategori: t.kategori, keterangan: t.keterangan, kegiatanId: t.kegiatanId }} kegiatan={opsi.kegiatan} />
                      <BatalkanTransaksiDialog id={t.id} ringkas={`${t.keterangan} (${fmtRupiah(t.nominal)})`} />
                    </div>
                  ) : t.dariIuran ? (
                    <span className="text-xs text-muted-foreground">Dari iuran</span>
                  ) : t.dariTagihan ? (
                    <span className="text-xs text-muted-foreground">Dari tagihan</span>
                  ) : t.dariPencairan ? (
                    <span className="text-xs text-muted-foreground">Dari pencairan</span>
                  ) : null,
              },
            }))}
          />
        </section>
      </div>
    </>
  );
}
