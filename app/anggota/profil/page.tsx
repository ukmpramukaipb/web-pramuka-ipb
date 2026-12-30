import { ClipboardCheck, Download, UserRoundX } from "lucide-react";
import type { Metadata } from "next";
import { DataDiriForm } from "@/components/anggota/DataDiriForm";
import { DaftarUlangButton } from "@/components/anggota/DetailActions";
import { JenjangRail } from "@/components/anggota/JenjangRail";
import { KelengkapanDataDiri } from "@/components/anggota/KelengkapanDataDiri";
import { PreferensiForm } from "@/components/anggota/PreferensiForm";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { LABEL_JENJANG } from "@/lib/domain/jenjang";
import { fmtWaktu, LABEL_RACANA } from "@/lib/format";
import { profilSaya } from "@/lib/services/anggota";
import { preferensiSaya } from "@/lib/services/notifikasi";
import { hariIni } from "@/lib/services/organisasi/types";

export const metadata: Metadata = { title: "Profil & Notifikasi" };

const LABEL_STATUS = { pendaftar: "Pendaftar", aktif: "Aktif", nonaktif: "Nonaktif", alumni: "Alumni" } as const;

function Baris({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-[minmax(0,8rem)_minmax(0,1fr)] gap-3 py-2">
      <dt className="text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 text-sm font-medium break-words text-foreground">{children}</dd>
    </div>
  );
}

export default async function Page() {
  const user = await requirePortalUser("anggota");
  const [profil, pref] = await Promise.all([profilSaya(user), preferensiSaya(user)]);
  const a = profil?.anggota;
  const k = profil?.kelengkapan;
  const periode = profil?.periodeAktif ?? null;
  const perluDaftarUlang = a && periode && (a.status === "aktif" || a.status === "nonaktif") && !a.sudahDaftarUlang;
  const lengkap = k ? k.terisi === k.total : false;

  return (
    <>
      <PageHeader title="Profil & notifikasi" description="Data diri Anda di buku induk, pengaturan email notifikasi, dan unduhan data pribadi." breadcrumbs={crumbsFor("anggota", "/anggota/profil")} />

      {perluDaftarUlang ? (
        <Alert className="mb-6">
          <ClipboardCheck aria-hidden="true" />
          <AlertTitle>Daftar ulang Periode {periode.nama} sudah dibuka</AlertTitle>
          <AlertDescription>Pastikan data diri di bawah benar, lalu konfirmasi keikutsertaan Anda pada Periode ini.</AlertDescription>
          <AlertAction>
            <DaftarUlangButton anggotaId={a.id} periode={periode.nama} label="Daftar ulang sekarang" size="default" />
          </AlertAction>
        </Alert>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>{a?.nama ?? user.nama}</CardTitle>
              <CardDescription className="break-all">{user.email}</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-5">
              {a ? (
                <>
                  <div className="flex flex-wrap gap-2">
                    <StatusBadge domain="jenjang" status={a.jenjang} />
                    <StatusBadge domain="anggota" status={a.status} />
                    {periode && (a.status === "aktif" || a.status === "nonaktif") ? <StatusBadge domain="daftar_ulang" status={a.sudahDaftarUlang ? "sudah" : "belum"} /> : null}
                  </div>
                  <JenjangRail jenjang={a.jenjang} tanggal={{ tamu: a.tglPelantikanTamu, calon_pandega: a.tglPelantikanCalon, pandega: a.tglPelantikanPandega }} />
                  <dl className="flex flex-col divide-y divide-border">
                    <Baris label="Jenis kelamin">{a.jenisKelamin === "L" ? "Laki-laki" : "Perempuan"}</Baris>
                    <Baris label="Racana">{LABEL_RACANA[a.racana]}</Baris>
                    <Baris label="Jenjang">{LABEL_JENJANG[a.jenjang]}</Baris>
                    <Baris label="Status">{LABEL_STATUS[a.status]}</Baris>
                    <Baris label="Bidang">{a.bidangNama ?? "Belum berbidang"}</Baris>
                  </dl>
                  <p className="text-xs text-pretty text-muted-foreground">
                    Nama, email masuk, jenis kelamin, racana, jenjang, status, dan Bidang diurus Sekretaris di buku induk. Hubungi Sekretaris bila ada yang keliru.
                  </p>
                </>
              ) : (
                <EmptyState icon={UserRoundX} title="Profil Anggota belum tertaut" description="Akun ini belum terhubung ke data buku induk. Hubungi Sekretaris." />
              )}
            </CardContent>
          </Card>

          {a && k ? (
            <Card id="data-diri" className="scroll-mt-24">
              <CardHeader>
                <CardTitle>{lengkap ? "Data diri" : "Lengkapi data diri"}</CardTitle>
                <CardDescription className="text-pretty">
                  Dipakai pengurus untuk administrasi, surat-menyurat, dan keadaan darurat saat kegiatan. Data ini hanya terlihat oleh Anda dan pengurus yang berwenang, tidak pernah tampil di situs
                  publik.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-6">
                <KelengkapanDataDiri k={k} />
                <DataDiriForm
                  terbukaAwal={!lengkap}
                  hariIni={hariIni()}
                  nilai={{
                    nim: a.nim,
                    fakultas: a.fakultas,
                    angkatan: a.angkatan,
                    kontak: a.kontak,
                    tempatLahir: a.tempatLahir ?? null,
                    tanggalLahir: a.tanggalLahir ?? null,
                    agama: a.agama ?? null,
                    alamatDomisili: a.alamatDomisili ?? null,
                    kontakDaruratNama: a.kontakDaruratNama ?? null,
                    kontakDaruratHubungan: a.kontakDaruratHubungan ?? null,
                    kontakDaruratTelepon: a.kontakDaruratTelepon ?? null,
                    golonganDarah: a.golonganDarah ?? null,
                    catatanKesehatan: a.catatanKesehatan ?? null,
                  }}
                />
                {a.dataDiriDiperbaruiPada ? <p className="nums text-xs text-muted-foreground">Terakhir diperbarui {fmtWaktu(a.dataDiriDiperbaruiPada)} WIB.</p> : null}
              </CardContent>
            </Card>
          ) : null}
        </div>

        <div className="flex min-w-0 flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Unduh data pribadi</CardTitle>
              <CardDescription>Berkas JSON berisi profil dan data diri, riwayat jenjang, SKU/SKK, riwayat presensi, Skor Keaktifan, dan riwayat iuran Anda. Setiap unduhan dicatat di Log Audit.</CardDescription>
            </CardHeader>
            <CardFooter>
              {a ? (
                <Button asChild variant="outline">
                  <a href="/api/export/data-pribadi" download>
                    <Download data-icon="inline-start" aria-hidden="true" />
                    Unduh data saya
                  </a>
                </Button>
              ) : (
                <Button variant="outline" disabled>
                  <Download data-icon="inline-start" aria-hidden="true" />
                  Unduh data saya
                </Button>
              )}
            </CardFooter>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Notifikasi email</CardTitle>
              <CardDescription>Notifikasi selalu tampil di lonceng aplikasi. Aktifkan kategori yang juga ingin Anda terima lewat email {user.email}.</CardDescription>
            </CardHeader>
            <CardContent>
              <PreferensiForm nilai={pref} />
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
