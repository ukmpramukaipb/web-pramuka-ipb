import { Progress } from "@/components/ui/progress";
import { type Bobot, type Komponen, type KomponenKeaktifan, TARGET_REKA_KERJA_BAWAAN } from "@/lib/domain/keaktifan";
import { cn } from "@/lib/utils";

interface Props {
  nilai: Record<Komponen, number>;
  mentah: KomponenKeaktifan;
  /** Bobot setelah komponen tidak berlaku dibagi ulang. */
  bobotEfektif: Bobot;
  bobot: Bobot;
  tidakBerlaku: readonly Komponen[];
  className?: string;
}

const persen = (n: number) => `${Math.round(n)}%`;

/** Rincian nilai setiap komponen Skor_Keaktifan beserta bobot dan datanya (Req 12.6, 12.7). */
export function RincianKomponen({ nilai, mentah, bobotEfektif, bobot, tidakBerlaku, className }: Props) {
  const baris: { kunci: Komponen; judul: string; data: string }[] = [
    { kunci: "kehadiran", judul: "Kehadiran rapat", data: mentah.rapatWajib > 0 ? `Hadir ${mentah.hadir + mentah.terlambat} dari ${mentah.rapatWajib} rapat wajib` : "Tidak ada rapat wajib pada periode ini" },
    { kunci: "tugas", judul: "Tugas tepat waktu", data: mentah.tugasTotal > 0 ? `${mentah.tugasTepatWaktu} dari ${mentah.tugasTotal} tugas selesai tepat waktu` : "Belum ada tugas yang jatuh tempo" },
    { kunci: "rekaKerja", judul: "Keterlibatan Reka Kerja", data: `${mentah.rekaKerja} kegiatan (${TARGET_REKA_KERJA_BAWAAN} kegiatan = 100%)` },
    { kunci: "iuran", judul: "Iuran lunas", data: mentah.iuranTotal > 0 ? `${mentah.iuranLunas} dari ${mentah.iuranTotal} tagihan lunas` : "Belum ada tagihan iuran" },
  ];
  return (
    <ul className={cn("flex flex-col divide-y divide-border", className)}>
      {baris.map((b) => {
        const tb = tidakBerlaku.includes(b.kunci);
        const poin = (nilai[b.kunci] * bobotEfektif[b.kunci]) / 100;
        return (
          <li key={b.kunci} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
            <div className="flex items-baseline justify-between gap-3">
              <p className="text-sm font-semibold text-foreground">{b.judul}</p>
              {tb ? <p className="text-xs font-medium text-muted-foreground">Tidak berlaku</p> : <p className="nums text-sm font-semibold text-foreground">{persen(nilai[b.kunci])}</p>}
            </div>
            <Progress value={tb ? 0 : nilai[b.kunci]} className="h-2" aria-label={`${b.judul}: ${tb ? "tidak berlaku" : persen(nilai[b.kunci])}`} />
            <div className="flex flex-col gap-0.5 text-xs text-muted-foreground sm:flex-row sm:items-center sm:justify-between">
              <span>{b.data}</span>
              <span className="nums">
                {tb ? `Bobot ${bobot[b.kunci]}% dibagi ulang ke komponen lain` : `Bobot ${persen(bobotEfektif[b.kunci])}${Math.round(bobotEfektif[b.kunci]) !== bobot[b.kunci] ? ` (semula ${bobot[b.kunci]}%)` : ""} · +${poin.toLocaleString("id-ID", { maximumFractionDigits: 0 })} poin`}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
