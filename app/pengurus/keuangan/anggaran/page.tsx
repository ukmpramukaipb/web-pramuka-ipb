import { Target } from "lucide-react";
import type { Metadata } from "next";
import { AnggaranDialog } from "@/components/keuangan/DanaAksi";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtRupiah } from "@/lib/format";
import { muatHalaman } from "@/lib/services/guard-page";
import { rekapAnggaranKegiatan } from "@/lib/services/keuangan";

export const metadata: Metadata = { title: "Anggaran" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => rekapAnggaranKegiatan(user));
  if (!r.ok) return <AccessDenied what="anggaran kegiatan" />;
  const d = r.data;

  return (
    <>
      <PageHeader
        title="Anggaran kegiatan"
        description="Anggaran, dana yang dicairkan, realisasi pengeluaran, dan selisih per kegiatan. Realisasi mencakup seluruh pengeluaran yang tertaut ke kegiatan, termasuk pencairan."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/keuangan/anggaran")}
        actions={d.bolehKelola ? <AnggaranDialog kegiatan={d.kegiatan} /> : undefined}
      />
      {d.rekap.length === 0 ? (
        <EmptyState icon={Target} title="Belum ada anggaran kegiatan" description="Tetapkan anggaran sebuah kegiatan agar realisasi dan pengajuan dana dapat dibandingkan." />
      ) : (
        <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
          <Table>
            <TableCaption className="sr-only">Anggaran, dana disetujui, dicairkan, realisasi, dan selisih per kegiatan</TableCaption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col">Kegiatan</TableHead>
                <TableHead scope="col" className="text-right">
                  Anggaran
                </TableHead>
                <TableHead scope="col" className="hidden text-right md:table-cell">
                  Disetujui
                </TableHead>
                <TableHead scope="col" className="hidden text-right md:table-cell">
                  Dicairkan
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Realisasi
                </TableHead>
                <TableHead scope="col" className="text-right">
                  Selisih
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {d.rekap.map((k) => (
                <TableRow key={k.kegiatanId}>
                  <TableCell className="min-w-0 whitespace-normal">
                    <div className="flex flex-col items-start gap-1">
                      <span className="font-semibold text-foreground">{k.nama}</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <StatusBadge domain="kegiatan" status={k.status as "Direncanakan" | "Persiapan" | "Berlangsung" | "Selesai" | "Dibatalkan"} />
                        {k.melebihiAnggaran ? <Badge variant="danger">Melebihi anggaran</Badge> : null}
                      </div>
                    </div>
                  </TableCell>
                  <TableCell className="nums text-right">{k.anggaran === null ? <span className="text-muted-foreground">Belum ditetapkan</span> : fmtRupiah(k.anggaran)}</TableCell>
                  <TableCell className="nums hidden text-right md:table-cell">{fmtRupiah(k.totalDisetujui)}</TableCell>
                  <TableCell className="nums hidden text-right md:table-cell">{fmtRupiah(k.dicairkan)}</TableCell>
                  <TableCell className="nums text-right font-semibold text-foreground">{fmtRupiah(k.realisasi)}</TableCell>
                  <TableCell className={k.selisih !== null && k.selisih < 0 ? "nums text-right font-semibold text-danger-text" : "nums text-right text-label"}>{k.selisih === null ? "—" : fmtRupiah(k.selisih)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
