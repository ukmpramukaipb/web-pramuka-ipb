import { CalendarOff, ChevronLeft, ChevronRight } from "lucide-react";
import Link from "next/link";
import { EmptyState } from "@/components/patterns/EmptyState";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Button } from "@/components/ui/button";
import { LABEL_JENIS_RAPAT, type JenisRapat } from "@/lib/domain/rapat";
import { cn } from "@/lib/utils";
import { geserBulan, jamWIB, kunciHariWIB, labelBulan, tanggalSingkatWIB } from "./format";

export interface KalenderItem {
  id: string;
  judul: string;
  jenisRapat: JenisRapat;
  mulai: Date;
  status: "terjadwal" | "dibatalkan" | "selesai";
  /** Teks tambahan di daftar, mis. status presensi pengguna. */
  catatan?: React.ReactNode;
}

interface Props {
  bulan: string;
  items: readonly KalenderItem[];
  /** Path halaman ini, untuk tautan bulan sebelumnya/berikutnya (`?bulan=`). */
  basePath: string;
  detailHref: (id: string) => string;
  emptyDescription?: string;
}

const NAMA_HARI = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"] as const;

const tepiStatus = {
  terjadwal: "border-l-info bg-info-subtle text-info-text",
  selesai: "border-l-success bg-success-subtle text-success-text",
  dibatalkan: "border-l-danger bg-danger-subtle text-danger-text line-through",
} as const;

/** Sel kalender sebulan (Senin pertama). */
function susunHari(bulan: string): { kunci: string; hari: number; diBulanIni: boolean }[] {
  const [t, b] = bulan.split("-").map(Number) as [number, number];
  const awal = new Date(Date.UTC(t, b - 1, 1));
  const offset = (awal.getUTCDay() + 6) % 7;
  const jumlahHari = new Date(Date.UTC(t, b, 0)).getUTCDate();
  const total = Math.ceil((offset + jumlahHari) / 7) * 7;
  return Array.from({ length: total }, (_, i) => {
    const d = new Date(Date.UTC(t, b - 1, 1 - offset + i));
    return { kunci: d.toISOString().slice(0, 10), hari: d.getUTCDate(), diBulanIni: d.getUTCMonth() === b - 1 };
  });
}

/**
 * Kalender rapat bulanan. Layar lebar: grid 7 kolom. Ponsel: daftar agenda per hari (grid 7 kolom tidak
 * terbaca di 360 px). Keduanya memakai data yang sama.
 */
export function KalenderBulan({ bulan, items, basePath, detailHref, emptyDescription }: Props) {
  const hariIni = kunciHariWIB(new Date());
  const perHari = new Map<string, KalenderItem[]>();
  for (const it of items) {
    const k = kunciHariWIB(it.mulai);
    perHari.set(k, [...(perHari.get(k) ?? []), it]);
  }
  const sel = susunHari(bulan);
  const hariBerisi = [...perHari.keys()].sort();
  const href = (b: string) => `${basePath}?bulan=${b}`;

  return (
    <section aria-labelledby="judul-kalender" className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 id="judul-kalender" className="nums text-lg font-semibold text-foreground">
          {labelBulan(bulan)}
        </h2>
        <nav aria-label="Navigasi bulan" className="flex items-center gap-2">
          <Button asChild variant="outline" size="icon" aria-label="Bulan sebelumnya">
            <Link href={href(geserBulan(bulan, -1))} scroll={false}>
              <ChevronLeft aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild variant="outline">
            <Link href={basePath} scroll={false}>
              Bulan ini
            </Link>
          </Button>
          <Button asChild variant="outline" size="icon" aria-label="Bulan berikutnya">
            <Link href={href(geserBulan(bulan, 1))} scroll={false}>
              <ChevronRight aria-hidden="true" />
            </Link>
          </Button>
        </nav>
      </div>

      {/* Grid (≥ md) */}
      <div className="hidden overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10 md:block">
        <div aria-hidden="true" className="grid grid-cols-7 border-b border-border bg-surface text-xs font-semibold text-muted-foreground">
          {NAMA_HARI.map((h) => (
            <div key={h} className="px-2 py-2 text-center">
              {h}
            </div>
          ))}
        </div>
        <div className="grid grid-cols-7">
          {sel.map((s) => {
            const daftar = perHari.get(s.kunci) ?? [];
            return (
              <div
                key={s.kunci}
                aria-current={s.kunci === hariIni ? "date" : undefined}
                className={cn("flex min-h-28 min-w-0 flex-col gap-1 border-r border-b border-border p-1.5 last:border-r-0 [&:nth-child(7n)]:border-r-0", !s.diBulanIni && "bg-surface text-muted-foreground")}
              >
                <span className={cn("nums grid size-6 place-items-center self-end rounded-full text-xs font-medium", s.kunci === hariIni && "bg-primary font-semibold text-primary-foreground")}>
                  {s.hari}
                </span>
                {daftar.slice(0, 3).map((it) => (
                  <Link
                    key={it.id}
                    href={detailHref(it.id)}
                    className={cn("block truncate rounded-sm border-l-4 px-1.5 py-0.5 text-xs font-medium hover:brightness-95 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", tepiStatus[it.status])}
                    title={`${it.judul} · ${jamWIB(it.mulai)}`}
                  >
                    <span className="nums">{jamWIB(it.mulai).slice(0, 5)}</span> {it.judul}
                  </Link>
                ))}
                {daftar.length > 3 ? <span className="px-1 text-xs text-muted-foreground">+{daftar.length - 3} lagi</span> : null}
              </div>
            );
          })}
        </div>
      </div>

      {/* Agenda per hari (ponsel) + ringkasan terstruktur */}
      <div className={cn("flex flex-col gap-3", "md:hidden")}>
        {hariBerisi.length === 0 ? (
          <EmptyState icon={CalendarOff} title={`Tidak ada rapat di ${labelBulan(bulan)}`} description={emptyDescription ?? "Bulan ini belum ada jadwal rapat."} />
        ) : (
          hariBerisi.map((k) => (
            <div key={k} className="flex flex-col gap-2 rounded-xl bg-card p-3 ring-1 ring-foreground/10" aria-current={k === hariIni ? "date" : undefined}>
              <p className={cn("text-sm font-semibold", k === hariIni ? "text-primary" : "text-foreground")}>
                {tanggalSingkatWIB(`${k}T12:00:00+07:00`)}
                {k === hariIni ? <span className="ml-2 text-xs font-medium text-muted-foreground">Hari ini</span> : null}
              </p>
              <ul className="flex flex-col gap-2">
                {perHari.get(k)!.map((it) => (
                  <li key={it.id}>
                    <Link href={detailHref(it.id)} className={cn("flex min-h-11 flex-col gap-1 rounded-lg border-l-4 px-3 py-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none", tepiStatus[it.status])}>
                      <span className={cn("text-sm font-semibold", it.status === "dibatalkan" && "line-through")}>{it.judul}</span>
                      <span className="nums text-xs">
                        {jamWIB(it.mulai)} · {LABEL_JENIS_RAPAT[it.jenisRapat]}
                      </span>
                      {it.catatan}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))
        )}
      </div>

      {items.length === 0 ? <p className="hidden text-sm text-muted-foreground md:block">{emptyDescription ?? "Bulan ini belum ada jadwal rapat."}</p> : null}
    </section>
  );
}

export function StatusRapatBadge({ status }: { status: KalenderItem["status"] }) {
  return <StatusBadge domain="rapat" status={status} />;
}
