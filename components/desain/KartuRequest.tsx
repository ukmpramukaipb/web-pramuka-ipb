import { CalendarClock, Flag, RotateCcw } from "lucide-react";
import Link from "next/link";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { fmtTanggal } from "@/lib/format";
import type { RequestItem } from "@/lib/services/desain";
import { cn } from "@/lib/utils";
import { MulaiButton, type OpsiPengerja, TerimaDialog, TolakDialog } from "./AksiRequest";
import { inisial, labelSisa, warnaTeks } from "./tenggat";

interface Props {
  item: RequestItem;
  /** Tautan detail (portal berbeda memakai rute berbeda). */
  href: string;
  /** Kepala_Bidang Huminfo: tombol Terima dan Tolak. */
  kepala?: boolean;
  /** ID Anggota pengguna; pengerja atau Kepala boleh memulai. */
  anggotaId?: string | null;
  pengerja?: readonly OpsiPengerja[];
  /** Tampilkan nama pemohon (papan Huminfo) atau tidak (halaman pemohon). */
  tampilPemohon?: boolean;
  /** Lencana status; papan tidak memerlukannya karena status sudah menjadi kolom. */
  tampilStatus?: boolean;
  /** Tingkat judul kartu: 2 bila kartu langsung di bawah h1 halaman, 3 bila di bawah judul kolom papan. */
  tingkatJudul?: 2 | 3;
}

/** Kartu satu Request_Desain: tiket, judul, tenggat, pengerja; aksi cepat sesuai peran dan status. */
export function KartuRequest({ item, href, kepala, anggotaId, pengerja = [], tampilPemohon = true, tampilStatus = false, tingkatJudul = 3 }: Props) {
  const Judul = tingkatJudul === 2 ? "h2" : "h3";
  const sisa = labelSisa(item.sisaHari, item.status);
  const bolehMulai = item.status === "Dalam_Antrean" && (kepala || (anggotaId != null && item.pengerjaId === anggotaId));
  const bolehTerima = kepala && item.status === "Diajukan";
  return (
    <article
      className={cn(
        "flex flex-col gap-2.5 rounded-lg border border-border bg-card p-3 shadow-xs transition-shadow duration-150 hover:shadow-sm",
        item.mendesak && "border-l-4 border-l-warning",
      )}
      data-ticket={item.nomorTiket}
    >
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="nums text-xs font-medium text-muted-foreground">{item.nomorTiket}</span>
        {tampilStatus ? <StatusBadge domain="request_desain" status={item.status} /> : null}
        {item.mendesak ? (
          <Badge variant="warning">
            <Flag data-icon="inline-start" aria-hidden="true" />
            Mendesak
          </Badge>
        ) : null}
      </div>
      <Judul className="text-sm leading-snug font-semibold text-foreground">
        <Link href={href} className="rounded-sm hover:text-primary focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
          {item.judul}
        </Link>
      </Judul>
      <p className="text-xs text-muted-foreground">
        {item.jenisLabel} · {item.untukLabel}
      </p>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
        <span className="flex items-center gap-1 text-label">
          <CalendarClock className="size-3.5 text-muted-foreground" aria-hidden="true" />
          <span className="nums">{fmtTanggal(item.tenggatTanggal, "pendek")}</span>
        </span>
        {sisa.teks ? <span className={cn("nums font-medium", warnaTeks[sisa.tone])}>{sisa.teks}</span> : null}
        {item.jumlahRevisi > 0 ? (
          <span className={cn("flex items-center gap-1 font-medium", item.jumlahRevisi >= 3 ? "text-warning-text" : "text-muted-foreground")}>
            <RotateCcw className="size-3.5" aria-hidden="true" />
            Revisi <span className="nums">{item.jumlahRevisi}</span>
          </span>
        ) : null}
      </div>
      <div className="flex items-center justify-between gap-2 border-t border-border pt-2 text-xs text-muted-foreground">
        <span className="min-w-0 truncate">{tampilPemohon ? `Pemohon: ${item.pemohonNama}` : item.pengerjaNama ? `Pengerja: ${item.pengerjaNama}` : "Belum ada pengerja"}</span>
        {tampilPemohon && item.pengerjaNama ? (
          <span title={`Pengerja: ${item.pengerjaNama}`} className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary-subtle text-[0.6875rem] font-semibold text-primary">
            <span aria-hidden="true">{inisial(item.pengerjaNama)}</span>
            <span className="sr-only">Pengerja {item.pengerjaNama}</span>
          </span>
        ) : null}
      </div>
      {bolehTerima || bolehMulai ? (
        <div className="flex flex-wrap items-center gap-2">
          {bolehTerima ? (
            <>
              <TerimaDialog id={item.id} judul={item.judul} pengerja={pengerja} />
              <TolakDialog id={item.id} judul={item.judul} />
            </>
          ) : null}
          {bolehMulai ? <MulaiButton id={item.id} judul={item.judul} /> : null}
        </div>
      ) : null}
    </article>
  );
}
