import { HandHeart } from "lucide-react";
import type { Metadata } from "next";
import { fmtRelatif } from "@/components/dasbor/waktu";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { TindakLanjutForm } from "@/components/pembinaan/TindakLanjutForm";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtTanggal } from "@/lib/format";
import { muatHalaman } from "@/lib/services/guard-page";
import { hariIni } from "@/lib/services/organisasi/types";
import { daftarTindakLanjut } from "@/lib/services/pembinaan";
import { LABEL_BENTUK, LABEL_HASIL } from "@/lib/validation/pembinaan";

export const metadata: Metadata = { title: "Tindak Lanjut Pembinaan" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const nada = { berkomitmen: "success", aktif_kembali: "success", lainnya: "info", tidak_merespons: "warning", mengundurkan_diri: "danger" } as const;

export default async function Page({ searchParams }: { searchParams: Promise<{ anggota?: string }> }) {
  const user = await requirePortalUser("pengurus");
  const { anggota } = await searchParams;
  const r = await muatHalaman(() => daftarTindakLanjut(user));
  if (!r.ok) return <AccessDenied what="tindak lanjut pembinaan" />;
  const d = r.data;
  const awal = anggota && UUID.test(anggota) && d.anggota.some((a) => a.id === anggota) ? anggota : undefined;

  return (
    <>
      <PageHeader
        title="Tindak lanjut pembinaan"
        description="Catatan pesan, telepon, dan pertemuan pembinaan kepada Anggota tidak aktif beserta hasilnya. Pembina dan Ketua DR dapat menambah catatan."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/kinerja/pembinaan")}
      />
      <div className="grid gap-6 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:items-start">
        <Card>
          <CardHeader>
            <CardTitle>Riwayat</CardTitle>
            <CardDescription>
              <span className="nums">{d.items.length}</span> catatan, terbaru di atas.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {d.items.length === 0 ? (
              <EmptyState icon={HandHeart} title="Belum ada tindak lanjut" description="Catat setiap interaksi pembinaan agar tidak ada anggota yang terlewat." />
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {d.items.map((t) => (
                  <li key={t.id} className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-foreground">{t.anggotaNama}</span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge variant="neutral">{LABEL_BENTUK[t.bentuk]}</Badge>
                        <Badge variant={nada[t.hasil]}>{LABEL_HASIL[t.hasil]}</Badge>
                      </div>
                    </div>
                    <p className="text-sm text-label">{t.ringkasan}</p>
                    <p className="nums text-xs text-muted-foreground">
                      {fmtTanggal(t.tanggal, "pendek")} ({fmtRelatif(t.tanggal)}){t.olehNama ? ` · ${t.olehNama}` : ""}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        {d.boleh.catat ? <TindakLanjutForm anggota={d.anggota} defaultAnggota={awal} hariIni={hariIni()} /> : null}
      </div>
    </>
  );
}
