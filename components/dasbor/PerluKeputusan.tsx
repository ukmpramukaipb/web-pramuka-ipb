import { ArrowRight, Banknote, CircleAlert, FileClock } from "lucide-react";
import Link from "next/link";
import { fmtRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

interface PerluKeputusanProps {
  pengajuan: { jumlah: number; total: number };
  lpj: { jumlah: number; tertuaHari: number | null };
  melebihi: { jumlah: number; nama: string | null };
}

type Nada = "kencana" | "tunas" | "tenang";

const garis: Record<Nada, string> = {
  kencana: "before:bg-kencana-500",
  tunas: "before:bg-tunas-600",
  tenang: "before:bg-abu-200",
};

function Ubin({ href, ikon: Ikon, label, nilai, rincian, nada }: { href: string; ikon: typeof Banknote; label: string; nilai: string; rincian: string; nada: Nada }) {
  return (
    <Link
      href={href}
      className={cn(
        "group relative flex min-h-24 items-center gap-4 overflow-hidden rounded-xl bg-card py-4 pr-4 pl-5 ring-1 ring-foreground/10 transition-colors before:absolute before:inset-y-0 before:left-0 before:w-1 hover:bg-surface-2 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none",
        garis[nada],
      )}
    >
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", nada === "kencana" ? "bg-accent text-accent-foreground" : nada === "tunas" ? "bg-danger-subtle text-danger-text" : "bg-muted text-muted-foreground")}>
        <Ikon className="size-5" aria-hidden="true" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-sm font-medium text-muted-foreground">{label}</span>
        <span className="nums text-2xl font-semibold text-foreground">{nilai}</span>
        <span className="truncate text-xs text-muted-foreground">{rincian}</span>
      </span>
      <ArrowRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none" aria-hidden="true" />
    </Link>
  );
}

/** Tiga hal yang menunggu tindakan Ketua_DR (Req 14.4, 14.5, 18.6): keputusan dana, LPJ lewat tenggat, anggaran terlampaui. */
export function PerluKeputusan({ pengajuan, lpj, melebihi }: PerluKeputusanProps) {
  return (
    <ul className="grid gap-3 md:grid-cols-3">
      <li>
        <Ubin
          href="/pengurus/keuangan/pengajuan-dana"
          ikon={Banknote}
          label="Pengajuan dana menunggu"
          nilai={`${pengajuan.jumlah} pengajuan`}
          rincian={pengajuan.jumlah ? `Total ${fmtRupiah(pengajuan.total)}` : "Tidak ada yang menunggu keputusan"}
          nada={pengajuan.jumlah ? "kencana" : "tenang"}
        />
      </li>
      <li>
        <Ubin
          href="/pengurus/program/tugas"
          ikon={FileClock}
          label="LPJ lewat tenggat"
          nilai={`${lpj.jumlah} LPJ`}
          rincian={lpj.jumlah ? `Terlama ${lpj.tertuaHari} hari lewat tenggat` : "Semua LPJ masih sesuai tenggat"}
          nada={lpj.jumlah ? "tunas" : "tenang"}
        />
      </li>
      <li>
        <Ubin
          href="/pengurus/keuangan/anggaran"
          ikon={CircleAlert}
          label="Melebihi anggaran"
          nilai={`${melebihi.jumlah} kegiatan`}
          rincian={melebihi.jumlah ? (melebihi.nama ?? "Periksa anggaran kegiatan") : "Pengajuan masih dalam anggaran"}
          nada={melebihi.jumlah ? "tunas" : "tenang"}
        />
      </li>
    </ul>
  );
}
