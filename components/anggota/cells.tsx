import Link from "next/link";
import { Suspense } from "react";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Skeleton } from "@/components/ui/skeleton";
import { LABEL_RACANA_PENDEK } from "@/lib/format";
import type { AnggotaRingkas } from "@/lib/services/anggota";
import type { BidangRecord } from "@/lib/services/organisasi/types";
import { AnggotaFilters, type FilterDef } from "./AnggotaFilters";

/** Nama (tautan ke detail) + NIM sebagai metadata. */
export function NamaCell({ a, href = true }: { a: Pick<AnggotaRingkas, "id" | "nama" | "nim">; href?: boolean }) {
  return (
    <div className="flex min-w-0 flex-col">
      {href ? (
        <Link
          href={`/pengurus/anggota/${a.id}`}
          className="-mx-1 w-fit rounded px-1 font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {a.nama}
        </Link>
      ) : (
        <span className="font-semibold text-foreground">{a.nama}</span>
      )}
      <span className="nums font-mono text-xs text-muted-foreground">{a.nim ?? "Tanpa NIM"}</span>
    </div>
  );
}

/** Jenjang + label masa (Req 3.3, 3.4). */
export function JenjangCell({ a }: { a: Pick<AnggotaRingkas, "jenjang" | "labelMasa"> }) {
  return (
    <div className="flex flex-col items-start gap-1">
      <StatusBadge domain="jenjang" status={a.jenjang} />
      {a.labelMasa ? <StatusBadge domain="masa_jenjang" status={a.labelMasa} /> : null}
    </div>
  );
}

export function RacanaCell({ racana }: { racana: "stk" | "ipk" }) {
  return <span className="text-sm text-label">{LABEL_RACANA_PENDEK[racana]}</span>;
}

export function filterAnggota(bidang: readonly BidangRecord[], opsi: { status?: boolean; daftarUlang?: boolean } = {}): FilterDef[] {
  const out: FilterDef[] = [
    { param: "racana", label: "Racana", options: [{ value: "stk", label: "Surya Tirta Kencana" }, { value: "ipk", label: "Inggita Puspa Kirana" }] },
    { param: "jenjang", label: "Jenjang", options: [{ value: "tamu", label: "Tamu Racana" }, { value: "calon_pandega", label: "Calon Pandega" }, { value: "pandega", label: "Pandega" }] },
  ];
  if (bidang.length) out.push({ param: "bidangId", label: "Bidang", options: bidang.map((b) => ({ value: b.id, label: b.nama })) });
  if (opsi.status) out.push({ param: "status", label: "Status", options: [{ value: "aktif", label: "Aktif" }, { value: "nonaktif", label: "Nonaktif" }] });
  if (opsi.daftarUlang) out.push({ param: "daftarUlang", label: "Daftar ulang", options: [{ value: "sudah", label: "Sudah daftar ulang" }, { value: "belum", label: "Belum daftar ulang" }] });
  return out;
}

export function FilterSlot({ filters }: { filters: FilterDef[] }) {
  return (
    <Suspense fallback={<Skeleton className="h-11 w-72" />}>
      <AnggotaFilters filters={filters} />
    </Suspense>
  );
}

export type SearchParams = Promise<Record<string, string | string[] | undefined>>;

export function paramString(sp: Record<string, string | string[] | undefined>, key: string): string | undefined {
  const v = sp[key];
  return Array.isArray(v) ? v[0] : v;
}

export function paramDaftar(sp: Record<string, string | string[] | undefined>) {
  return {
    q: paramString(sp, "q"),
    racana: paramString(sp, "racana"),
    jenjang: paramString(sp, "jenjang"),
    status: paramString(sp, "status"),
    bidangId: paramString(sp, "bidangId"),
    daftarUlang: paramString(sp, "daftarUlang"),
    page: Number(paramString(sp, "page") ?? 1) || 1,
  };
}
