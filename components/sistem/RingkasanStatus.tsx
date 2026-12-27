import { ArrowDown } from "lucide-react";
import { fmtWaktu } from "@/lib/format";
import { BOBOT_TINGKAT, type Penilaian, type Tingkat } from "@/lib/services/sistem/types";
import { cn } from "@/lib/utils";
import { Lampu, NADA } from "./KartuStatus";

const PANEL: Record<Tingkat, string> = {
  baik: "bg-success-subtle ring-daun-200",
  perhatian: "bg-warning-subtle ring-kencana-200",
  masalah: "bg-danger-subtle ring-tunas-200",
  info: "bg-muted ring-foreground/10",
};

function kalimat(r: { tingkat: Tingkat; masalah: number; perhatian: number }): string {
  if (r.masalah > 0) return r.masalah === 1 ? "1 masalah perlu segera ditangani" : `${r.masalah} masalah perlu segera ditangani`;
  if (r.perhatian > 0) return r.perhatian === 1 ? "1 hal perlu diperhatikan" : `${r.perhatian} hal perlu diperhatikan`;
  return "Semua berjalan baik";
}

/** Panel fokus halaman Status Sistem: satu kalimat keadaan + tautan lompat ke bagian yang bermasalah. */
export function RingkasanStatus({
  ringkasan,
  diperiksaPada,
  butir,
}: {
  ringkasan: { tingkat: Tingkat; masalah: number; perhatian: number };
  diperiksaPada: string;
  butir: readonly { id: string; judul: string; penilaian: Penilaian }[];
}) {
  const perlu = butir
    .filter((b) => b.penilaian.tingkat === "masalah" || b.penilaian.tingkat === "perhatian")
    .sort((a, b) => BOBOT_TINGKAT[b.penilaian.tingkat] - BOBOT_TINGKAT[a.penilaian.tingkat]);
  return (
    <section aria-labelledby="ringkasan-status" className={cn("rounded-2xl px-5 py-5 ring-1 sm:px-6", PANEL[ringkasan.tingkat])} data-tingkat={ringkasan.tingkat}>
      <div className="flex items-center gap-4">
        <Lampu tingkat={ringkasan.tingkat} besar />
        <h2 id="ringkasan-status" className="min-w-0 text-xl font-bold text-balance text-foreground sm:text-2xl">
          <span className="sr-only">{NADA[ringkasan.tingkat].kata}: </span>
          {kalimat(ringkasan)}
        </h2>
      </div>
      <p className="mt-2 text-sm text-pretty text-muted-foreground sm:pl-16">
        Diperiksa {fmtWaktu(diperiksaPada)} WIB. Buka halaman ini sebulan sekali, atau segera bila ada yang terasa tidak beres.
      </p>
      {perlu.length > 0 ? (
        <ul className="mt-3 flex flex-col gap-1 sm:pl-16">
          {perlu.map((b) => (
            <li key={b.id}>
              <a
                href={`#${b.id}`}
                className="inline-flex min-h-11 items-center gap-2 rounded-md text-sm font-medium text-foreground underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none sm:min-h-8"
              >
                <ArrowDown className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
                <span>
                  {b.judul}: <span className={b.penilaian.tingkat === "masalah" ? "text-danger-text" : "text-warning-text"}>{b.penilaian.label}</span>
                </span>
              </a>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
