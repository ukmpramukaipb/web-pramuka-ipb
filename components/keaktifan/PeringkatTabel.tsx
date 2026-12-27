import { ArrowDownRight, ArrowRight, ArrowUpRight, Trophy } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/patterns/EmptyState";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { BarisKeaktifan } from "@/lib/services/keaktifan";

function Selisih({ nilai }: { nilai: number | null }) {
  if (nilai === null) return <span className="text-abu-400">—</span>;
  const Ikon = nilai > 0 ? ArrowUpRight : nilai < 0 ? ArrowDownRight : ArrowRight;
  const warna = nilai > 0 ? "text-success-text" : nilai < 0 ? "text-danger-text" : "text-muted-foreground";
  return (
    <span className={`nums inline-flex items-center gap-1 text-xs font-medium ${warna}`}>
      <Ikon className="size-3.5" aria-hidden="true" />
      {nilai > 0 ? `+${nilai}` : nilai}
    </span>
  );
}

/** Peringkat keaktifan: skor sebagai fokus, status + ikon + label, komponen ringkas di layar lebar. */
export function PeringkatTabel({ baris, ambang, detailHref }: { baris: readonly BarisKeaktifan[]; ambang: number; detailHref?: (id: string) => string | null }) {
  if (baris.length === 0) return <EmptyState icon={Trophy} title="Belum ada Anggota aktif" description="Peringkat muncul setelah ada Anggota aktif dalam cakupan Anda." />;
  return (
    <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
      <Table>
        <TableCaption className="sr-only">Peringkat Skor Keaktifan Anggota aktif, urut dari skor tertinggi</TableCaption>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead scope="col" className="w-10">
              #
            </TableHead>
            <TableHead scope="col">Anggota</TableHead>
            <TableHead scope="col" className="w-36 sm:w-44">
              Skor
            </TableHead>
            <TableHead scope="col" className="hidden lg:table-cell">
              Hadir · Tugas · Reka · Iuran
            </TableHead>
            <TableHead scope="col" className="hidden sm:table-cell">
              Bulan lalu
            </TableHead>
            <TableHead scope="col">Status</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {baris.map((b, i) => {
            const href = detailHref?.(b.anggotaId) ?? null;
            return (
              <TableRow key={b.anggotaId}>
                <TableCell className="nums text-muted-foreground">{i + 1}</TableCell>
                <TableCell className="min-w-0 whitespace-normal">
                  <div className="flex flex-col gap-0.5">
                    {href ? (
                      <Link href={href} className="w-fit font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
                        {b.nama}
                      </Link>
                    ) : (
                      <span className="font-semibold text-foreground">{b.nama}</span>
                    )}
                    <span className="text-xs text-muted-foreground">{b.bidangNama ?? "Tanpa bidang"}</span>
                  </div>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2">
                    <span className="nums w-8 text-base font-semibold text-foreground">{b.skor}</span>
                    <Progress value={b.skor} className={b.skor < ambang ? "h-2 [&>*]:bg-danger" : "h-2"} aria-label={`Skor ${b.nama}: ${b.skor} dari 100`} />
                  </div>
                </TableCell>
                <TableCell className="nums hidden text-xs text-label lg:table-cell">
                  {(["kehadiran", "tugas", "rekaKerja", "iuran"] as const).map((k) => (b.tidakBerlaku.includes(k) ? "—" : Math.round(b.nilai[k]))).join(" · ")}
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  <Selisih nilai={b.selisih} />
                </TableCell>
                <TableCell className="whitespace-normal">
                  <div className="flex flex-col items-start gap-1">
                    <StatusBadge domain="keaktifan" status={b.status} />
                    {b.status === "tidak_aktif" && b.mendekatiSetahun ? <StatusBadge domain="keaktifan" status="mendekati_batas" label="Mendekati 1 tahun" /> : null}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
