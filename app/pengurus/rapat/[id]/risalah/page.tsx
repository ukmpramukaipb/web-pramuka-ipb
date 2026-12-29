import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Timeline } from "@/components/patterns/Timeline";
import { rentangJamWIB, tanggalWIB } from "@/components/rapat/format";
import { RisalahEditor } from "@/components/rapat/RisalahEditor";
import { TautanNotulensi } from "@/components/rapat/TautanNotulensi";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { LABEL_JENIS_RAPAT } from "@/lib/domain/rapat";
import { muatDetail } from "@/lib/services/guard-page";
import { hariIni } from "@/lib/services/organisasi/types";
import { risalahRapat } from "@/lib/services/rapat/risalah";

export const metadata: Metadata = { title: "Editor Risalah" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requirePortalUser("pengurus");
  const r = await muatDetail(() => risalahRapat(user, id));
  if (!r.ok) return <AccessDenied what="risalah rapat ini" backHref="/pengurus/rapat/risalah" />;
  const { rapat, risalah, versi, rekap, tugas, opsiAnggota, bolehUbah, lampiran } = r.data;

  return (
    <>
      <PageHeader
        title={`Risalah: ${rapat.judul}`}
        description={`${LABEL_JENIS_RAPAT[rapat.jenisRapat]} · ${tanggalWIB(rapat.mulai)}, ${rentangJamWIB(rapat.mulai, rapat.selesai)}`}
        breadcrumbs={[
          { title: "Portal Pengurus", href: "/pengurus" },
          { title: "Rapat", href: "/pengurus/rapat" },
          { title: rapat.judul, href: `/pengurus/rapat/${rapat.id}` },
          { title: "Risalah" },
        ]}
      />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,20rem)]">
        <div className="min-w-0">
          {bolehUbah ? (
            <RisalahEditor rapatId={rapat.id} isi={risalah?.isi ?? ""} diterbitkan={risalah?.diterbitkan ?? false} versi={risalah?.versi ?? 1} anggota={opsiAnggota} hariIni={hariIni()} lampiran={lampiran} />
          ) : (
            <Card>
              <CardHeader>
                <CardTitle>Isi risalah</CardTitle>
                <CardDescription>Anda hanya dapat membaca risalah rapat ini.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-4">
                <p className="text-sm whitespace-pre-line text-foreground">{risalah?.isi || (risalah?.lampiranPath ? "Isi risalah ada di lampiran notulensi." : "Belum ada risalah.")}</p>
                {lampiran ? <TautanNotulensi rapatId={rapat.id} nama={lampiran.nama} ukuran={lampiran.ukuran} /> : null}
              </CardContent>
            </Card>
          )}
        </div>

        <aside className="flex min-w-0 flex-col gap-6" aria-label="Informasi pendukung risalah">
          <Card size="sm">
            <CardHeader>
              <CardTitle>Rekap presensi</CardTitle>
              <CardDescription>Tertaut otomatis ke risalah ini.</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="grid grid-cols-3 gap-2 text-center">
                {[
                  ["Hadir", rekap.hadir],
                  ["Terlambat", rekap.terlambat],
                  ["Izin", rekap.izin],
                  ["Sakit", rekap.sakit],
                  ["Alpa", rekap.alpa],
                  ["Belum", rekap.belumPresensi],
                ].map(([label, n]) => (
                  <div key={label} className="flex flex-col rounded-lg bg-muted py-2">
                    <dt className="text-xs text-muted-foreground">{label}</dt>
                    <dd className="nums text-lg font-semibold text-foreground">{n}</dd>
                  </div>
                ))}
              </dl>
              {rapat.wajibKuorum ? <p className="mt-3 text-sm font-medium text-label">{rekap.kuorumTercapai ? "Kuorum tercapai" : "Kuorum belum tercapai"}</p> : null}
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardTitle>Tugas tindak lanjut</CardTitle>
              <CardDescription>Dibuat dari butir risalah ini.</CardDescription>
            </CardHeader>
            <CardContent>
              {tugas.length === 0 ? (
                <p className="text-sm text-muted-foreground">Belum ada tugas dari rapat ini.</p>
              ) : (
                <ul className="flex flex-col divide-y divide-border">
                  {tugas.map((t) => (
                    <li key={t.id} className="flex flex-col gap-1 py-2">
                      <p className="text-sm font-medium text-foreground">{t.judul}</p>
                      <p className="text-xs text-muted-foreground">
                        {t.penerimaNama} · tenggat <span className="nums">{t.tenggat.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" })}</span>
                      </p>
                      <StatusBadge domain="tugas" status={t.status} />
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>

          <Card size="sm">
            <CardHeader>
              <CardTitle>Riwayat versi</CardTitle>
              <CardDescription>Setiap perubahan setelah terbit tersimpan sebagai versi baru.</CardDescription>
            </CardHeader>
            <CardContent>
              <Timeline
                items={versi.map((v) => ({ id: v.id, title: `Versi ${v.versi}`, time: v.createdAt.toISOString(), actor: v.olehNama ?? undefined, description: <span className="line-clamp-2">{v.isi || "Isi di lampiran notulensi."}</span> }))}
                emptyTitle="Belum ada versi tersimpan"
                emptyDescription="Versi pertama tersimpan saat risalah diterbitkan."
              />
            </CardContent>
          </Card>
        </aside>
      </div>
    </>
  );
}
