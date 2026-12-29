import { ExternalLink, MapPin } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { rentangJamWIB, tanggalWIB } from "@/components/rapat/format";
import { TautanNotulensi } from "@/components/rapat/TautanNotulensi";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { LABEL_JENIS_RAPAT } from "@/lib/domain/rapat";
import { muatDetail } from "@/lib/services/guard-page";
import { detailRapatAnggota } from "@/lib/services/rapat/presensi";

export const metadata: Metadata = { title: "Detail Rapat" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requirePortalUser("anggota");
  const r = await muatDetail(() => detailRapatAnggota(user, id));
  if (!r.ok) return <AccessDenied what="rincian rapat ini" backHref="/anggota/kalender" />;
  const { rapat, bidangNama, presensi, izin, sesi, risalah } = r.data;
  return (
    <>
      <PageHeader
        title={rapat.judul}
        description={`${LABEL_JENIS_RAPAT[rapat.jenisRapat]} · ${tanggalWIB(rapat.mulai)}, ${rentangJamWIB(rapat.mulai, rapat.selesai)}`}
        breadcrumbs={[
          { title: "Portal Anggota", href: "/anggota" },
          { title: "Kalender", href: "/anggota/kalender" },
          { title: rapat.judul },
        ]}
        actions={
          sesi === "terbuka" ? (
            <Button asChild variant="accent">
              <Link href="/anggota/presensi">Presensi sekarang</Link>
            </Button>
          ) : rapat.status === "terjadwal" && !izin ? (
            <Button asChild variant="outline">
              <Link href="/anggota/presensi/izin">Ajukan izin</Link>
            </Button>
          ) : null
        }
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,24rem)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Rincian</CardTitle>
            <CardDescription className="flex flex-wrap items-center gap-2">
              <StatusBadge domain="rapat" status={rapat.status} />
              {presensi ? <StatusBadge domain="presensi" status={presensi.status} /> : null}
              {izin ? <StatusBadge domain="izin" status={izin.status} /> : null}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 text-sm">
            {rapat.lokasi ? (
              <p className="inline-flex items-start gap-1.5">
                <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                {rapat.lokasi}
              </p>
            ) : null}
            {rapat.tautan ? (
              <a href={rapat.tautan} target="_blank" rel="noopener noreferrer" className="inline-flex w-fit items-center gap-1.5 text-primary underline-offset-4 hover:underline">
                <ExternalLink className="size-4" aria-hidden="true" />
                Tautan rapat daring
              </a>
            ) : null}
            {bidangNama ? <p className="text-muted-foreground">Bidang: {bidangNama}</p> : null}
            <div className="rounded-lg bg-muted px-3 py-2.5">
              <p className="text-xs font-semibold text-label">Agenda</p>
              <p className="mt-1 whitespace-pre-line text-foreground">{rapat.agenda ?? "—"}</p>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Risalah</CardTitle>
            <CardDescription>{risalah ? `Versi ${risalah.versi}` : "Belum diterbitkan"}</CardDescription>
          </CardHeader>
          <CardContent>
            {risalah ? (
              <div className="flex flex-col gap-4">
                {risalah.isi ? <p className="text-sm whitespace-pre-line text-foreground">{risalah.isi}</p> : <p className="text-sm text-muted-foreground">Isi risalah ada di lampiran notulensi.</p>}
                {risalah.lampiran ? <TautanNotulensi rapatId={rapat.id} nama={risalah.lampiran.nama} ukuran={risalah.lampiran.ukuran} /> : null}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Risalah akan tampil di sini setelah diterbitkan Sekretaris.</p>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
