import { CalendarPlus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { KegiatanTabel } from "@/components/kegiatan/KegiatanTabel";
import { LinimasaLaporan } from "@/components/kegiatan/LinimasaLaporan";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { daftarKegiatan, linimasaKegiatan } from "@/lib/services/kegiatan";

export const metadata: Metadata = { title: "Linimasa Kegiatan" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(async () => ({ daftar: await daftarKegiatan(user), linimasa: await linimasaKegiatan(user) }));
  if (!r.ok) return <AccessDenied what="kegiatan" />;
  const { daftar, linimasa } = r.data;

  return (
    <>
      <PageHeader
        title="Linimasa kegiatan"
        description="Status setiap kegiatan dan laporan perkembangan Reka Kerja. Ketua Reka Kerja menambahkan laporan beserta foto selama kegiatan berlangsung."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/program/kegiatan")}
        actions={
          daftar.bolehBuat ? (
            <Button asChild>
              <Link href="/pengurus/program/kegiatan/baru">
                <CalendarPlus data-icon="inline-start" aria-hidden="true" />
                Kegiatan baru
              </Link>
            </Button>
          ) : undefined
        }
      />
      <div className="flex flex-col gap-8">
        <section aria-labelledby="judul-linimasa" className="flex flex-col gap-3">
          <h2 id="judul-linimasa" className="text-base font-semibold text-foreground">
            Laporan kegiatan berlangsung
            <span className="nums ml-2 text-sm font-normal text-muted-foreground">{linimasa.kegiatan.length} kegiatan</span>
          </h2>
          <Card>
            <CardContent>
              <LinimasaLaporan items={linimasa.items} />
            </CardContent>
          </Card>
        </section>
        <section aria-labelledby="judul-daftar" className="flex flex-col gap-3">
          <h2 id="judul-daftar" className="text-base font-semibold text-foreground">
            Semua kegiatan
          </h2>
          <KegiatanTabel items={daftar.items} />
        </section>
      </div>
    </>
  );
}
