import { CircleCheck, ExternalLink, FileText, MapPin, Pencil, QrCode } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { rentangJamWIB, tanggalWIB } from "@/components/rapat/format";
import { BatalkanRapatDialog, KeputusanIzin, KoreksiPresensiDialog } from "@/components/rapat/RapatAksi";
import { TautanNotulensi } from "@/components/rapat/TautanNotulensi";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePortalUser } from "@/lib/authz/session";
import { LABEL_JENIS_RAPAT } from "@/lib/domain/rapat";
import { muatDetail } from "@/lib/services/guard-page";
import { detailRapat } from "@/lib/services/rapat";

export const metadata: Metadata = { title: "Detail Rapat" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function Baris({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,7rem)_minmax(0,1fr)] gap-3 py-2">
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
  const r = await muatDetail(() => detailRapat(user, id));
  if (!r.ok) return <AccessDenied what="rincian rapat ini" backHref="/pengurus/rapat" />;
  const { rapat, peserta, izin, risalah, jumlahTugas, pembuatNama } = r.data;
  const rk = rapat.rekap;
  const terjadwal = rapat.status === "terjadwal";

  const tiles = [
    { label: "Hadir", nilai: rk.hadir },
    { label: "Terlambat", nilai: rk.terlambat },
    { label: "Izin", nilai: rk.izin },
    { label: "Sakit", nilai: rk.sakit },
    { label: "Alpa", nilai: rk.alpa },
    { label: "Belum presensi", nilai: rk.belumPresensi },
  ];

  return (
    <>
      <PageHeader
        title={rapat.judul}
        description={`${LABEL_JENIS_RAPAT[rapat.jenisRapat]} · ${tanggalWIB(rapat.mulai)}, ${rentangJamWIB(rapat.mulai, rapat.selesai)}`}
        breadcrumbs={crumbsFor("pengurus", "/pengurus/rapat", [{ title: rapat.judul }])}
        actions={
          <div className="flex flex-wrap items-center justify-end gap-2">
            {rapat.bolehSesi && terjadwal ? (
              <Button asChild variant="accent">
                <Link href={`/pengurus/rapat/${rapat.id}/sesi`}>
                  <QrCode data-icon="inline-start" aria-hidden="true" />
                  {rapat.sesi === "terbuka" ? "Layar QR presensi" : "Buka sesi presensi"}
                </Link>
              </Button>
            ) : null}
            {rapat.bolehKelola ? (
              <Button asChild variant="outline">
                <Link href={`/pengurus/rapat/${rapat.id}/risalah`}>
                  <FileText data-icon="inline-start" aria-hidden="true" />
                  Risalah
                </Link>
              </Button>
            ) : null}
            {rapat.bolehKelola && terjadwal && rapat.sesi !== "terbuka" ? (
              <Button asChild variant="outline">
                <Link href={`/pengurus/rapat/${rapat.id}/ubah`}>
                  <Pencil data-icon="inline-start" aria-hidden="true" />
                  Ubah
                </Link>
              </Button>
            ) : null}
            {rapat.bolehKelola && terjadwal ? <BatalkanRapatDialog id={rapat.id} judul={rapat.judul} /> : null}
          </div>
        }
      />

      {sp.baru || sp.disimpan ? (
        <Alert className="mb-6">
          <CircleCheck aria-hidden="true" />
          <AlertDescription>{sp.baru ? `Rapat dijadwalkan. ${rapat.jumlahPeserta} peserta wajib sudah diundang.` : "Perubahan rapat disimpan dan peserta diberi tahu."}</AlertDescription>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Rincian</CardTitle>
            <CardDescription className="flex flex-wrap items-center gap-2">
              <StatusBadge domain="rapat" status={rapat.status} />
              {rapat.sesi === "terbuka" ? <span className="text-xs font-semibold text-success-text">Sesi presensi terbuka</span> : null}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <dl className="flex flex-col divide-y divide-border">
              <Baris label="Waktu">
                <span className="nums">
                  {tanggalWIB(rapat.mulai)}
                  <br />
                  {rentangJamWIB(rapat.mulai, rapat.selesai)}
                </span>
              </Baris>
              <Baris label="Tempat">
                <span className="flex flex-col gap-1">
                  {rapat.lokasi ? (
                    <span className="inline-flex items-start gap-1.5">
                      <MapPin className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
                      {rapat.lokasi}
                    </span>
                  ) : null}
                  {rapat.tautan ? (
                    <a href={rapat.tautan} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 text-primary underline-offset-4 hover:underline">
                      <ExternalLink className="size-4 shrink-0" aria-hidden="true" />
                      Tautan rapat daring
                    </a>
                  ) : null}
                </span>
              </Baris>
              <Baris label="Bidang">{rapat.bidangNama ?? "Seluruh organisasi"}</Baris>
              <Baris label="Peserta wajib">
                <span className="nums">{rapat.jumlahPeserta} orang</span>
              </Baris>
              <Baris label="Dijadwalkan">{pembuatNama ?? "—"}</Baris>
              <Baris label="Risalah">
                <span className="flex flex-col gap-1">
                  {risalah ? (risalah.diterbitkan ? `Terbit (versi ${risalah.versi})` : "Draf") : "Belum ada"}
                  {risalah?.lampiran ? <TautanNotulensi rapatId={rapat.id} nama={risalah.lampiran.nama} ukuran={risalah.lampiran.ukuran} /> : null}
                </span>
              </Baris>
              <Baris label="Tugas">
                <span className="nums">{jumlahTugas} tindak lanjut</span>
              </Baris>
            </dl>
            <div className="mt-4 rounded-lg bg-muted px-3 py-2.5">
              <p className="text-xs font-semibold text-label">Agenda</p>
              <p className="mt-1 text-sm whitespace-pre-line text-foreground">{rapat.agenda ?? "—"}</p>
            </div>
          </CardContent>
        </Card>

        <div className="flex min-w-0 flex-col gap-6">
          <section aria-labelledby="judul-rekap" className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 id="judul-rekap" className="text-base font-semibold text-foreground">
                Rekap kehadiran
              </h2>
              {rapat.wajibKuorum ? (
                rk.kuorumTercapai ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-success-subtle px-3 py-1 text-sm font-semibold text-success-text">
                    <CircleCheck className="size-4" aria-hidden="true" />
                    Kuorum tercapai
                  </span>
                ) : (
                  <span className="text-sm text-muted-foreground">Kuorum belum tercapai</span>
                )
              ) : (
                <span className="text-sm text-muted-foreground">Tidak mensyaratkan kuorum</span>
              )}
            </div>
            <dl className="grid grid-cols-3 gap-3 sm:grid-cols-6">
              {tiles.map((t) => (
                <div key={t.label} className="flex flex-col gap-0.5 rounded-xl bg-card p-3 ring-1 ring-foreground/10">
                  <dt className="text-xs text-muted-foreground">{t.label}</dt>
                  <dd className="nums text-2xl font-semibold text-foreground">{t.nilai}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section aria-labelledby="judul-peserta" className="flex flex-col gap-3">
            <h2 id="judul-peserta" className="text-base font-semibold text-foreground">
              Peserta wajib
            </h2>
            {peserta.length === 0 ? (
              <EmptyState title="Belum ada peserta wajib" description="Peserta wajib terisi otomatis saat rapat dibuat." />
            ) : (
              <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
                <Table>
                  <TableCaption className="sr-only">Status presensi peserta wajib</TableCaption>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead scope="col">Nama</TableHead>
                      <TableHead scope="col" className="hidden sm:table-cell">
                        Bidang
                      </TableHead>
                      <TableHead scope="col">Status</TableHead>
                      <TableHead scope="col" className="hidden sm:table-cell">
                        Waktu
                      </TableHead>
                      {rapat.bolehSesi && rapat.status !== "dibatalkan" ? (
                        <TableHead scope="col">
                          <span className="sr-only">Aksi</span>
                        </TableHead>
                      ) : null}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {peserta.map((p) => (
                      <TableRow key={p.anggotaId}>
                        <TableCell className="whitespace-normal">
                          <div className="flex flex-col">
                            <span className="font-medium text-foreground">{p.nama}</span>
                            {p.dikoreksi ? <span className="text-xs text-muted-foreground">Dikoreksi: {p.alasanKoreksi}</span> : null}
                          </div>
                        </TableCell>
                        <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">{p.bidangNama ?? "—"}</TableCell>
                        <TableCell>{p.status ? <StatusBadge domain="presensi" status={p.status} /> : <span className="text-sm text-muted-foreground">Belum presensi</span>}</TableCell>
                        <TableCell className="nums hidden text-sm text-muted-foreground sm:table-cell">{p.waktuPresensi ? rentangJamWIB(p.waktuPresensi, null) : "—"}</TableCell>
                        {rapat.bolehSesi && rapat.status !== "dibatalkan" ? (
                          <TableCell className="text-right">
                            <KoreksiPresensiDialog rapatId={rapat.id} anggotaId={p.anggotaId} nama={p.nama} statusSaatIni={p.status} />
                          </TableCell>
                        ) : null}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </section>

          {izin.length > 0 ? (
            <section aria-labelledby="judul-izin" className="flex flex-col gap-3">
              <h2 id="judul-izin" className="text-base font-semibold text-foreground">
                Pengajuan izin
              </h2>
              <ul className="flex flex-col divide-y divide-border rounded-xl bg-card ring-1 ring-foreground/10">
                {izin.map((i) => (
                  <li key={i.id} className="flex flex-col gap-2 p-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex min-w-0 flex-col gap-1">
                      <p className="text-sm font-semibold text-foreground">
                        {i.anggotaNama} <span className="font-normal text-muted-foreground">· {i.jenis}</span>
                      </p>
                      <p className="text-sm text-label">{i.alasan}</p>
                      {i.alasanTolak ? <p className="text-xs text-danger-text">Ditolak: {i.alasanTolak}</p> : null}
                      <StatusBadge domain="izin" status={i.status} />
                    </div>
                    {rapat.bolehSesi && (i.status === "Menunggu" || i.status === "Terlambat_diajukan") ? <KeputusanIzin izinId={i.id} nama={i.anggotaNama} /> : null}
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
    </>
  );
}
