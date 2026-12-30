import { CircleCheck, FileWarning, Pencil } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BuatAkunAnggotaDialog } from "@/components/anggota/AkunAnggota";
import { AkhiriKeanggotaanDialog, DaftarUlangButton, UbahJenjangDialog } from "@/components/anggota/DetailActions";
import { DataDiriRincian } from "@/components/anggota/DataDiriRincian";
import { JenjangRail } from "@/components/anggota/JenjangRail";
import { KelengkapanDataDiri } from "@/components/anggota/KelengkapanDataDiri";
import { SkuSkkPanel } from "@/components/anggota/SkuSkkPanel";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Timeline } from "@/components/patterns/Timeline";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { LABEL_JENJANG } from "@/lib/domain/jenjang";
import { fmtTanggal, LABEL_RACANA } from "@/lib/format";
import { detailAnggota } from "@/lib/services/anggota";
import { TidakDitemukanError } from "@/lib/services/errors";
import { muatHalaman } from "@/lib/services/guard-page";
import { usesDatabase } from "@/lib/services/mode";
import { hariIni } from "@/lib/services/organisasi/types";

export const metadata: Metadata = { title: "Detail Anggota" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Baris({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,9rem)_minmax(0,1fr)] gap-3 py-2">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm font-medium break-words text-foreground">{children}</dd>
    </div>
  );
}

