import { ClipboardList, FileWarning, TriangleAlert } from "lucide-react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DataDiriRincian } from "@/components/anggota/DataDiriRincian";
import { JenjangRail } from "@/components/anggota/JenjangRail";
import { KelengkapanDataDiri } from "@/components/anggota/KelengkapanDataDiri";
import { SkuSkkPanel } from "@/components/anggota/SkuSkkPanel";
import { RincianKomponen } from "@/components/keaktifan/RincianKomponen";
import { SkorMedali } from "@/components/keaktifan/SkorMedali";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Timeline } from "@/components/patterns/Timeline";
import { JadwalPertemuanDialog } from "@/components/pembinaan/JadwalPertemuanDialog";
import { TindakLanjutForm } from "@/components/pembinaan/TindakLanjutForm";
import { KirimPesanDialog } from "@/components/pesan/KirimPesanDialog";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { LABEL_JENJANG } from "@/lib/domain/jenjang";
import { fmtTanggal, fmtWaktu, LABEL_RACANA } from "@/lib/format";
import { kelengkapanDataDiri } from "@/lib/services/anggota/kelengkapan";
import { bolehLihatKesehatan } from "@/lib/services/anggota/privasi";
import { TidakDitemukanError } from "@/lib/services/errors";
import { muatHalaman } from "@/lib/services/guard-page";
import { LABEL_ALASAN } from "@/lib/services/keaktifan";
import { detailAnggotaPembina } from "@/lib/services/pembinaan";
import { hariIni } from "@/lib/services/organisasi/types";
import { LABEL_BENTUK, LABEL_HASIL } from "@/lib/validation/pembinaan";

