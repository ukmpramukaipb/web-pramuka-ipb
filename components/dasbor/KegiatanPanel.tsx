import { CalendarClock, CircleAlert } from "lucide-react";
import { fmtMendatang } from "@/components/dasbor/waktu";
import { fmtRentangTanggal } from "@/components/kegiatan/waktu";
import { EmptyState } from "@/components/patterns/EmptyState";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Badge } from "@/components/ui/badge";
import type { StatusKegiatan } from "@/lib/services/kegiatan/types";

export interface KegiatanRingkas {
  id: string;
  nama: string;
  mulai: string;
  selesai: string;
  lokasi: string | null;
  status: StatusKegiatan;
  ketuaNama?: string | null;
  jumlahLaporan?: number;
  melebihiAnggaran: boolean;
}

function Baris({ k, mendatang }: { k: KegiatanRingkas; mendatang: boolean }) {
  return (
    <li className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="min-w-0 font-semibold text-foreground">{k.nama}</span>
        <div className="flex flex-wrap items-center gap-1.5">
          {k.melebihiAnggaran ? (
            <Badge variant="danger">
              <CircleAlert data-icon="inline-start" aria-hidden="true" />
              Melebihi anggaran
            </Badge>
          ) : null}
          <StatusBadge domain="kegiatan" status={k.status} />
        </div>
      </div>
      <p className="nums text-xs text-muted-foreground">
        {fmtRentangTanggal(k.mulai, k.selesai)}
        {mendatang ? ` · mulai ${fmtMendatang(k.mulai)}` : ""}
      </p>
      <p className="text-xs text-muted-foreground">
        {k.lokasi ?? "Lokasi menyusul"}
        {k.ketuaNama ? ` · Ketua Reka Kerja ${k.ketuaNama}` : ""}
        {k.jumlahLaporan !== undefined ? ` · ${k.jumlahLaporan} laporan` : ""}
      </p>
    </li>
  );
}

/** Kegiatan berlangsung dan 14 hari ke depan (Req 14.3), dengan label "Melebihi anggaran" (Req 18.6). */
export function KegiatanPanel({ berlangsung, akanDatang }: { berlangsung: readonly KegiatanRingkas[]; akanDatang: readonly KegiatanRingkas[] }) {
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-3">
        <h3 className="text-sm font-semibold text-foreground">
          Sedang berlangsung <span className="nums ml-1 font-normal text-muted-foreground">{berlangsung.length}</span>
        </h3>
        {berlangsung.length === 0 ? <p className="text-sm text-muted-foreground">Tidak ada kegiatan yang berstatus Berlangsung.</p> : <ul className="flex flex-col divide-y divide-border">{berlangsung.map((k) => <Baris key={k.id} k={k} mendatang={false} />)}</ul>}
      </div>
      <div className="flex flex-col gap-3 border-t border-border pt-5">
        <h3 className="text-sm font-semibold text-foreground">
          14 hari ke depan <span className="nums ml-1 font-normal text-muted-foreground">{akanDatang.length}</span>
        </h3>
        {akanDatang.length === 0 ? (
          <EmptyState icon={CalendarClock} title="Belum ada kegiatan dua pekan ke depan" description="Kegiatan yang berstatus Direncanakan atau Persiapan dan mulai dalam 14 hari akan tampil di sini." className="py-4" />
        ) : (
          <ul className="flex flex-col divide-y divide-border">{akanDatang.map((k) => <Baris key={k.id} k={k} mendatang />)}</ul>
        )}
      </div>
    </div>
  );
}
