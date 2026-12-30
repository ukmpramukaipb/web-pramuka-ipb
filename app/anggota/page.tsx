import { CalendarClock, ClipboardList, Gauge } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";

import { BannerDataDiri } from "@/components/anggota/BannerDataDiri";
import { PINTAS_ANGGOTA } from "@/components/beranda/definisi";
import { KotakPintas } from "@/components/beranda/KotakPintas";
import { PasangDiHp } from "@/components/beranda/PasangDiHp";
import { KartuTagihanSaya } from "@/components/keuangan/TagihanBeranda";
import { fmtTenggat } from "@/components/kegiatan/waktu";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { SkorMedali } from "@/components/keaktifan/SkorMedali";
import { requirePortalUser } from "@/lib/authz/session";
import type { SessionUser } from "@/lib/authz/types";
import { fmtWaktu } from "@/lib/format";
import { bolehBuka } from "@/lib/navigation-akses";
import { kelengkapanSaya } from "@/lib/services/anggota";
import { muatHalaman } from "@/lib/services/guard-page";
import { keaktifanSaya } from "@/lib/services/keaktifan";
import { kalenderSaya } from "@/lib/services/rapat";
import { tugasSaya } from "@/lib/services/tugas";

/**
 * Dasbor Portal Anggota (Server Component). Setiap kartu dimuat di dalam <Suspense> sendiri sehingga kerangka
 * halaman dan judul tampil lebih dulu, lalu data mengalir masuk (streaming) tanpa menunggu yang paling lambat.
 */
export default async function Page() {
  const user = await requirePortalUser("anggota");
  return (
    <>
      <PageHeader title={`Halo, ${user.nama.split(" ")[0]}`} description="Ringkasan rapat terdekat, tugas yang menunggu, dan Skor Keaktifan Anda." />
      <Suspense fallback={null}>
        <PengingatDataDiri user={user} />
      </Suspense>
      <PasangDiHp panduanHref="/anggota/bantuan/pasang-di-hp" />
      <KotakPintas daftar={PINTAS_ANGGOTA.filter((p) => bolehBuka(user, p.href))} label="Jalan pintas" className="mb-6 sm:grid-cols-4" />
      <div className="grid gap-4 lg:grid-cols-2">
        <Suspense fallback={null}>
          <KartuTagihanSaya user={user} />
        </Suspense>
        <Suspense fallback={<KartuSkeleton judul="Rapat terdekat" />}>
          <RapatTerdekat user={user} />
        </Suspense>
        <Suspense fallback={<KartuSkeleton judul="Tugas menunggu" />}>
          <TugasMenunggu user={user} />
        </Suspense>
        <Suspense fallback={<KartuSkeleton judul="Skor Keaktifan" />}>
          <SkorKeaktifan user={user} />
        </Suspense>
      </div>
    </>
  );
}

/** Spanduk "Data diri Anda baru X dari Y"; tidak tampil bila sudah lengkap atau akun belum tertaut. */
async function PengingatDataDiri({ user }: { user: SessionUser }) {
  const r = await muatHalaman(() => kelengkapanSaya(user));
  if (!r.ok || !r.data || r.data.terisi >= r.data.total) return null;
  return <BannerDataDiri terisi={r.data.terisi} total={r.data.total} href="/anggota/profil#data-diri" />;
}

function KartuSkeleton({ judul }: { judul: string }) {
  return (
    <Card aria-busy="true">
      <CardHeader>
        <CardTitle>{judul}</CardTitle>
        <CardDescription>
          <Skeleton className="h-4 w-48" />
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <span className="sr-only" role="status">
          Memuat {judul.toLowerCase()}
        </span>
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-12 w-full" />
      </CardContent>
    </Card>
  );
}

function Terbatas({ judul, ikon: Ikon }: { judul: string; ikon: typeof Gauge }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{judul}</CardTitle>
      </CardHeader>
      <CardContent>
        <EmptyState icon={Ikon} title="Belum tersedia" description="Akun ini belum tertaut ke buku induk, atau Peran Anda tidak mencakup bagian ini." />
      </CardContent>
    </Card>
  );
}

async function RapatTerdekat({ user }: { user: SessionUser }) {
  const r = await muatHalaman(() => kalenderSaya(user));
  if (!r.ok || !r.data.punyaProfil) return <Terbatas judul="Rapat terdekat" ikon={CalendarClock} />;
  const sekarang = Date.now();
  const rapat = r.data.rapat.filter((x) => x.status === "terjadwal" && x.mulai.getTime() >= sekarang).slice(0, 4);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Rapat terdekat</CardTitle>
        <CardDescription>Rapat yang mewajibkan Anda bulan ini.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {rapat.length === 0 ? (
          <EmptyState icon={CalendarClock} title="Tidak ada rapat mendatang" description="Rapat berikutnya akan tampil di sini setelah dijadwalkan." />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {rapat.map((x) => (
              <li key={x.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                <Link href={`/anggota/kalender/${x.id}`} className="min-h-11 rounded-sm py-2 font-semibold text-foreground underline-offset-4 hover:underline">
                  {x.judul}
                </Link>
                <span className="nums text-xs text-muted-foreground">{fmtWaktu(x.mulai)} WIB</span>
              </li>
            ))}
          </ul>
        )}
        <Button asChild variant="outline" className="min-h-11 self-start">
          <Link href="/anggota/kalender">Buka kalender</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

async function TugasMenunggu({ user }: { user: SessionUser }) {
  const r = await muatHalaman(() => tugasSaya(user, new Date()));
  if (!r.ok || !r.data.punyaProfil) return <Terbatas judul="Tugas menunggu" ikon={ClipboardList} />;
  const perlu = r.data.items.filter((t) => t.status === "Baru" || t.status === "Terlambat").slice(0, 4);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Tugas menunggu</CardTitle>
        <CardDescription>Tugas baru dan yang sudah melewati tenggat.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        {perlu.length === 0 ? (
          <EmptyState icon={ClipboardList} title="Tidak ada tugas menunggu" description="Semua tugas Anda sudah selesai atau menunggu verifikasi." />
        ) : (
          <ul className="flex flex-col divide-y divide-border">
            {perlu.map((t) => (
              <li key={t.id} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
                <div className="flex min-w-0 flex-col">
                  <span className="font-semibold text-foreground">{t.judul}</span>
                  <span className="nums text-xs text-muted-foreground">Tenggat {fmtTenggat(t.tenggat)}</span>
                </div>
                <StatusBadge domain="tugas" status={t.status} />
              </li>
            ))}
          </ul>
        )}
        <Button asChild variant="outline" className="min-h-11 self-start">
          <Link href="/anggota/tugas">Buka Tugas Saya</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

async function SkorKeaktifan({ user }: { user: SessionUser }) {
  const r = await muatHalaman(() => keaktifanSaya(user));
  if (!r.ok || r.data.skor === null) return <Terbatas judul="Skor Keaktifan" ikon={Gauge} />;
  const d = r.data;
  return (
    <Card className="lg:col-span-2">
      <CardHeader>
        <CardTitle>Skor Keaktifan</CardTitle>
        <CardDescription>Dihitung otomatis dari {d.jendelaHari} hari terakhir.</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-3">
        <SkorMedali skor={d.skor!} ambang={d.ambang} />
        <Button asChild variant="outline" className="min-h-11 self-start">
          <Link href="/anggota/keaktifan">Lihat rincian</Link>
        </Button>
      </CardContent>
    </Card>
  );
}
