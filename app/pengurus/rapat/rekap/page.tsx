import { Download, FileSpreadsheet } from "lucide-react";
import type { Metadata } from "next";
import { FilterSlot, paramString, type SearchParams } from "@/components/anggota/cells";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatCard } from "@/components/patterns/StatCard";
import { geserBulan, labelBulan } from "@/components/rapat/format";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePortalUser } from "@/lib/authz/session";
import { kunciBulanWIB } from "@/lib/domain/waktu";
import { muatHalaman } from "@/lib/services/guard-page";
import { rekapPresensi } from "@/lib/services/rapat/rekap";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Rekap Kuorum & Presensi" };

export default async function Page({ searchParams }: { searchParams: SearchParams }) {
  const user = await requirePortalUser("pengurus");
  const sp = await searchParams;
  const param = { bulan: paramString(sp, "bulan"), periodeId: paramString(sp, "periode"), bidangId: paramString(sp, "bidang"), grup: paramString(sp, "grup") };
  const r = await muatHalaman(() => rekapPresensi(user, param));
  if (!r.ok) return <AccessDenied what="rekap presensi" />;
  const d = r.data;

  const sekarang = kunciBulanWIB(new Date());
  const bulanOpsi = Array.from({ length: 12 }, (_, i) => geserBulan(sekarang, -i)).map((b) => ({ value: b, label: labelBulan(b) }));
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries({ bulan: param.bulan, periode: param.periodeId, bidang: param.bidangId, grup: param.grup })) if (v) qs.set(k, v);
  const unduh = (format: "csv" | "pdf") => `/api/export/rekap-presensi?${new URLSearchParams([...qs, ["format", format]]).toString()}`;
  const perBidang = d.grup === "bidang";

  return (
    <>
      <PageHeader
        title="Rekap presensi dan kuorum"
        description="Persentase kehadiran dihitung dari rapat yang sudah ditutup sesinya (Hadir dan Terlambat dihitung hadir). Ekspor memakai angka yang sama dengan tampilan ini."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/rapat/rekap")}
        actions={
          d.rows.length > 0 ? (
            <>
              <Button asChild variant="outline">
                <a href={unduh("csv")} download>
                  <FileSpreadsheet data-icon="inline-start" aria-hidden="true" />
                  Ekspor CSV
                </a>
              </Button>
              <Button asChild variant="outline">
                <a href={unduh("pdf")} download>
                  <Download data-icon="inline-start" aria-hidden="true" />
                  Ekspor PDF
                </a>
              </Button>
            </>
          ) : null
        }
      />

      <div className="mb-6 flex flex-wrap items-center gap-2">
        <FilterSlot
          filters={[
            { param: "grup", label: "Kelompokkan", options: [{ value: "anggota", label: "Per anggota" }, { value: "bidang", label: "Per bidang" }] },
            { param: "periode", label: "Periode", options: d.opsiPeriode.map((p) => ({ value: p.id, label: `Periode ${p.nama}` })) },
            { param: "bulan", label: "Bulan", options: bulanOpsi },
            ...(d.opsiBidang.length ? [{ param: "bidang", label: "Bidang", options: d.opsiBidang.map((b) => ({ value: b.id, label: b.nama })) }] : []),
          ]}
        />
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <StatCard label="Cakupan" value={d.label} hint="Sesuai filter di atas" />
        <StatCard label="Rapat selesai" value={String(d.jumlahRapat)} unit="rapat" />
        <StatCard label="Rata-rata kehadiran" value={`${d.rataPersen}%`} hint="Hadir + Terlambat dari seluruh kewajiban" />
      </div>

      {d.rows.length === 0 ? (
        <EmptyState title="Belum ada data presensi" description="Rekap muncul setelah ada rapat yang sesi presensinya ditutup pada cakupan ini." />
      ) : (
        <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
          <Table>
            <TableCaption className="sr-only">Rekap kehadiran {perBidang ? "per bidang" : "per anggota"} — {d.label}</TableCaption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col">{perBidang ? "Bidang" : "Nama"}</TableHead>
                {perBidang ? null : (
                  <TableHead scope="col" className="hidden md:table-cell">
                    Bidang
                  </TableHead>
                )}
                <TableHead scope="col" className="text-right">
                  Wajib
                </TableHead>
                <TableHead scope="col" className="hidden text-right sm:table-cell">
                  Hadir
                </TableHead>
                <TableHead scope="col" className="hidden text-right sm:table-cell">
                  Terlambat
                </TableHead>
                <TableHead scope="col" className="hidden text-right md:table-cell">
                  Izin
                </TableHead>
                <TableHead scope="col" className="hidden text-right md:table-cell">
                  Sakit
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Alpa
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Kehadiran
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {d.rows.map((x) => (
                <TableRow key={x.kunci}>
                  <TableCell className="whitespace-normal">
                    <div className="flex flex-col">
                      <span className="font-medium text-foreground">{x.nama}</span>
                      <span className="nums text-xs text-muted-foreground">{x.nim}</span>
                    </div>
                  </TableCell>
                  {perBidang ? null : <TableCell className="hidden text-sm text-muted-foreground md:table-cell">{x.bidang}</TableCell>}
                  <TableCell className="nums text-right">{x.baris.total}</TableCell>
                  <TableCell className="nums hidden text-right sm:table-cell">{x.baris.hadir}</TableCell>
                  <TableCell className="nums hidden text-right sm:table-cell">{x.baris.terlambat}</TableCell>
                  <TableCell className="nums hidden text-right md:table-cell">{x.baris.izin}</TableCell>
                  <TableCell className="nums hidden text-right md:table-cell">{x.baris.sakit}</TableCell>
                  <TableCell className={cn("nums text-right", x.baris.alpa > 0 && "font-semibold text-danger-text")}>{x.baris.alpa}</TableCell>
                  <TableCell className="text-right">
                    <span className={cn("nums font-semibold", x.baris.persen >= 75 ? "text-success-text" : x.baris.persen >= 50 ? "text-warning-text" : "text-danger-text")}>{x.baris.persen}%</span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
