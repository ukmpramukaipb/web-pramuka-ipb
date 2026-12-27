import type { Metadata } from "next";
import { JenjangCell, NamaCell } from "@/components/anggota/cells";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { DataTable } from "@/components/patterns/DataTable";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatCard } from "@/components/patterns/StatCard";
import { Timeline } from "@/components/patterns/Timeline";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { LABEL_JENJANG } from "@/lib/domain/jenjang";
import { fmtTanggal } from "@/lib/format";
import { ringkasanJenjang, tanggalPelantikanSaatIni } from "@/lib/services/anggota";
import { muatHalaman } from "@/lib/services/guard-page";

export const metadata: Metadata = { title: "Jenjang" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => ringkasanJenjang(user));
  if (!r.ok) return <AccessDenied what="data jenjang anggota" />;
  const { per, melewati, riwayat } = r.data;

  return (
    <>
      <PageHeader
        title="Jenjang keanggotaan"
        description="Sebaran jenjang Anggota aktif dan nonaktif, serta Anggota yang sudah melewati masa jenjangnya (Tamu Racana > 3 bulan, Calon Pandega > 2 tahun)."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/anggota/jenjang")}
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <StatCard label="Tamu Racana" value={String(per.tamu)} unit="orang" />
        <StatCard label="Calon Pandega" value={String(per.calon_pandega)} unit="orang" />
        <StatCard label="Pandega" value={String(per.pandega)} unit="orang" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <section aria-labelledby="judul-melewati" className="flex flex-col gap-3">
          <div>
            <h2 id="judul-melewati" className="text-lg font-semibold text-foreground">
              Melewati masa jenjang
            </h2>
            <p className="text-sm text-muted-foreground">Tinjau kesiapan pelantikan atau pembinaan. Ubah jenjang dari halaman detail anggota.</p>
          </div>
          <DataTable
            caption="Anggota yang melewati masa jenjang"
            columns={[
              { key: "nama", header: "Nama & NIM" },
              { key: "jenjang", header: "Jenjang" },
              { key: "sejak", header: "Dilantik", hideOnMobile: true },
            ]}
            total={melewati.length}
            page={1}
            pageSize={Math.max(1, melewati.length)}
            emptyTitle="Semua sesuai masa jenjang"
            emptyDescription="Tidak ada Tamu Racana > 3 bulan atau Calon Pandega > 2 tahun."
            rows={melewati.map((a) => ({
              id: a.id,
              cells: {
                nama: <NamaCell a={a} />,
                jenjang: <JenjangCell a={a} />,
                sejak: <span className="nums text-sm text-label">{fmtTanggal(tanggalPelantikanSaatIni(a), "pendek")}</span>,
              },
            }))}
          />
        </section>
        <Card>
          <CardHeader>
            <CardTitle>Perubahan jenjang terbaru</CardTitle>
            <CardDescription>Jenjang lama, jenjang baru, tanggal, dan pengubah.</CardDescription>
          </CardHeader>
          <CardContent>
            <Timeline
              emptyTitle="Belum ada perubahan jenjang"
              items={riwayat.map((x) => ({
                id: x.id,
                title: (
                  <>
                    {x.anggotaNama}: {x.jenjangLama ? `${LABEL_JENJANG[x.jenjangLama]} → ` : ""}
                    {LABEL_JENJANG[x.jenjangBaru]}
                  </>
                ),
                time: `${x.tanggal}T09:00:00+07:00`,
                actor: x.olehNama ?? undefined,
                tone: x.jenjangBaru === "pandega" ? "success" : "info",
              }))}
            />
          </CardContent>
        </Card>
      </div>
    </>
  );
}
