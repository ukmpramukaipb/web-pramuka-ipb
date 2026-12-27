import { Banknote, FileClock } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BerandaPengurus } from "@/components/beranda/BerandaPengurus";
import { BidangKartu } from "@/components/dasbor/BidangKartu";
import { Bagian } from "@/components/dasbor/Bagian";
import { KegiatanPanel } from "@/components/dasbor/KegiatanPanel";
import { PerluKeputusan } from "@/components/dasbor/PerluKeputusan";
import { SaldoKas } from "@/components/dasbor/SaldoKas";
import { fmtMendatang } from "@/components/dasbor/waktu";
import { DaftarTidakAktif } from "@/components/pembinaan/DaftarTidakAktif";
import { keTampilanTidakAktif } from "@/components/pembinaan/siapkan";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatCard } from "@/components/patterns/StatCard";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/lib/authz/can";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtRupiah, fmtTanggal } from "@/lib/format";
import { dasborKetua } from "@/lib/services/dasbor";
import { muatHalaman } from "@/lib/services/guard-page";

export async function generateMetadata(): Promise<Metadata> {
  const user = await requirePortalUser("pengurus");
  return { title: can(user, "dasbor.ketua") ? "Dasbor Ketua" : "Beranda" };
}

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  // Peran selain Ketua_DR: Beranda Pengurus berisi pekerjaan yang menunggu dan jalan pintas per Peran.
  if (!can(user, "dasbor.ketua")) return <BerandaPengurus user={user} />;
  const r = await muatHalaman(() => dasborKetua(user));
  if (!r.ok) return <AccessDenied what="dasbor Ketua" />;
  const d = r.data;
  const pengajuan = d.keuangan.pengajuanMenunggu;
  const hariIni = fmtTanggal(d.diperbarui.toISOString().slice(0, 10));

  return (
    <>
      <PageHeader
        title="Dasbor Ketua"
        description={`Pantauan seluruh bidang${d.periode ? ` Periode ${d.periode}` : ""} per ${hariIni}. Angka dihitung langsung dari rapat, tugas, kegiatan, dan buku kas.`}
      />
      <div className="flex flex-col gap-10">
        <Bagian id="judul-keputusan" judul="Perlu keputusan dan perhatian">
          <PerluKeputusan
            pengajuan={{ jumlah: pengajuan.length, total: d.keuangan.totalPengajuanMenunggu }}
            lpj={{ jumlah: d.lpjTerlambat.length, tertuaHari: d.lpjTerlambat[0]?.hariTerlambat ?? null }}
            melebihi={{ jumlah: d.keuangan.melebihiAnggaran.length, nama: d.keuangan.melebihiAnggaran.map((k) => k.nama).join(", ") || null }}
          />
        </Bagian>

        <section aria-label="Ringkasan racana" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <StatCard label="Anggota aktif" value={String(d.ringkas.anggotaAktif)} hint={`${d.ringkas.tidakAktif} ditandai tidak aktif`} />
          <StatCard label="Kehadiran rapat" value={d.ringkas.kehadiranPersen === null ? undefined : String(d.ringkas.kehadiranPersen)} unit="%" hint={`${d.ringkas.jendelaHari} hari terakhir`} emptyText="Belum ada rapat" />
          <StatCard label="Rata-rata skor keaktifan" value={d.ringkas.rataSkor === null ? undefined : String(d.ringkas.rataSkor)} unit="/ 100" hint={`${d.ringkas.tugasTerlambat} tugas terlambat`} />
          <StatCard label="Saldo seluruh kas" value={fmtRupiah(d.ringkas.saldoTotal)} hint={`${d.keuangan.bukuKas.length} buku kas`} />
        </section>

        <Bagian id="judul-bidang" judul="Kinerja per bidang" keterangan={`Kehadiran dihitung dari Peserta Wajib rapat selesai dalam ${d.ringkas.jendelaHari} hari terakhir.`} lihat={{ href: "/pengurus/kinerja", label: "Peringkat keaktifan" }}>
          {d.kartu.length === 0 ? (
            <EmptyState title="Belum ada bidang pada periode aktif" description="Admin Sistem menambahkan bidang pada menu Admin Sistem." />
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {d.kartu.map((b) => (
                <li key={b.id}>
                  <BidangKartu b={b} jendelaHari={d.ringkas.jendelaHari} />
                </li>
              ))}
            </ul>
          )}
        </Bagian>

        <div className="grid gap-10 xl:grid-cols-[minmax(0,3fr)_minmax(0,2fr)] xl:gap-8">
          <Bagian id="judul-tidak-aktif" judul="Anggota tidak aktif" keterangan="Bersama tindak lanjut pembinaan terakhir. Pilih beberapa anggota untuk kirim pesan sekaligus." lihat={{ href: "/pengurus/kinerja/pembinaan", label: "Tindak lanjut pembinaan" }}>
            <DaftarTidakAktif baris={keTampilanTidakAktif(d.tidakAktif)} ambang={d.ambang} bolehPesan detailHref="/pengurus/anggota" pembinaanHref="/pengurus/kinerja/pembinaan?anggota={id}" />
          </Bagian>
          <Bagian id="judul-kegiatan" judul="Kegiatan" lihat={{ href: "/pengurus/program/kegiatan", label: "Linimasa kegiatan" }}>
            <Card>
              <CardContent>
                <KegiatanPanel berlangsung={d.kegiatan.berlangsung} akanDatang={d.kegiatan.akanDatang} />
              </CardContent>
            </Card>
          </Bagian>
        </div>

        <Bagian id="judul-keuangan" judul="Keuangan dan pertanggungjawaban" lihat={{ href: "/pengurus/keuangan", label: "Buka keuangan" }}>
          <div className="grid gap-3 lg:grid-cols-3">
            <SaldoKas bukuKas={d.keuangan.bukuKas} />
            <Card className="h-full">
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-2">
                  Pengajuan dana menunggu
                  <Badge variant={pengajuan.length ? "accent" : "neutral"}>{pengajuan.length}</Badge>
                </CardTitle>
                <CardDescription>Menunggu persetujuan Bendahara dan Ketua DR.</CardDescription>
              </CardHeader>
              <CardContent>
                {pengajuan.length === 0 ? (
                  <EmptyState icon={Banknote} title="Tidak ada pengajuan" description="Semua pengajuan dana sudah diputuskan." className="py-4" />
                ) : (
                  <ul className="flex flex-col divide-y divide-border">
                    {pengajuan.map((p) => (
                      <li key={p.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-baseline justify-between gap-2">
                          <span className="font-semibold text-foreground">{p.kegiatanNama ?? "Tanpa kegiatan"}</span>
                          <span className="nums text-sm font-semibold text-foreground">{fmtRupiah(p.total)}</span>
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {p.pengaju} · dibutuhkan {fmtMendatang(p.tanggalDibutuhkan)}
                          {p.disetujuiBendahara ? ` · disetujui Bendahara` : ""}
                        </p>
                        {p.melebihiAnggaran ? <Badge variant="danger">Melebihi anggaran</Badge> : null}
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
            <Card className="h-full">
              <CardHeader>
                <CardTitle className="flex items-center justify-between gap-2">
                  LPJ lewat tenggat
                  <Badge variant={d.lpjTerlambat.length ? "danger" : "neutral"}>{d.lpjTerlambat.length}</Badge>
                </CardTitle>
                <CardDescription>Beserta penanggung jawabnya.</CardDescription>
              </CardHeader>
              <CardContent>
                {d.lpjTerlambat.length === 0 ? (
                  <EmptyState icon={FileClock} title="Tidak ada LPJ terlambat" description="Seluruh LPJ kegiatan dan delegasi masih sesuai tenggat." className="py-4" />
                ) : (
                  <ul className="flex flex-col divide-y divide-border">
                    {d.lpjTerlambat.map((l) => (
                      <li key={l.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                        <span className="font-semibold text-foreground">{l.judul.replace(/^Unggah /, "")}</span>
                        <p className="text-xs text-muted-foreground">
                          <Link href="/pengurus/program/tugas" className="text-primary underline-offset-4 hover:underline">
                            {l.penanggungJawab}
                          </Link>
                          <span className="nums"> · terlambat {l.hariTerlambat} hari</span>
                        </p>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </div>
        </Bagian>
      </div>
    </>
  );
}
