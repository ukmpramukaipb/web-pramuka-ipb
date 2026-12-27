import { CalendarClock, Star } from "lucide-react";
import { fmtTenggat, sisaWaktu } from "@/components/kegiatan/waktu";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Badge } from "@/components/ui/badge";
import type { TugasItem } from "@/lib/services/tugas";

/** Nilai kualitas sebagai "4/5" dengan ikon bintang (angka + teks, bukan hanya warna). */
export function NilaiKualitas({ nilai }: { nilai: number | null }) {
  if (nilai === null) return <span className="text-abu-400">—</span>;
  return (
    <span className="inline-flex items-center gap-1 font-medium text-foreground">
      <Star className="size-3.5 fill-kencana-500 text-kencana-600" aria-hidden="true" />
      <span className="nums">{nilai}/5</span>
    </span>
  );
}

/** Label sisa waktu; tidak ditampilkan untuk Tugas yang sudah selesai atau diverifikasi. */
export function SisaWaktuBadge({ item, now }: { item: Pick<TugasItem, "status" | "tenggat">; now: Date }) {
  if (item.status === "Diverifikasi" || item.status === "Selesai_menunggu_verifikasi") return null;
  const s = sisaWaktu(item.tenggat, now);
  return <Badge variant={s.tone}>{s.label}</Badge>;
}

/** Baris Tugas untuk Tugas Saya: judul, konteks, tenggat, status, dan slot aksi. */
export function TugasKartu({ item, now, aksi }: { item: TugasItem; now: Date; aksi?: React.ReactNode }) {
  const konteks = [item.kegiatanNama, item.bidangNama, item.dariRapat ? "Tindak lanjut rapat" : null].filter(Boolean).join(" · ");
  return (
    <li className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1.5">
        <p className="font-semibold text-foreground">{item.judul}</p>
        {item.deskripsi ? <p className="text-sm text-label">{item.deskripsi}</p> : null}
        <p className="text-xs text-muted-foreground">
          {konteks || "Tanpa kegiatan"}
          {item.pemberiNama ? ` · diberikan oleh ${item.pemberiNama}` : ""}
        </p>
        <p className="nums flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
          <span className="inline-flex items-center gap-1">
            <CalendarClock className="size-3.5" aria-hidden="true" />
            Tenggat {fmtTenggat(item.tenggat)}
          </span>
          {item.status === "Diverifikasi" ? (
            <span className="inline-flex items-center gap-1">
              · Kualitas <NilaiKualitas nilai={item.nilaiKualitas} />
            </span>
          ) : null}
        </p>
        {item.catatan && item.status === "Diverifikasi" ? <p className="text-xs text-label">Catatan: {item.catatan}</p> : null}
      </div>
      <div className="flex shrink-0 flex-wrap items-center gap-2 sm:flex-col sm:items-end">
        <div className="flex flex-wrap items-center gap-2">
          <SisaWaktuBadge item={item} now={now} />
          <StatusBadge domain="tugas" status={item.status} />
        </div>
        {aksi}
      </div>
    </li>
  );
}
