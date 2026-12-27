import { Megaphone } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Bagian } from "@/components/dasbor/Bagian";
import { JenjangBar } from "@/components/dasbor/JenjangBar";
import { ProgresBidangDaftar } from "@/components/dasbor/ProgresBidangDaftar";
import { SaldoKas } from "@/components/dasbor/SaldoKas";
import { fmtRelatif } from "@/components/dasbor/waktu";
import { CashflowChart } from "@/components/charts/lazy";
import { TrenKehadiranChart } from "@/components/charts/lazy";
import { fmtRentangTanggal } from "@/components/kegiatan/waktu";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatCard } from "@/components/patterns/StatCard";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtTanggal } from "@/lib/format";
import { dasborPembina } from "@/lib/services/dasbor";
import { muatHalaman } from "@/lib/services/guard-page";

export const metadata: Metadata = { title: "Dasbor Pemantauan" };

export default async function Page() {
  const user = await requirePortalUser("pembina");
  const r = await muatHalaman(() => dasborPembina(user));
  if (!r.ok) return <AccessDenied what="dasbor pemantauan" backHref="/pembina" />;
  const d = r.data;

  return (
    <>
      <PageHeader
        title="Dasbor Pemantauan"
        description={`Kondisi racana${d.periode ? ` Periode ${d.periode}` : ""} per ${fmtTanggal(d.diperbarui.toISOString().slice(0, 10))}, tanpa perlu hadir di setiap rapat.`}
      />
      <div className="flex flex-col gap-10">
        <section aria-label="Ringkasan racana" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Anggota aktif dan nonaktif" value={String(d.totalAnggota)} hint="Tamu Racana hingga Pandega" />
          <Link href="/pembina/tidak-aktif" className="rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <StatCard className="h-full transition-colors hover:bg-surface-2" label="Anggota tidak aktif" value={String(d.tidakAktif)} hint={d.mendekatiSetahun ? `${d.mendekatiSetahun} mendekati batas 1 tahun` : `Ambang skor ${d.ambang}`} />
          </Link>
          <StatCard label="Rata-rata skor keaktifan" value={d.rataSkor === null ? undefined : String(d.rataSkor)} unit="/ 100" hint="Anggota aktif" />
          <Link href="/pembina/persetujuan" className="rounded-xl focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
            <StatCard className="h-full transition-colors hover:bg-surface-2" label="Persetujuan menunggu" value={String(d.persetujuanMenunggu)} hint={d.persetujuanMenunggu ? "Menunggu keputusan Anda" : "Tidak ada pengajuan baru"} />
          </Link>
        </section>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <Bagian id="judul-tren" judul="Tren kehadiran rapat" keterangan="Persentase Peserta Wajib yang Hadir atau Terlambat, enam bulan terakhir.">
            <Card>
              <CardContent>
                <TrenKehadiranChart data={d.tren} />
              </CardContent>
            </Card>
          </Bagian>
          <Bagian id="judul-jenjang" judul="Anggota per jenjang">
            <Card className="h-full justify-center">
              <CardContent>
                <JenjangBar per={d.jenjang} />
              </CardContent>
            </Card>
          </Bagian>
        </div>

        <Bagian id="judul-kegiatan" judul="Kegiatan berlangsung" keterangan="Ketua Reka Kerja, kehadiran pada rapat terakhir, dan laporan perkembangan terbaru." lihat={{ href: "/pembina/kegiatan", label: "Semua laporan" }}>
          {d.kegiatan.length === 0 ? (
            <EmptyState icon={Megaphone} title="Tidak ada kegiatan berlangsung" description="Kegiatan yang berstatus Berlangsung beserta laporannya akan tampil di sini." />
          ) : (
            <ul className="grid gap-3 lg:grid-cols-2">
              {d.kegiatan.map((k) => (
                <li key={k.id}>
                  <Card className="h-full">
                    <CardHeader>
                      <CardTitle>{k.nama}</CardTitle>
                      <CardDescription className="nums">
                        {fmtRentangTanggal(k.mulai, k.selesai)} · {k.lokasi ?? "Lokasi menyusul"}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-3">
                      <dl className="grid grid-cols-2 gap-3">
                        <div className="flex flex-col gap-0.5">
                          <dt className="text-xs text-muted-foreground">Ketua Reka Kerja</dt>
                          <dd className="text-sm font-semibold text-foreground">{k.ketuaNama ?? "—"}</dd>
                        </div>
                        <div className="flex flex-col gap-0.5">
                          <dt className="text-xs text-muted-foreground">Peserta hadir</dt>
                          <dd className="nums text-sm font-semibold text-foreground">
                            {k.hadir ? `${k.hadir.hadir} dari ${k.hadir.wajib}` : `${k.jumlahReka} anggota Reka`}
                            <span className="ml-1 text-xs font-normal text-muted-foreground">{k.hadir ? "rapat terakhir" : "terdaftar"}</span>
                          </dd>
                        </div>
                      </dl>
                      {k.laporanTerbaru ? (
                        <figure className="flex flex-col gap-1 rounded-lg bg-surface-2 p-3">
                          <blockquote className="line-clamp-4 text-sm text-label">{k.laporanTerbaru.teks}</blockquote>
                          <figcaption className="text-xs text-muted-foreground">
                            Laporan {fmtRelatif(k.laporanTerbaru.waktu)}
                            {k.laporanTerbaru.oleh ? ` · ${k.laporanTerbaru.oleh}` : ""}
                          </figcaption>
                        </figure>
                      ) : (
                        <p className="text-sm text-muted-foreground">Belum ada laporan perkembangan.</p>
                      )}
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </Bagian>

        <div className="grid gap-10 xl:grid-cols-2 xl:gap-6">
          <Bagian id="judul-proker" judul="Progres program kerja per bidang" lihat={{ href: "/pembina/program", label: "Rincian" }}>
            <Card>
              <CardContent>
                <ProgresBidangDaftar progres={d.progres} />
              </CardContent>
            </Card>
          </Bagian>
          <Bagian id="judul-keuangan" judul="Ringkasan keuangan" keterangan="Hanya baca. Cashflow enam bulan terakhir." lihat={{ href: "/pembina/keuangan", label: "Rincian" }}>
            <div className="grid gap-3">
              <SaldoKas bukuKas={d.keuangan.bukuKas} judul="Saldo buku kas" keterangan="Seluruh buku kas per hari ini." />
              <Card>
                <CardContent>
                  <CashflowChart data={d.keuangan.cashflow} />
                </CardContent>
              </Card>
            </div>
          </Bagian>
        </div>
      </div>
    </>
  );
}
