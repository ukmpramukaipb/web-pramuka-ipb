import { Hourglass, QrCode, ReceiptText } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BuatTagihanDialog, HapusQrisDialog, QrisFormDialog, VerifikasiKlaimAksi } from "@/components/keuangan/TagihanAksi";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatCard } from "@/components/patterns/StatCard";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtRupiah, fmtTanggal, fmtWaktu } from "@/lib/format";
import { muatHalaman } from "@/lib/services/guard-page";
import { halamanTagihan } from "@/lib/services/keuangan/tagihan";

export const metadata: Metadata = { title: "Tagihan" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => halamanTagihan(user));
  if (!r.ok) return <AccessDenied what="tagihan anggota" />;
  const d = r.data;

  return (
    <>
      <PageHeader
        title="Tagihan"
        description="Tagihan sekali bayar untuk anggota, misalnya kaos atau biaya kegiatan. Anggota membayar lewat satu QRIS, lalu Anda memverifikasi setiap klaim pembayaran."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/keuangan/tagihan")}
        actions={d.bolehKelola ? <BuatTagihanDialog bukuKas={d.bukuKas} opsiAnggota={d.opsiAnggota} hari={d.hari} /> : undefined}
      />
      <div className="flex flex-col gap-6">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Tagihan terbuka" value={String(d.ringkas.terbuka)} hint="Masih menerima pembayaran" />
          <StatCard label="Menunggu verifikasi" value={`${d.ringkas.menunggu} klaim`} hint="Perlu Anda periksa" />
          <StatCard label="Terkumpul" value={fmtRupiah(d.ringkas.terkumpul)} hint="Semua tagihan" />
          <StatCard label="Belum terbayar" value={fmtRupiah(d.ringkas.sisa)} hint="Tagihan terbuka" />
        </div>

        <Card>
          <CardHeader>
            <CardTitle>QRIS pembayaran</CardTitle>
            <CardDescription>Satu QRIS statis untuk semua tagihan dan iuran. Anggota melihatnya di halaman Tagihan Saya dan Iuran Saya.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
            {d.qris ? (
              <a href={d.qris.src} target="_blank" rel="noopener noreferrer" className="shrink-0 self-start rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none" aria-label="Buka gambar QRIS ukuran penuh">
                {/* eslint-disable-next-line @next/next/no-img-element -- gambar privat lewat rute API berotorisasi */}
                <img src={d.qris.src} alt="Pratinjau QRIS pembayaran" width={128} height={128} className="size-32 rounded-xl bg-white object-contain p-1 ring-1 ring-foreground/10" />
              </a>
            ) : (
              <div className="flex size-32 shrink-0 items-center justify-center rounded-xl border border-dashed border-border" aria-hidden="true">
                <QrCode className="size-10 text-muted-foreground" />
              </div>
            )}
            <div className="flex min-w-0 flex-1 flex-col gap-1">
              {d.qris ? (
                <>
                  <p className="font-semibold break-words text-foreground">{d.qris.namaPenerima ?? "Tanpa nama penerima"}</p>
                  {d.qris.catatan ? <p className="text-sm break-words text-label">{d.qris.catatan}</p> : null}
                  <p className="nums text-xs text-muted-foreground">Diperbarui {fmtWaktu(d.qris.diubahPada)} WIB</p>
                </>
              ) : (
                <p className="text-sm text-label">Belum ada QRIS. Pasang QRIS agar anggota bisa membayar tagihan dan iuran tanpa bertanya nomor rekening.</p>
              )}
            </div>
            {d.bolehKelola ? (
              <div className="flex flex-wrap gap-2">
                <QrisFormDialog qris={d.qris} />
                {d.qris ? <HapusQrisDialog /> : null}
              </div>
            ) : null}
          </CardContent>
        </Card>

        <section id="menunggu" aria-labelledby="judul-menunggu" className="flex scroll-mt-20 flex-col gap-3">
          <h2 id="judul-menunggu" className="text-lg font-semibold text-foreground">
            Menunggu verifikasi
          </h2>
          {d.antrean.length === 0 ? (
            <EmptyState icon={Hourglass} title="Tidak ada klaim yang menunggu" description="Klaim Saya sudah bayar dari anggota akan muncul di sini, dan Anda mendapat notifikasi." />
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-xl bg-card ring-1 ring-foreground/10" aria-label="Klaim yang menunggu verifikasi">
              {d.antrean.map((k) => (
                <li key={k.id} className="flex flex-col gap-2 p-4 md:flex-row md:items-center md:justify-between">
                  <div className="flex min-w-0 flex-col gap-0.5">
                    <span className="font-semibold break-words text-foreground">{k.nama}</span>
                    <Link href={`/pengurus/keuangan/tagihan/${k.tagihanId}`} className="text-sm break-words text-primary underline-offset-4 hover:underline">
                      {k.judulTagihan}
                    </Link>
                    <span className="nums text-xs text-muted-foreground">
                      {fmtRupiah(k.nominal)}
                      {k.klaimPada ? ` · diklaim ${fmtWaktu(k.klaimPada)} WIB` : ""}
                      {k.adaBukti ? " · ada bukti" : " · tanpa bukti"}
                    </span>
                    {k.catatanAnggota ? <span className="text-sm break-words text-label">“{k.catatanAnggota}”</span> : null}
                  </div>
                  {d.bolehKelola ? <VerifikasiKlaimAksi id={k.id} nama={k.nama} judul={k.judulTagihan} nominal={k.nominal} bukuKasId={k.bukuKasId} bukuKas={d.bukuKas} adaBukti={k.adaBukti} /> : null}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="judul-daftar" className="flex flex-col gap-3">
          <h2 id="judul-daftar" className="text-lg font-semibold text-foreground">
            Daftar tagihan
          </h2>
          {d.items.length === 0 ? (
            <EmptyState icon={ReceiptText} title="Belum ada tagihan" description="Buat tagihan untuk semua anggota aktif, satu jenjang, atau anggota pilihan. Mereka langsung mendapat notifikasi." />
          ) : (
            <ul className="grid gap-4 lg:grid-cols-2" aria-label="Daftar tagihan">
              {d.items.map((t) => (
                <li key={t.id}>
                  <Card className="h-full">
                    <CardHeader className="gap-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <CardTitle className="min-w-0 break-words">
                          <Link href={`/pengurus/keuangan/tagihan/${t.id}`} className="underline-offset-4 hover:underline">
                            {t.judul}
                          </Link>
                        </CardTitle>
                        <div className="flex flex-wrap gap-1.5">
                          {t.ditutup ? <Badge variant="neutral">Ditutup</Badge> : <Badge variant="info">Terbuka</Badge>}
                          {t.lewatTenggat ? <Badge variant="danger">Lewat tenggat</Badge> : null}
                        </div>
                      </div>
                      <CardDescription>
                        <span className="nums">{fmtRupiah(t.nominal)}</span> per anggota · bayar paling lambat <span className="nums">{fmtTanggal(t.tenggat, "pendek")}</span> · {t.sasaranLabel}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-3">
                      <div className="flex flex-col gap-1.5">
                        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                          <span className="text-label">
                            <span className="nums font-semibold text-foreground">{t.ringkas.lunas + t.ringkas.dibebaskan}</span> dari <span className="nums">{t.ringkas.sasaran}</span> selesai
                          </span>
                          <span className="nums font-semibold text-success-text">{fmtRupiah(t.ringkas.terkumpul)}</span>
                        </div>
                        <Progress value={t.ringkas.persen} aria-label={`${t.ringkas.persen}% selesai`} className="h-2" />
                      </div>
                      <p className="nums text-xs text-muted-foreground">
                        Lunas {t.ringkas.lunas} · Menunggu {t.ringkas.menunggu} · Belum {t.ringkas.belum}
                        {t.ringkas.dibebaskan > 0 ? ` · Dibebaskan ${t.ringkas.dibebaskan}` : ""}
                      </p>
                      <Button asChild variant="outline" className="self-start">
                        <Link href={`/pengurus/keuangan/tagihan/${t.id}`}>Buka rincian</Link>
                      </Button>
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
