import { Award, GraduationCap, TriangleAlert, UserRoundCheck, UserRoundX, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { fmtRelatif } from "@/components/dasbor/waktu";
import { Heptagon } from "@/components/patterns/Heptagon";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { LABEL_JENJANG } from "@/lib/domain/jenjang";
import { fmtWaktu } from "@/lib/format";
import type { PersetujuanItem } from "@/lib/services/pembinaan";
import { KeputusanForm } from "./KeputusanForm";

const JENIS: Record<PersetujuanItem["jenis"], { label: string; ikon: LucideIcon }> = {
  pemberhentian: { label: "Pemberhentian", ikon: UserRoundX },
  rehabilitasi: { label: "Rehabilitasi", ikon: UserRoundCheck },
  pelantikan_pandega: { label: "Kenaikan jenjang Pandega", ikon: GraduationCap },
  penghargaan: { label: "Penghargaan", ikon: Award },
};

/**
 * Satu pengajuan Dewan Racana untuk Pembina (Req 15.6): jenis, Anggota, alasan, dan — bila masih menunggu —
 * formulir keputusan beserta catatan. Pengajuan yang sudah diputuskan menampilkan keputusan dan catatannya.
 */
export function ApprovalCard({ p, bolehPutuskan }: { p: PersetujuanItem; bolehPutuskan: boolean }) {
  const jenis = JENIS[p.jenis];
  const Ikon = jenis.ikon;
  const menunggu = p.status === "Menunggu";
  return (
    <Card className="gap-4" aria-label={`${jenis.label} ${p.anggotaNama}`}>
      <CardHeader className="grid-cols-[auto_1fr] items-center gap-x-3">
        <Heptagon className="size-11">
          <Ikon className="size-5 text-primary" aria-hidden="true" />
        </Heptagon>
        <div className="flex min-w-0 flex-col gap-1">
          <CardTitle className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{jenis.label}</span>
            <Link href={`/pembina/anggota/${p.anggotaId}`} className="text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
              {p.anggotaNama}
            </Link>
          </CardTitle>
          <CardDescription className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{LABEL_JENJANG[p.jenjang]}</span>
            <span aria-hidden="true">·</span>
            <span>{p.bidangNama ?? "Tanpa bidang"}</span>
            <span aria-hidden="true">·</span>
            <span>
              Diajukan {p.diajukanOleh}, {fmtRelatif(p.diajukanPada)}
            </span>
          </CardDescription>
        </div>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <StatusBadge domain="persetujuan" status={p.status} />
          {p.jenis === "pemberhentian" && p.jumlahSp > 0 ? (
            <Badge variant={p.jumlahSp >= 3 ? "danger" : "warning"}>
              <TriangleAlert data-icon="inline-start" aria-hidden="true" />
              {p.jumlahSp} surat peringatan
            </Badge>
          ) : null}
        </div>
        <p className="max-w-[72ch] text-sm text-label">{p.alasanPengajuan}</p>
        {menunggu ? (
          bolehPutuskan ? (
            <div className="rounded-lg bg-surface-2 p-4">
              <KeputusanForm id={p.id} nama={p.anggotaNama} />
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">Keputusan dicatat oleh Pembina.</p>
          )
        ) : (
          <div className="flex flex-col gap-1 rounded-lg bg-surface-2 p-4">
            <p className="text-xs font-medium text-muted-foreground">
              Keputusan {p.diputuskanOleh ?? "Pembina"}
              {p.diputuskanPada ? ` · ${fmtWaktu(p.diputuskanPada)}` : ""}
            </p>
            <p className="text-sm text-foreground">{p.catatanKeputusan}</p>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
