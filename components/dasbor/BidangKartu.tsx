import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import type { KartuBidang } from "@/lib/services/dasbor";
import { cn } from "@/lib/utils";

/** Kehadiran di bawah 60% memberi tanda bahaya, di bawah 75% tanda waspada. */
function nadaKehadiran(p: number | null): string {
  if (p === null) return "text-muted-foreground";
  if (p < 60) return "text-danger-text";
  if (p < 75) return "text-warning-text";
  return "text-foreground";
}

function Angka({ label, nilai, catatan, className }: { label: string; nilai: string; catatan?: string; className?: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={cn("nums text-lg font-semibold text-foreground", className)}>
        {nilai}
        {catatan ? <span className="ml-1 text-xs font-medium text-muted-foreground">{catatan}</span> : null}
      </dd>
    </div>
  );
}

/**
 * Ringkasan satu Bidang untuk Ketua_DR (Req 14.1): persentase kehadiran rapat sebagai angka utama, lalu Program_Kerja
 * per status, Tugas terlambat, dan rata-rata Skor_Keaktifan. Kartu keluarga StatCard dengan empat metrik.
 */
export function BidangKartu({ b, jendelaHari }: { b: KartuBidang; jendelaHari: number }) {
  return (
    <Card className="h-full gap-4" aria-label={`Bidang ${b.nama}`}>
      <CardHeader>
        <CardTitle className="flex items-start justify-between gap-3">
          <span className="min-w-0 text-balance">{b.nama}</span>
          <span className="nums shrink-0 pt-0.5 text-xs font-medium text-muted-foreground">{b.jumlahAnggota} anggota</span>
        </CardTitle>
      </CardHeader>
      <CardContent className="flex flex-1 flex-col gap-4">
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-muted-foreground">Kehadiran rapat</p>
          {b.kehadiranPersen === null ? (
            <p className="text-sm text-muted-foreground">Belum ada rapat wajib dalam {jendelaHari} hari terakhir.</p>
          ) : (
            <>
              <p className={cn("nums text-2xl font-semibold", nadaKehadiran(b.kehadiranPersen))}>
                {b.kehadiranPersen}
                <span className="ml-0.5 text-base font-medium text-muted-foreground">%</span>
              </p>
              <Progress value={b.kehadiranPersen} className="h-1.5" aria-label={`Kehadiran rapat ${b.nama}`} />
              <p className="nums text-xs text-muted-foreground">
                {b.hadir} dari {b.wajib} kehadiran wajib · {jendelaHari} hari
              </p>
            </>
          )}
        </div>
        <dl className="mt-auto grid grid-cols-3 gap-3 border-t border-border pt-3">
          <Angka label="Program kerja" nilai={`${b.proker.disahkan}/${b.proker.total}`} catatan="sah" />
          <Angka label="Tugas terlambat" nilai={String(b.tugasTerlambat)} className={b.tugasTerlambat > 0 ? "text-danger-text" : undefined} />
          <Angka label="Rata-rata skor" nilai={b.rataSkor === null ? "—" : String(b.rataSkor)} />
        </dl>
      </CardContent>
    </Card>
  );
}
