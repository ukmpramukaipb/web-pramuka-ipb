import { FileSpreadsheet, FileText } from "lucide-react";
import type { Metadata } from "next";
import { SelectField, TextField } from "@/components/forms/fields";
import { TabelLaporan } from "@/components/keuangan/TabelLaporan";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { InputTidakValidError } from "@/lib/services/errors";
import { muatHalaman } from "@/lib/services/guard-page";
import { laporanKegiatan, laporanKeuangan, opsiLaporan } from "@/lib/services/keuangan";
import { hariIni } from "@/lib/services/organisasi/types";

export const metadata: Metadata = { title: "Laporan Keuangan" };

type SearchParams = Promise<Record<string, string | string[] | undefined>>;
const satu = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v) ?? "";

/** Awal bulan 11 bulan lalu: bawaan rentang 12 bulan berjalan. */
function awalRentang(hari: string): string {
  const [y, m] = hari.split("-").map(Number) as [number, number];
  return new Date(Date.UTC(y, m - 12, 1)).toISOString().slice(0, 10);
}

function Unduh({ href, label, ikon }: { href: string; label: string; ikon: React.ReactNode }) {
  return (
    <Button asChild variant="outline" size="sm">
      <a href={href} download>
        {ikon}
        {label}
      </a>
    </Button>
  );
}

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePortalUser("pengurus");
  const q = await searchParams;
  const hari = hariIni();
  const dari = satu(q.dari) || awalRentang(hari);
  const sampai = satu(q.sampai) || hari;
  const buku = satu(q.buku);
  const kegiatanId = satu(q.kegiatan);

  const r = await muatHalaman(async () => {
    const opsi = await opsiLaporan(user);
    let galat: string | null = null;
    const laporan = await laporanKeuangan(user, { dari, sampai, buku }).catch((e: unknown) => {
      if (e instanceof InputTidakValidError) {
        galat = Object.values(e.fieldErrors)[0] ?? e.message;
        return null;
      }
      throw e;
    });
    const lpj = kegiatanId ? await laporanKegiatan(user, { kegiatan: kegiatanId }).catch(() => null) : null;
    return { opsi, laporan, galat: galat as string | null, lpj };
  });
  if (!r.ok) return <AccessDenied what="laporan keuangan" />;
  const { opsi, laporan, galat, lpj } = r.data;
  const qs = new URLSearchParams({ dari, sampai, ...(buku ? { buku } : {}) }).toString();

  return (
    <>
      <PageHeader
        title="Laporan keuangan"
        description="Saldo awal, rincian pemasukan dan pengeluaran per kategori, serta saldo akhir untuk rentang tanggal dan buku kas pilihan. Berkas PDF dan XLSX memuat angka yang sama dengan layar."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/keuangan/laporan")}
      />
      <div className="flex flex-col gap-8">
        <section aria-labelledby="judul-periode" className="flex flex-col gap-4">
          <h2 id="judul-periode" className="sr-only">
            Laporan per rentang tanggal
          </h2>
          <Card>
            <CardContent>
              <form method="get" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[repeat(3,minmax(0,1fr))_auto] lg:items-end">
                <TextField name="dari" label="Dari tanggal" type="date" required defaultValue={dari} />
                <TextField name="sampai" label="Sampai tanggal" type="date" required defaultValue={sampai} />
                <SelectField name="buku" label="Buku kas" allowEmpty="Semua buku kas" defaultValue={buku || null} options={opsi.bukuKas.map((b) => ({ value: b.id, label: b.nama }))} />
                <Button type="submit">Tampilkan</Button>
                {kegiatanId ? <input type="hidden" name="kegiatan" value={kegiatanId} /> : null}
              </form>
            </CardContent>
          </Card>
          {galat ? (
            <p role="alert" className="text-sm text-danger-text">
              {galat}
            </p>
          ) : laporan ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-muted-foreground">{laporan.dokumen.subjudul}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <Unduh href={`/api/export/laporan-keuangan?${qs}&format=pdf`} label="Unduh PDF" ikon={<FileText data-icon="inline-start" aria-hidden="true" />} />
                  <Unduh href={`/api/export/laporan-keuangan?${qs}&format=xlsx`} label="Unduh XLSX" ikon={<FileSpreadsheet data-icon="inline-start" aria-hidden="true" />} />
                </div>
              </div>
              <TabelLaporan dokumen={laporan.dokumen} />
            </>
          ) : null}
        </section>

        <section aria-labelledby="judul-lpj" className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle id="judul-lpj">Laporan kegiatan untuk LPJ</CardTitle>
              <CardDescription>Anggaran, realisasi, dan daftar bukti sebuah kegiatan. Lampirkan pada LPJ setelah kegiatan berstatus Selesai.</CardDescription>
            </CardHeader>
            <CardContent>
              <form method="get" className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-end">
                <input type="hidden" name="dari" value={dari} />
                <input type="hidden" name="sampai" value={sampai} />
                {buku ? <input type="hidden" name="buku" value={buku} /> : null}
                <SelectField name="kegiatan" label="Kegiatan" placeholder="Pilih kegiatan" defaultValue={kegiatanId || null} options={opsi.kegiatan.map((g) => ({ value: g.id, label: g.status === "Selesai" ? `${g.nama} (selesai)` : g.nama }))} />
                <Button type="submit" variant="outline">
                  Tampilkan
                </Button>
              </form>
            </CardContent>
          </Card>
          {lpj ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm text-muted-foreground">{lpj.dokumen.subjudul}</p>
                  {lpj.model.melebihiAnggaran ? <Badge variant="danger">Melebihi anggaran</Badge> : null}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Unduh href={`/api/export/laporan-kegiatan?kegiatan=${kegiatanId}&format=pdf`} label="Unduh PDF" ikon={<FileText data-icon="inline-start" aria-hidden="true" />} />
                  <Unduh href={`/api/export/laporan-kegiatan?kegiatan=${kegiatanId}&format=xlsx`} label="Unduh XLSX" ikon={<FileSpreadsheet data-icon="inline-start" aria-hidden="true" />} />
                </div>
              </div>
              <TabelLaporan dokumen={lpj.dokumen} />
            </>
          ) : kegiatanId ? (
            <EmptyState title="Kegiatan tidak ditemukan" description="Pilih kegiatan dari daftar." />
          ) : null}
        </section>
      </div>
    </>
  );
}
