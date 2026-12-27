import { History } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatCard } from "@/components/patterns/StatCard";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { rentangJamWIB, tanggalSingkatWIB } from "@/components/rapat/format";
import { requirePortalUser } from "@/lib/authz/session";
import { LABEL_JENIS_RAPAT } from "@/lib/domain/rapat";
import { muatHalaman } from "@/lib/services/guard-page";
import { riwayatPresensiSaya } from "@/lib/services/rapat/presensi";

export const metadata: Metadata = { title: "Riwayat Presensi" };

export default async function Page() {
  const user = await requirePortalUser("anggota");
  const r = await muatHalaman(() => riwayatPresensiSaya(user));
  if (!r.ok) return <AccessDenied what="riwayat presensi" />;
  const d = r.data;
  return (
    <>
      <PageHeader title="Riwayat presensi" description="Kehadiran Anda pada rapat yang sesinya sudah ditutup." breadcrumbs={crumbsFor("anggota", "/anggota/presensi/riwayat")} />
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <StatCard label="Rapat diwajibkan" value={String(d.ringkas.total)} unit="rapat" />
        <StatCard label="Hadir" value={String(d.ringkas.hadir)} unit="rapat" hint="Hadir + Terlambat" />
        <StatCard label="Persentase kehadiran" value={`${d.ringkas.persen}%`} />
      </div>
      {d.baris.length === 0 ? (
        <EmptyState icon={History} title="Belum ada riwayat" description="Riwayat muncul setelah rapat yang mewajibkan Anda selesai." />
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-xl bg-card ring-1 ring-foreground/10">
          {d.baris.map((b) => (
            <li key={b.rapatId} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-col gap-0.5">
                <Link href={`/anggota/kalender/${b.rapatId}`} className="w-fit font-semibold text-foreground underline-offset-4 hover:text-primary hover:underline">
                  {b.judul}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {LABEL_JENIS_RAPAT[b.jenisRapat]} · {tanggalSingkatWIB(b.mulai)}, <span className="nums">{rentangJamWIB(b.mulai, null)}</span>
                  {b.waktu ? <span className="nums"> · presensi {rentangJamWIB(b.waktu, null)}</span> : null}
                </p>
              </div>
              <StatusBadge domain="presensi" status={b.status} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