export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ baru?: string; disimpan?: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requirePortalUser("pengurus");
  const sp = await searchParams;
  let r;
  try {
    r = await muatHalaman(() => detailAnggota(user, id));
  } catch (error) {
    if (error instanceof TidakDitemukanError) notFound();
    throw error;
  }
  if (!r.ok) return <AccessDenied what="data anggota ini" backHref="/pengurus/anggota" />;
  const { anggota: a, kelengkapan, riwayat, progres, suratPeringatan, periodeAktif, boleh } = r.data;
  const today = hariIni();
  const aktifAtauNonaktif = a.status === "aktif" || a.status === "nonaktif";

  return (
    <>
      <PageHeader
        title={a.nama}
        description={[a.nim ?? "Tanpa NIM", `Racana ${LABEL_RACANA[a.racana]}`, a.angkatan ? `Angkatan ${a.angkatan}` : null].filter(Boolean).join(" · ")}
        breadcrumbs={crumbsFor("pengurus", "/pengurus/anggota", [{ title: a.nama }])}
        actions={
          boleh.tulis && a.status !== "alumni" ? (
            <>
              <Button asChild variant="outline">
                <Link href={`/pengurus/anggota/${a.id}/ubah`}>
                  <Pencil data-icon="inline-start" aria-hidden="true" />
                  Ubah data
                </Link>
              </Button>
              <AkhiriKeanggotaanDialog anggotaId={a.id} nama={a.nama} />
            </>
          ) : null
        }
      />

      {sp.baru || sp.disimpan ? (
        <Alert className="mb-6">
          <CircleCheck aria-hidden="true" />
          <AlertDescription>{sp.baru ? `${a.nama} tersimpan di buku induk.` : "Perubahan data tersimpan."}</AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-wrap items-center gap-2 pb-6">
        <StatusBadge domain="anggota" status={a.status} />
        <StatusBadge domain="jenjang" status={a.jenjang} />
        {a.labelMasa ? <StatusBadge domain="masa_jenjang" status={a.labelMasa} /> : null}
        {aktifAtauNonaktif && periodeAktif ? <StatusBadge domain="daftar_ulang" status={a.sudahDaftarUlang ? "sudah" : "belum"} /> : null}
        <Badge variant={kelengkapan.terisi === kelengkapan.total ? "success" : "warning"}>
          <span className="nums">
            Data diri {kelengkapan.terisi}/{kelengkapan.total}
          </span>
        </Badge>
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Jenjang keanggotaan</CardTitle>
            <CardDescription>
              Saat ini {LABEL_JENJANG[a.jenjang]}
              {a.labelMasa ? " — sudah melewati masa jenjang; tinjau kesiapan pelantikan." : "."}
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-6">
            <JenjangRail jenjang={a.jenjang} tanggal={{ tamu: a.tglPelantikanTamu, calon_pandega: a.tglPelantikanCalon, pandega: a.tglPelantikanPandega }} />
            {boleh.tulis && aktifAtauNonaktif ? (
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-surface-2 p-4">
                <p className="text-sm text-label">Sudah dilantik ke jenjang berikutnya? Catat di sini agar riwayat jenjang tetap rapi.</p>
                <UbahJenjangDialog anggotaId={a.id} nama={a.nama} jenjang={a.jenjang} hariIni={today} />
              </div>
            ) : null}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Data diri</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="flex flex-col divide-y divide-border">
              <Baris label="Jenis kelamin">{a.jenisKelamin === "L" ? "Laki-laki" : "Perempuan"}</Baris>
              <Baris label="Fakultas">{a.fakultas ?? "—"}</Baris>
              <Baris label="Bidang">{a.bidangNama ?? "Belum berbidang"}</Baris>
              <Baris label="Kontak">{a.kontak ? <span className="nums">{a.kontak}</span> : "—"}</Baris>
              <Baris label="Email">{a.email ?? "—"}</Baris>
              <Baris label="Akun masuk">
                {a.userId ? (
                  "Sudah punya akun"
                ) : boleh.buatAkun && aktifAtauNonaktif ? (
                  <div className="flex flex-col items-start gap-2">
                    <span>Belum punya. Ia belum bisa presensi atau melihat iuran sendiri.</span>
                    <BuatAkunAnggotaDialog anggotaId={a.id} nama={a.nama} email={a.email} demo={!usesDatabase()} />
                  </div>
                ) : (
                  "Belum punya"
                )}
              </Baris>
              {a.status === "alumni" ? <Baris label="Alasan berakhir">{a.alasanBerakhir ?? "—"}</Baris> : null}
              {aktifAtauNonaktif && periodeAktif ? (
                <Baris label={`Daftar ulang ${periodeAktif.nama}`}>
                  {a.sudahDaftarUlang ? (
                    "Sudah"
                  ) : boleh.tulis ? (
                    <div className="flex flex-wrap items-center gap-2">
                      <span>Belum</span>
                      <DaftarUlangButton anggotaId={a.id} periode={periodeAktif.nama} nama={a.nama} />
                    </div>
                  ) : (
                    "Belum"
                  )}
                </Baris>
              ) : null}
            </dl>
          </CardContent>
        </Card>
      </div>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Data pribadi dan kontak darurat</CardTitle>
          <CardDescription>Diisi anggota sendiri lewat Profil, atau oleh Sekretaris lewat Ubah data.</CardDescription>
        </CardHeader>
        <CardContent className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
          <KelengkapanDataDiri k={kelengkapan} />
          <DataDiriRincian a={a} kesehatan={boleh.kesehatan} hariIni={today} />
        </CardContent>
      </Card>

      <Card className="mt-6">
        <CardHeader>
          <CardTitle>Progres SKU/SKK</CardTitle>
          <CardDescription>Setiap butir dicatat dengan tanggal pengesahan.</CardDescription>
        </CardHeader>
        <CardContent>
          <SkuSkkPanel progres={progres} aksi={boleh.sku && aktifAtauNonaktif ? { anggotaId: a.id, hariIni: today } : undefined} />
        </CardContent>
      </Card>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Riwayat jenjang</CardTitle>
          </CardHeader>
          <CardContent>
            <Timeline
              emptyTitle="Belum ada riwayat jenjang"
              items={riwayat.map((x) => ({
                id: x.id,
                title: x.jenjangLama ? `${LABEL_JENJANG[x.jenjangLama]} → ${LABEL_JENJANG[x.jenjangBaru]}` : `Dilantik sebagai ${LABEL_JENJANG[x.jenjangBaru]}`,
                time: `${x.tanggal}T09:00:00+07:00`,
                actor: x.olehNama ? `dicatat ${x.olehNama}` : undefined,
                tone: x.jenjangBaru === "pandega" ? "success" : "info",
              }))}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Surat peringatan</CardTitle>
            {boleh.peringatan && aktifAtauNonaktif ? (
              <CardAction>
                <Button asChild variant="outline" size="sm">
                  <Link href={`/pengurus/anggota/surat-peringatan?anggota=${a.id}`}>Terbitkan</Link>
                </Button>
              </CardAction>
            ) : null}
          </CardHeader>
          <CardContent>
            {suratPeringatan.length === 0 ? (
              <EmptyState icon={FileWarning} title="Tidak ada surat peringatan" description="Anggota ini belum pernah menerima surat peringatan." />
            ) : (
              <ol className="flex flex-col gap-3">
                {suratPeringatan.map((s) => (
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
    </>
  );
}
