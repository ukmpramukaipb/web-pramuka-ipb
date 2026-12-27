import { CalendarOff } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/patterns/EmptyState";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { LABEL_JENIS_RAPAT } from "@/lib/domain/rapat";
import type { RapatItem } from "@/lib/services/rapat";
import { rentangJamWIB, tanggalSingkatWIB } from "./format";

const labelSesi = { belum: "Sesi belum dibuka", terbuka: "Sesi presensi terbuka", ditutup: "Sesi ditutup" } as const;

/** Daftar rapat sebagai tabel; kolom Peserta dan Sesi disembunyikan di ponsel. */
export function RapatTabel({ items, caption, emptyTitle, emptyDescription, detailHref }: { items: readonly RapatItem[]; caption: string; emptyTitle: string; emptyDescription: string; detailHref: (id: string) => string }) {
  if (items.length === 0) return <EmptyState icon={CalendarOff} title={emptyTitle} description={emptyDescription} />;
  return (
    <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
      <Table>
        <TableCaption className="sr-only">{caption}</TableCaption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead scope="col">Rapat</TableHead>
            <TableHead scope="col">Waktu</TableHead>
            <TableHead scope="col" className="hidden sm:table-cell">
              Peserta wajib
            </TableHead>
            <TableHead scope="col">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((r) => (
            <TableRow key={r.id}>
              <TableCell className="min-w-0 whitespace-normal">
                <div className="flex flex-col gap-0.5">
                  <Link href={detailHref(r.id)} className="-mx-1 w-fit rounded px-1 font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                    {r.judul}
                  </Link>
                  <span className="text-xs text-muted-foreground">
                    {LABEL_JENIS_RAPAT[r.jenisRapat]}
                    {r.bidangNama ? ` · ${r.bidangNama}` : ""}
                  </span>
                </div>
              </TableCell>
              <TableCell className="whitespace-normal">
                <div className="flex flex-col">
                  <span className="text-sm font-medium text-foreground">{tanggalSingkatWIB(r.mulai)}</span>
                  <span className="nums text-xs text-muted-foreground">{rentangJamWIB(r.mulai, r.selesai)}</span>
                </div>
              </TableCell>
              <TableCell className="nums hidden sm:table-cell">{r.jumlahPeserta}</TableCell>
              <TableCell className="whitespace-normal">
                <div className="flex flex-col items-start gap-1">
                  <StatusBadge domain="rapat" status={r.status} />
                  {r.status === "terjadwal" && r.sesi === "terbuka" ? <Badge variant="outline">{labelSesi.terbuka}</Badge> : null}
                </div>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
