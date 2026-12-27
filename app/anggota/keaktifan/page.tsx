import { Gauge, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { TrenSkorChart } from "@/components/charts/lazy";
import { RincianKomponen } from "@/components/keaktifan/RincianKomponen";
import { SkorMedali } from "@/components/keaktifan/SkorMedali";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { LABEL_ALASAN, keaktifanSaya } from "@/lib/services/keaktifan";
import { muatHalaman } from "@/lib/services/guard-page";

export const metadata: Metadata = { title: "Keaktifan Saya" };

export default async function Page() {
  const user = await requirePortalUser("anggota");
  const r = await muatHalaman(() => keaktifanSaya(user));
  if (!r.ok) return <AccessDenied what="halaman keaktifan" backHref="/anggota" />;
  const d = r.data;

  return (
    <>
      <PageHeader
        title="Keaktifan saya"
        description={`Skor dihitung otomatis dari kehadiran, tugas, keterlibatan Reka Kerja, dan iuran selama ${d.jendelaHari} hari terakhir.`}
        breadcrumbs={crumbsFor("anggota", "/anggota/keaktifan")}
      />
      {!d.punyaProfil || d.skor === null || !d.nilai || !d.mentah || !d.bobotEfektif ? (
        <EmptyState icon={Gauge} title="Profil Anggota belum tertaut" description="Akun ini belum terhubung ke buku induk sehingga skor belum dapat dihitung. Hubungi Sekretaris." />
      ) : (
        <div className="flex flex-col gap-6">
          {d.status === "tidak_aktif" ? (
            <Alert variant="destructive">
              <TriangleAlert aria-hidden="true" />
              <AlertTitle>Anda tercatat sebagai Anggota tidak aktif</AlertTitle>
              <AlertDescription>
                {d.alasan.length > 0 ? `${d.alasan.map((a) => LABEL_ALASAN[a]).join("; ")}. ` : ""}Hadir pada rapat berikutnya dan selesaikan tugas tepat waktu agar skor kembali di atas ambang; tanda dicabut otomatis.
              </AlertDescription>
            </Alert>
          ) : null}
          {d.status === "mendekati_batas" || d.mendekatiSetahun ? (
            <Alert className="bg-warning-subtle text-warning-text *:data-[slot=alert-description]:text-warning-text">
              <TriangleAlert aria-hidden="true" />
              <AlertTitle>Mendekati batas 1 tahun tidak aktif</AlertTitle>
              <AlertDescription>Belum ada catatan hadir maupun tugas selesai selama 300 hari. Adat Racana menetapkan pemberhentian setelah satu tahun tidak aktif.</AlertDescription>
            </Alert>
          ) : null}

          <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
            <Card>
              <CardHeader>
                <CardTitle>Skor saat ini</CardTitle>
                <CardDescription>Dihitung ulang setiap hari pukul 06.00 WIB.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <SkorMedali skor={d.skor} ambang={d.ambang} />
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge domain="keaktifan" status={d.status === "mendekati_batas" ? "mendekati_batas" : d.status === "tidak_aktif" ? "tidak_aktif" : "aktif"} />
                  {d.selisih !== null ? (
                    <span className="nums text-xs text-muted-foreground">
                      {d.selisih === 0 ? "Sama dengan bulan lalu" : `${d.selisih > 0 ? "Naik" : "Turun"} ${Math.abs(d.selisih)} poin dari bulan lalu`}
                    </span>
                  ) : null}
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Tren per bulan</CardTitle>
                <CardDescription>Skor terakhir pada tiap bulan; garis putus-putus adalah ambang tidak aktif.</CardDescription>
              </CardHeader>
              <CardContent>
                {d.tren.length >= 2 ? <TrenSkorChart data={d.tren} ambang={d.ambang} /> : <EmptyState title="Tren belum tersedia" description="Grafik muncul setelah skor tercatat pada dua bulan atau lebih." />}
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Rincian komponen</CardTitle>
              <CardDescription>
                Nilai tiap komponen 0–100, dikalikan bobotnya.
                {d.tidakBerlaku.length > 0 ? " Komponen yang tidak berlaku dikeluarkan dan bobotnya dibagi ulang secara proporsional." : ""}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <RincianKomponen nilai={d.nilai} mentah={d.mentah} bobot={d.bobot} bobotEfektif={d.bobotEfektif} tidakBerlaku={d.tidakBerlaku} />
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}
