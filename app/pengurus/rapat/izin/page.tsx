import { FileCheck2 } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { tanggalSingkatWIB } from "@/components/rapat/format";
import { KeputusanIzin } from "@/components/rapat/RapatAksi";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { daftarIzinMasuk, type IzinItem } from "@/lib/services/rapat/presensi";

export const metadata: Metadata = { title: "Izin Anggota" };

function Daftar({ items, putuskan }: { items: readonly IzinItem[]; putuskan: boolean }) {
  return (
    <ul className="flex flex-col divide-y divide-border rounded-xl bg-card ring-1 ring-foreground/10">
      {items.map((i) => (
        <li key={i.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex min-w-0 flex-col gap-1">
            <p className="text-sm font-semibold text-foreground">
              {i.anggotaNama} <span className="font-normal text-muted-foreground">· {i.jenis}</span>
            </p>
            <Link href={`/pengurus/rapat/${i.rapatId}`} className="w-fit text-sm text-primary underline-offset-4 hover:underline">
              {i.rapatJudul} · {tanggalSingkatWIB(i.rapatMulai)}
            </Link>
            <p className="text-sm text-label">{i.alasan}</p>
            {i.buktiPath ? <p className="text-xs text-muted-foreground">Bukti terlampir</p> : null}
            {i.alasanTolak ? <p className="text-xs text-danger-text">Ditolak: {i.alasanTolak}</p> : null}
            <StatusBadge domain="izin" status={i.status} />
          </div>
          {putuskan && i.bolehPutuskan ? <KeputusanIzin izinId={i.id} nama={i.anggotaNama} /> : null}
        </li>
      ))}
    </ul>
  );
}

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => daftarIzinMasuk(user));
  if (!r.ok) return <AccessDenied what="pengajuan izin" />;
  const { menunggu, selesai } = r.data;
  return (
    <>
      <PageHeader title="Izin anggota" description="Setujui atau tolak pengajuan izin dan sakit. Izin yang disetujui otomatis tercatat sebagai status presensi." breadcrumbs={crumbsFor("pengurus", "/pengurus/rapat/izin")} />
      <div className="flex flex-col gap-8">
        <section aria-labelledby="judul-menunggu" className="flex flex-col gap-3">
          <h2 id="judul-menunggu" className="text-base font-semibold text-foreground">
            Menunggu keputusan <span className="nums text-muted-foreground">({menunggu.length})</span>
          </h2>
          {menunggu.length === 0 ? <EmptyState icon={FileCheck2} title="Tidak ada pengajuan yang menunggu" description="Pengajuan izin baru akan muncul di sini dan Anda mendapat notifikasi." /> : <Daftar items={menunggu} putuskan />}
        </section>
        {selesai.length > 0 ? (
          <section aria-labelledby="judul-selesai" className="flex flex-col gap-3">
            <h2 id="judul-selesai" className="text-base font-semibold text-foreground">
              Keputusan terakhir
            </h2>
            <Daftar items={selesai} putuskan={false} />
          </section>
        ) : null}
      </div>
    </>
  );
}
