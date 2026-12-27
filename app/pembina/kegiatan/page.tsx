import type { Metadata } from "next";
import { LinimasaLaporan } from "@/components/kegiatan/LinimasaLaporan";
import { fmtRentangTanggal } from "@/components/kegiatan/waktu";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { linimasaKegiatan } from "@/lib/services/kegiatan";

export const metadata: Metadata = { title: "Kegiatan Berlangsung" };

export default async function Page() {
  const user = await requirePortalUser("pembina");
  const r = await muatHalaman(() => linimasaKegiatan(user));
  if (!r.ok) return <AccessDenied what="kegiatan berlangsung" backHref="/pembina" />;
  const { items, kegiatan } = r.data;

  return (
    <>
      <PageHeader title="Kegiatan berlangsung" description="Laporan perkembangan dari Ketua Reka Kerja beserta fotonya, diurutkan dari yang terbaru." breadcrumbs={crumbsFor("pembina", "/pembina/kegiatan")} />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Linimasa laporan</CardTitle>
            <CardDescription>Pembaruan terbaru dari kegiatan yang sedang berjalan.</CardDescription>
          </CardHeader>
          <CardContent>
            <LinimasaLaporan items={items} />
          </CardContent>
        </Card>
        <Card className="self-start">
          <CardHeader>
            <CardTitle>Sedang berjalan</CardTitle>
            <CardDescription>
              <span className="nums">{kegiatan.length}</span> kegiatan
            </CardDescription>
          </CardHeader>
          <CardContent>
            {kegiatan.length === 0 ? (
              <p className="text-sm text-muted-foreground">Tidak ada kegiatan yang berstatus Berlangsung.</p>
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {kegiatan.map((k) => (
                  <li key={k.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{k.nama}</span>
                      <StatusBadge domain="kegiatan" status={k.status} />
                    </div>
                    <span className="nums text-xs text-muted-foreground">{fmtRentangTanggal(k.mulai, k.selesai)}</span>
                    <span className="text-xs text-muted-foreground">
                      Ketua: {k.ketuaNama ?? "—"} · {k.jumlahLaporan} laporan
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
