import { QrCode } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { rentangJamWIB, tanggalSingkatWIB } from "@/components/rapat/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requirePortalUser } from "@/lib/authz/session";
import { LABEL_JENIS_RAPAT } from "@/lib/domain/rapat";
import { muatHalaman } from "@/lib/services/guard-page";
import { daftarSesi } from "@/lib/services/rapat";

export const metadata: Metadata = { title: "Sesi Presensi" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => daftarSesi(user));
  if (!r.ok) return <AccessDenied what="sesi presensi" />;
  const daftar = r.data;
  return (
    <>
      <PageHeader title="Sesi presensi" description="Rapat yang sedang atau akan berlangsung dalam tiga hari. Buka sesi untuk menampilkan layar QR yang berganti tiap 60 detik." breadcrumbs={crumbsFor("pengurus", "/pengurus/rapat/sesi-presensi")} />
      {daftar.length === 0 ? (
        <EmptyState icon={QrCode} title="Tidak ada rapat untuk dibuka presensinya" description="Rapat terjadwal dalam tiga hari ke depan akan tampil di sini." action={<Button asChild variant="outline"><Link href="/pengurus/rapat/baru">Jadwalkan rapat</Link></Button>} />
      ) : (
        <ul className="grid gap-4 md:grid-cols-2">
          {daftar.map((s) => (
            <li key={s.id} className="flex flex-col gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
              <div className="flex flex-col gap-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-base font-semibold text-foreground">{s.judul}</h2>
                  {s.sesi === "terbuka" ? <Badge variant="success">Sesi terbuka</Badge> : null}
                </div>
                <p className="text-sm text-muted-foreground">
                  {LABEL_JENIS_RAPAT[s.jenisRapat]} · {tanggalSingkatWIB(s.mulai)}, <span className="nums">{rentangJamWIB(s.mulai, s.selesai)}</span>
                </p>
                <p className="nums text-sm text-label">
                  {s.rekap.hadir + s.rekap.terlambat} dari {s.jumlahPeserta} peserta wajib sudah hadir
                </p>
              </div>
              <Button asChild variant={s.sesi === "terbuka" ? "accent" : "default"} className="w-fit">
                <Link href={`/pengurus/rapat/${s.id}/sesi`}>
                  <QrCode data-icon="inline-start" aria-hidden="true" />
                  {s.sesi === "terbuka" ? "Buka layar QR" : "Mulai sesi presensi"}
                </Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
