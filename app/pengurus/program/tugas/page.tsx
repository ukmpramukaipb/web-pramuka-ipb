import { ClipboardList } from "lucide-react";
import type { Metadata } from "next";
import { fmtRataKualitas } from "@/components/kegiatan/waktu";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { NilaiDialog, TugasFormDialog, VerifikasiDialog } from "@/components/tugas/TugasAksi";
import { NilaiKualitas, SisaWaktuBadge } from "@/components/tugas/TugasKartu";
import { fmtTenggat } from "@/components/kegiatan/waktu";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { daftarTugas } from "@/lib/services/tugas";

export const metadata: Metadata = { title: "Tugas" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const now = new Date();
  const r = await muatHalaman(() => daftarTugas(user, now));
  if (!r.ok) return <AccessDenied what="tugas" />;
  const d = r.data;
  const opsi = { anggota: d.anggota, bidangBoleh: d.bidangBoleh, kegiatanBoleh: d.kegiatanBoleh };
  const menunggu = d.items.filter((t) => t.status === "Selesai_menunggu_verifikasi").length;

  return (
    <>
      <PageHeader
        title="Tugas"
        description="Penugasan kepada Anggota, verifikasi hasil, dan penilaian kualitas 1–5. Tugas yang melewati tenggat otomatis ditandai terlambat setiap hari."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/program/tugas")}
        actions={d.bolehBuat ? <TugasFormDialog opsi={opsi} /> : undefined}
      />
      <div className="flex flex-col gap-8">
        <section aria-labelledby="judul-tugas" className="flex flex-col gap-3">
          <h2 id="judul-tugas" className="text-base font-semibold text-foreground">
            Daftar tugas
            <span className="nums ml-2 text-sm font-normal text-muted-foreground">
              {d.items.length} tugas{menunggu > 0 ? ` · ${menunggu} menunggu verifikasi` : ""}
            </span>
          </h2>
          {d.items.length === 0 ? (
            <EmptyState icon={ClipboardList} title="Belum ada tugas" description="Beri tugas kepada Anggota bidang atau kegiatan Anda; mereka langsung mendapat notifikasi." />
          ) : (
            <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
              <Table>
                <TableCaption className="sr-only">Daftar tugas beserta penerima, tenggat, dan status</TableCaption>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead scope="col">Tugas</TableHead>
                    <TableHead scope="col" className="hidden md:table-cell">
                      Penerima
                    </TableHead>
                    <TableHead scope="col" className="hidden sm:table-cell">
                      Tenggat
                    </TableHead>
                    <TableHead scope="col">Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {d.items.map((t) => {
                    const aksi =
                      t.bolehVerifikasi || t.bolehNilai || t.bolehUbah ? (
                        <div className="flex flex-wrap items-center gap-2">
                          {t.bolehVerifikasi ? <VerifikasiDialog id={t.id} judul={t.judul} bolehNilai={t.bolehKelola} /> : null}
                          {t.bolehNilai ? <NilaiDialog id={t.id} judul={t.judul} /> : null}
                          {t.bolehUbah ? (
                            <TugasFormDialog opsi={opsi} nilai={{ id: t.id, judul: t.judul, deskripsi: t.deskripsi, penerimaId: t.penerimaId, tenggat: t.tenggat.toISOString(), kegiatanId: t.kegiatanId, bidangId: t.bidangId }} />
                          ) : null}
                        </div>
                      ) : null;
                    return (
                      <TableRow key={t.id}>
                        <TableCell className="min-w-0 whitespace-normal">
                          <div className="flex flex-col gap-0.5">
                            <span className="font-semibold text-foreground">{t.judul}</span>
                            <span className="text-xs text-muted-foreground">{[t.kegiatanNama, t.bidangNama].filter(Boolean).join(" · ") || "Tanpa kegiatan"}</span>
                            <span className="text-xs text-muted-foreground md:hidden">Penerima: {t.penerimaNama}</span>
                            <span className="nums text-xs text-muted-foreground sm:hidden">Tenggat {fmtTenggat(t.tenggat)}</span>
                            {aksi ? <div className="mt-2">{aksi}</div> : null}
                          </div>
                        </TableCell>
                        <TableCell className="hidden whitespace-normal md:table-cell">
                          <div className="flex flex-col">
                            <span className="text-sm text-foreground">{t.penerimaNama}</span>
                            <span className="text-xs text-muted-foreground">{t.pemberiNama ? `dari ${t.pemberiNama}` : "Sistem"}</span>
                          </div>
                        </TableCell>
                        <TableCell className="nums hidden whitespace-normal text-xs text-label sm:table-cell">
                          <div className="flex flex-col items-start gap-1">
                            <span>{fmtTenggat(t.tenggat)}</span>
                            <SisaWaktuBadge item={t} now={now} />
                          </div>
                        </TableCell>
                        <TableCell className="whitespace-normal">
                          <div className="flex flex-col items-start gap-1">
                            <StatusBadge domain="tugas" status={t.status} />
                            {t.status === "Diverifikasi" ? <NilaiKualitas nilai={t.nilaiKualitas} /> : null}
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </section>

        <section aria-labelledby="judul-kinerja" className="flex flex-col gap-3">
          <h2 id="judul-kinerja" className="text-base font-semibold text-foreground">
            Ringkasan kinerja per Anggota
            <span className="nums ml-2 text-sm font-normal text-muted-foreground">{d.jendelaHari} hari terakhir</span>
          </h2>
          {d.kinerja.length === 0 ? (
            <EmptyState icon={ClipboardList} title="Belum ada data kinerja" description="Ringkasan muncul setelah ada tugas dengan tenggat dalam jendela penilaian." />
          ) : (
            <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
              <Table>
                <TableCaption className="sr-only">Jumlah tugas diterima, selesai tepat waktu, selesai terlambat, dan belum selesai per Anggota</TableCaption>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead scope="col">Anggota</TableHead>
                    <TableHead scope="col" className="text-right">
                      Diterima
                    </TableHead>
                    <TableHead scope="col" className="text-right">
                      Tepat waktu
                    </TableHead>
                    <TableHead scope="col" className="text-right">
                      Terlambat
                    </TableHead>
                    <TableHead scope="col" className="text-right">
                      Belum
                    </TableHead>
                    <TableHead scope="col" className="hidden text-right sm:table-cell">
                      Kualitas
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {d.kinerja.map((k) => (
                    <TableRow key={k.anggotaId}>
                      <TableCell className="min-w-0 whitespace-normal">
                        <div className="flex flex-col">
                          <span className="font-semibold text-foreground">{k.nama}</span>
                          <span className="text-xs text-muted-foreground">{k.bidangNama ?? "Tanpa bidang"}</span>
                        </div>
                      </TableCell>
                      <TableCell className="nums text-right font-semibold text-foreground">{k.diterima}</TableCell>
                      <TableCell className="nums text-right text-success-text">{k.selesaiTepatWaktu}</TableCell>
                      <TableCell className="nums text-right text-warning-text">{k.selesaiTerlambat}</TableCell>
                      <TableCell className="nums text-right text-label">{k.belumSelesai}</TableCell>
                      <TableCell className="nums hidden text-right sm:table-cell">{fmtRataKualitas(k.rataKualitas)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </section>
      </div>
    </>
  );
}
