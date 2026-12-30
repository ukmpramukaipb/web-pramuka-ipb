import { Download, Search, Users } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BelumBayarAksi, HapusTagihanDialog, StatusTagihanDialog, UbahTagihanDialog, VerifikasiKlaimAksi } from "@/components/keuangan/TagihanAksi";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatCard } from "@/components/patterns/StatCard";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requirePortalUser } from "@/lib/authz/session";
import { getStatusMeta } from "@/lib/design/status";
import { fmtRupiah, fmtTanggal, fmtWaktu } from "@/lib/format";
import { muatDetail } from "@/lib/services/guard-page";
import { rincianTagihan } from "@/lib/services/keuangan/tagihan";
import type { StatusTagihanAnggota } from "@/lib/services/keuangan/types";
import { cn } from "@/lib/utils";
import { bacaFilterRincian } from "@/lib/validation/keuangan-tagihan";

export const metadata: Metadata = { title: "Rincian Tagihan" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

type SearchParams = Promise<Record<string, string | string[] | undefined>>;

const chip = (aktif: boolean) =>
  cn(
    "inline-flex h-9 shrink-0 items-center rounded-full px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
    aktif ? "bg-primary text-primary-foreground" : "bg-muted text-label hover:bg-primary-subtle hover:text-primary-hover",
  );

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: SearchParams }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requirePortalUser("pengurus");
  const f = bacaFilterRincian(await searchParams);
  const r = await muatDetail(() => rincianTagihan(user, id, f));
  if (!r.ok) return <AccessDenied what="rincian tagihan ini" backHref="/pengurus/keuangan/tagihan" />;
  const d = r.data;
  const t = d.tagihan;
  const dasar = `/pengurus/keuangan/tagihan/${t.id}`;
  const href = (status?: string) => {
    const q = new URLSearchParams();
    if (status) q.set("status", status);
    if (d.saringan.q) q.set("q", d.saringan.q);
    const s = q.toString();
    return s ? `${dasar}?${s}` : dasar;
  };
  const jumlah: Record<StatusTagihanAnggota, number> = { belum_bayar: t.ringkas.belum, menunggu_verifikasi: t.ringkas.menunggu, lunas: t.ringkas.lunas, dibebaskan: t.ringkas.dibebaskan };
  const urutChip = ["menunggu_verifikasi", "belum_bayar", "lunas", "dibebaskan"] as const;

  return (
    <>
      <PageHeader
        title={t.judul}
        description={`${fmtRupiah(t.nominal)} per anggota · bayar paling lambat ${fmtTanggal(t.tenggat)} · ${t.sasaranLabel} · masuk ke ${t.bukuKasNama}`}
        breadcrumbs={crumbsFor("pengurus", "/pengurus/keuangan/tagihan", [{ title: t.judul }])}
        actions={
          <>
            <Button asChild variant="ghost">
              <a href={`/api/export/tagihan?id=${t.id}`} download>
                <Download data-icon="inline-start" aria-hidden="true" />
                Unduh CSV
              </a>
            </Button>
            {d.bolehKelola ? (
              <>
                <UbahTagihanDialog item={t} bukuKas={d.bukuKas} />
                <StatusTagihanDialog id={t.id} judul={t.judul} ditutup={t.ditutup} />
                {t.bolehHapus ? <HapusTagihanDialog id={t.id} judul={t.judul} /> : null}
              </>
            ) : null}
          </>
        }
      />
      <div className="flex flex-col gap-6">
        <div className="flex flex-wrap items-center gap-2">
          {t.ditutup ? <Badge variant="neutral">Ditutup, tidak menerima klaim baru</Badge> : <Badge variant="info">Terbuka</Badge>}
          {t.lewatTenggat ? <Badge variant="danger">Lewat tenggat</Badge> : null}
          {d.bolehKelola && !t.bolehHapus ? <span className="text-xs text-muted-foreground">Sudah ada pembayaran terverifikasi, jadi tagihan tidak bisa dihapus. Tutup saja bila sudah selesai.</span> : null}
        </div>
        {t.keterangan ? <p className="max-w-[70ch] text-sm break-words text-label">{t.keterangan}</p> : null}

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Lunas" value={`${t.ringkas.lunas} orang`} hint={fmtRupiah(t.ringkas.terkumpul)} />
          <StatCard label="Menunggu verifikasi" value={`${t.ringkas.menunggu} orang`} hint="Perlu diperiksa" />
          <StatCard label="Belum bayar" value={`${t.ringkas.belum} orang`} hint={fmtRupiah(t.ringkas.belum * t.nominal)} />
          <StatCard label="Dibebaskan" value={`${t.ringkas.dibebaskan} orang`} hint="Tanpa pemasukan" />
        </div>

        <div className="flex flex-col gap-3">
          <nav aria-label="Saring menurut status" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
            <Link href={href()} aria-current={!d.saringan.status ? "page" : undefined} className={chip(!d.saringan.status)}>
              Semua ({d.totalBaris})
            </Link>
            {urutChip.map((s) => (
              <Link key={s} href={href(s)} aria-current={d.saringan.status === s ? "page" : undefined} className={chip(d.saringan.status === s)}>
                {getStatusMeta("tagihan", s).label} ({jumlah[s]})
              </Link>
            ))}
          </nav>
          <form method="get" action={dasar} role="search" className="flex max-w-md gap-2">
            {d.saringan.status ? <input type="hidden" name="status" value={d.saringan.status} /> : null}
            <label htmlFor="cari-anggota" className="sr-only">
              Cari nama atau NIM
            </label>
            <Input id="cari-anggota" name="q" type="search" defaultValue={d.saringan.q} placeholder="Cari nama atau NIM" className="min-w-0 flex-1" />
            <Button type="submit" variant="outline">
              <Search data-icon="inline-start" aria-hidden="true" />
              Cari
            </Button>
          </form>
        </div>

        {d.rows.length === 0 ? (
          <EmptyState icon={Users} title="Tidak ada anggota yang cocok" description="Ubah saringan status atau kata pencarian." />
        ) : (
          <ul className="flex flex-col divide-y divide-border rounded-xl bg-card ring-1 ring-foreground/10" aria-label={`Status pembayaran ${t.judul}`}>
            {d.rows.map((b) => (
              <li key={b.id} className="flex flex-col gap-2 p-4 md:flex-row md:items-start md:justify-between" data-testid="baris-tagihan">
                <div className="flex min-w-0 flex-col gap-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold break-words text-foreground">{b.nama}</span>
                    <StatusBadge domain="tagihan" status={b.status} />
                  </div>
                  {b.keterangan ? <span className="nums text-xs text-muted-foreground">{b.keterangan}</span> : null}
                  {b.status === "menunggu_verifikasi" ? (
                    <span className="nums text-xs text-muted-foreground">
                      {b.klaimPada ? `Diklaim ${fmtWaktu(b.klaimPada)} WIB` : "Diklaim"}
                      {b.adaBukti ? " · ada bukti" : " · tanpa bukti"}
                    </span>
                  ) : null}
                  {b.catatanAnggota ? <span className="text-sm break-words text-label">Catatan anggota: {b.catatanAnggota}</span> : null}
                  {b.status === "belum_bayar" && b.alasanTolak ? <span className="text-sm break-words text-danger-text">Klaim terakhir ditolak: {b.alasanTolak}</span> : null}
                  {(b.status === "lunas" || b.status === "dibebaskan") && b.diverifikasiPada ? (
                    <span className="nums text-xs text-muted-foreground">
                      {b.status === "lunas" ? "Diverifikasi" : "Dibebaskan"} {fmtWaktu(b.diverifikasiPada)} WIB{b.diverifikasiOleh ? ` oleh ${b.diverifikasiOleh}` : ""}
                    </span>
                  ) : null}
                  {b.catatanBendahara ? <span className="text-sm break-words text-label">Catatan Bendahara: {b.catatanBendahara}</span> : null}
                </div>
                {d.bolehKelola ? (
                  b.status === "menunggu_verifikasi" ? (
                    <VerifikasiKlaimAksi id={b.id} nama={b.nama} judul={t.judul} nominal={t.nominal} bukuKasId={t.bukuKasId} bukuKas={d.bukuKas} adaBukti={b.adaBukti} />
                  ) : b.status === "belum_bayar" ? (
                    <BelumBayarAksi id={b.id} nama={b.nama} judul={t.judul} nominal={t.nominal} bukuKasId={t.bukuKasId} bukuKas={d.bukuKas} />
                  ) : null
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