export const metadata: Metadata = { title: "Detail Anggota" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Baris({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-3 py-2">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm font-medium break-words text-foreground">{children}</dd>
    </div>
  );
}

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requirePortalUser("pembina");
  let r;
  try {
    r = await muatHalaman(() => detailAnggotaPembina(user, id));
  } catch (error) {
    if (error instanceof TidakDitemukanError) notFound();
    throw error;
  }
  if (!r.ok) return <AccessDenied what="data anggota ini" backHref="/pembina" />;
  const d = r.data;
  const a = d.anggota;
  const k = d.keaktifan;
  const persenHadir = d.kehadiran.total ? Math.round((d.kehadiran.hadir / d.kehadiran.total) * 100) : null;

  return (
    <>
      <PageHeader
        title={a.nama}
        description={[a.nim ?? "Tanpa NIM", `Racana ${LABEL_RACANA[a.racana]}`, a.angkatan ? `Angkatan ${a.angkatan}` : null].filter(Boolean).join(" · ")}
        breadcrumbs={crumbsFor("pembina", "/pembina/tidak-aktif", [{ title: a.nama }])}
        actions={
          d.boleh.pesan || d.boleh.pembinaan ? (
            <>
              {d.boleh.pesan ? <KirimPesanDialog penerima={[{ id: a.id, nama: a.nama }]} variant="default" size="default" disabled={!d.punyaAkun} judulAwal="Kami menunggumu kembali" /> : null}
              {d.boleh.pembinaan ? <JadwalPertemuanDialog anggotaId={a.id} nama={a.nama} /> : null}
            </>
          ) : null
        }
      />

      <div className="flex flex-wrap items-center gap-2 pb-6">
        <StatusBadge domain="anggota" status={a.status} />
        <StatusBadge domain="jenjang" status={a.jenjang} />
        {k ? <StatusBadge domain="keaktifan" status={k.status} /> : null}
        {!d.punyaAkun ? <Badge variant="neutral">Belum punya akun</Badge> : null}
      </div>

      {d.rekomendasiPemberhentian ? (
        <Alert variant="destructive" className="mb-6">
          <TriangleAlert aria-hidden="true" />
          <AlertTitle>Rekomendasi pemberhentian</AlertTitle>
          <AlertDescription>{a.nama} telah menerima {d.suratPeringatan.length} surat peringatan. Putuskan pengajuan pemberhentian di daftar Persetujuan.</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Skor Keaktifan</CardTitle>
            <CardDescription>
              {k ? `Dihitung dari kehadiran, tugas, Reka Kerja, dan iuran.${k.alasan.length ? ` Ditandai: ${k.alasan.map((x) => LABEL_ALASAN[x]).join("; ")}.` : ""}` : "Skor hanya dihitung untuk Anggota berstatus aktif."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            {k ? (
              <>
                <SkorMedali skor={k.skor} ambang={k.ambang} />
                <RincianKomponen nilai={k.nilai} mentah={k.mentah} bobotEfektif={k.bobotEfektif} bobot={k.bobot} tidakBerlaku={k.tidakBerlaku} />
              </>
            ) : (
              <p className="text-sm text-muted-foreground">Belum ada skor untuk status {a.status}.</p>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Profil</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <dl className="flex flex-col divide-y divide-border">
              <Baris label="Jenjang">{LABEL_JENJANG[a.jenjang]}</Baris>
              <Baris label="Fakultas">{a.fakultas ?? "—"}</Baris>
              <Baris label="Bidang">{a.bidangNama ?? "Belum berbidang"}</Baris>
              <Baris label="Kontak">{a.kontak ? <span className="nums">{a.kontak}</span> : "—"}</Baris>
              <Baris label="Email">{a.email ?? "—"}</Baris>
              <Baris label="Kehadiran rapat">{persenHadir === null ? "Belum ada rapat wajib" : <span className="nums">{persenHadir}% ({d.kehadiran.hadir} dari {d.kehadiran.total})</span>}</Baris>
            </dl>
            <JenjangRail jenjang={a.jenjang} tanggal={{ tamu: a.tglPelantikanTamu, calon_pandega: a.tglPelantikanCalon, pandega: a.tglPelantikanPandega }} />
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Data pribadi dan kontak darurat</CardTitle>
          <CardDescription>Diisi anggota sendiri lewat Profil atau oleh Sekretaris.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
          <KelengkapanDataDiri k={kelengkapanDataDiri(a)} />
          <DataDiriRincian a={a} kesehatan={bolehLihatKesehatan(user, a.id)} hariIni={hariIni()} />
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Progres SKU/SKK</CardTitle>
          <CardDescription>Butir yang sudah disahkan beserta tanggalnya.</CardDescription>
        </CardHeader>
        <CardContent>
          <SkuSkkPanel progres={d.progres} />
        </CardContent>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Riwayat presensi</CardTitle>
            <CardDescription>Sepuluh rapat selesai terakhir.</CardDescription>
          </CardHeader>
          <CardContent>
            {d.riwayatPresensi.length === 0 ? (
              <EmptyState icon={ClipboardList} title="Belum ada riwayat presensi" description="Presensi tercatat setelah rapat yang mewajibkan Anggota ini selesai." />
            ) : (
              <ul className="flex flex-col divide-y divide-border">
                {d.riwayatPresensi.map((p) => (
                  <li key={p.id} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                    <span className="min-w-0">
                      <span className="block truncate text-sm text-foreground">{p.judul}</span>
                      <span className="nums text-xs text-muted-foreground">{fmtWaktu(p.mulai)}</span>
                    </span>
                    <StatusBadge domain="presensi" status={p.status} />
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Surat peringatan</CardTitle>
          </CardHeader>
          <CardContent>
            {d.suratPeringatan.length === 0 ? (
              <EmptyState icon={FileWarning} title="Tidak ada surat peringatan" description="Anggota ini belum pernah menerima surat peringatan." />
            ) : (
              <ol className="flex flex-col gap-3">
                {d.suratPeringatan.map((s) => (
                  <li key={s.id} className="flex gap-3 rounded-lg p-3 ring-1 ring-foreground/10">
                    <span className="nums flex size-9 shrink-0 items-center justify-center rounded-full bg-warning-subtle text-sm font-bold text-warning-text">SP{s.nomorUrut}</span>
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <span className="nums text-xs text-muted-foreground">
                        {fmtTanggal(s.tanggal)}
                        {s.olehNama ? ` · ${s.olehNama}` : ""}
                      </span>
                      <span className="text-sm text-foreground">{s.alasan ?? "—"}</span>
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </CardContent>
        </Card>
      </div>

      <div id="pembinaan" className="mt-6 grid scroll-mt-24 gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Riwayat tindak lanjut pembinaan</CardTitle>
            <CardDescription>Pesan, telepon, dan pertemuan beserta hasilnya, terbaru di atas.</CardDescription>
          </CardHeader>
          <CardContent>
            <Timeline
              emptyTitle="Belum ada tindak lanjut"
              emptyDescription="Catat hasil pesan, telepon, atau pertemuan agar pembinaan berkesinambungan."
              items={d.tindakLanjut.map((t) => ({
                id: t.id,
                title: `${LABEL_BENTUK[t.bentuk]} · ${LABEL_HASIL[t.hasil]}`,
                time: `${t.tanggal}T09:00:00+07:00`,
                actor: t.olehNama ?? undefined,
                tone: t.hasil === "tidak_merespons" ? "warning" : t.hasil === "mengundurkan_diri" ? "danger" : t.hasil === "lainnya" ? "info" : "success",
                description: t.ringkasan,
              }))}
            />
          </CardContent>
        </Card>
        {d.boleh.pembinaan ? <TindakLanjutForm anggotaId={a.id} anggotaNama={a.nama} hariIni={hariIni()} /> : null}
      </div>

      {d.persetujuan.length ? (
        <Card className="mt-6">
          <CardHeader>
            <CardTitle>Pengajuan terkait</CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-col divide-y divide-border">
              {d.persetujuan.map((p) => (
                <li key={p.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-foreground">{{ pemberhentian: "Pemberhentian", rehabilitasi: "Rehabilitasi", pelantikan_pandega: "Kenaikan jenjang Pandega", penghargaan: "Penghargaan" }[p.jenis]}</span>
                    <StatusBadge domain="persetujuan" status={p.status} />
                  </div>
                  <p className="text-sm text-label">{p.alasanPengajuan}</p>
                  {p.catatanKeputusan ? <p className="text-xs text-muted-foreground">Catatan Pembina: {p.catatanKeputusan}</p> : null}
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
