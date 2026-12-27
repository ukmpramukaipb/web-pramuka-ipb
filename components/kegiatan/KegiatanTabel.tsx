import { CalendarOff } from "lucide-react";
import { EmptyState } from "@/components/patterns/EmptyState";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { KegiatanItem } from "@/lib/services/kegiatan";
import { LaporanDialog, StatusKegiatanDialog } from "./KegiatanAksi";
import { fmtRentangTanggal } from "./waktu";

/** Daftar Kegiatan beserta status dan aksi bagi yang berwenang (Req 10.3, 10.4, 10.6). */
export function KegiatanTabel({ items }: { items: readonly KegiatanItem[] }) {
  if (items.length === 0) return <EmptyState icon={CalendarOff} title="Belum ada kegiatan" description="Buat kegiatan dari Program Kerja atau sebagai kegiatan insidental, lengkap dengan Ketua dan susunan Reka Kerja." />;
  return (
    <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
      <Table>
        <TableCaption className="sr-only">Daftar kegiatan beserta status</TableCaption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead scope="col">Kegiatan</TableHead>
            <TableHead scope="col" className="hidden md:table-cell">
              Ketua Reka Kerja
            </TableHead>
            <TableHead scope="col">Status</TableHead>
            <TableHead scope="col" className="hidden sm:table-cell">
              <span className="sr-only">Aksi</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {items.map((k) => {
            const aksi = k.bolehKelola ? (
              <div className="flex flex-wrap items-center gap-2">
                {k.status === "Berlangsung" ? <LaporanDialog kegiatanId={k.id} nama={k.nama} /> : null}
                <StatusKegiatanDialog id={k.id} nama={k.nama} status={k.status} />
              </div>
            ) : null;
            return (
              <TableRow key={k.id}>
                <TableCell className="min-w-0 whitespace-normal">
                  <div className="flex flex-col gap-0.5">
                    <span className="font-semibold text-foreground">{k.nama}</span>
                    <span className="text-xs text-muted-foreground">
                      {k.bidangNama ?? "Tanpa bidang"}
                      {k.programNama ? ` · ${k.programNama}` : " · Insidental"}
                    </span>
                    <span className="nums text-xs text-muted-foreground">
                      {fmtRentangTanggal(k.mulai, k.selesai)}
                      {k.lokasi ? ` · ${k.lokasi}` : ""}
                    </span>
                    <span className="text-xs text-muted-foreground md:hidden">
                      Ketua: {k.ketuaNama ?? "—"} · {k.jumlahReka} anggota
                    </span>
                    {aksi ? <div className="mt-2 sm:hidden">{aksi}</div> : null}
                  </div>
                </TableCell>
                <TableCell className="hidden whitespace-normal md:table-cell">
                  <div className="flex flex-col">
                    <span className="text-sm text-foreground">{k.ketuaNama ?? "—"}</span>
                    <span className="nums text-xs text-muted-foreground">{k.jumlahReka} anggota Reka Kerja</span>
                  </div>
                </TableCell>
                <TableCell className="whitespace-normal">
                  <div className="flex flex-col items-start gap-1">
                    <StatusBadge domain="kegiatan" status={k.status} />
                    {k.jumlahLaporan > 0 ? <span className="nums text-xs text-muted-foreground">{k.jumlahLaporan} laporan</span> : null}
                  </div>
                </TableCell>
                <TableCell className="hidden whitespace-normal sm:table-cell">{aksi}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
