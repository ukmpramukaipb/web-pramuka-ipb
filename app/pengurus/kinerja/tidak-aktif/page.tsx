import { History, UserCheck, UserMinus } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { can } from "@/lib/authz/can";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtTanggal } from "@/lib/format";
import { muatHalaman } from "@/lib/services/guard-page";
import { LABEL_ALASAN, peringkatKeaktifan } from "@/lib/services/keaktifan";

export const metadata: Metadata = { title: "Anggota Tidak Aktif" };

const tgl = (d: Date) => fmtTanggal(d.toISOString().slice(0, 10), "pendek");

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => peringkatKeaktifan(user));
  if (!r.ok) return <AccessDenied what="daftar Anggota tidak aktif" />;
  const d = r.data;
  const tidakAktif = d.baris.filter((b) => b.status === "tidak_aktif");
  const mendekati = d.baris.filter((b) => b.mendekatiSetahun);
  const lihatAnggota = can(user, "anggota.baca");

  return (
    <>
      <PageHeader
        title="Anggota tidak aktif"
        description="Ditandai otomatis saat skor di bawah ambang atau Alpa 3 rapat berturut-turut. Tanda dicabut sendiri begitu skor kembali di atas ambang dan Anggota hadir kembali."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/kinerja/tidak-aktif")}
      />
      <div className="flex flex-col gap-8">
        {mendekati.length > 0 ? (
          <Alert className="bg-warning-subtle text-warning-text *:data-[slot=alert-description]:text-warning-text">
            <UserMinus aria-hidden="true" />
            <AlertTitle>Mendekati batas 1 tahun tidak aktif</AlertTitle>
            <AlertDescription>
              {mendekati.map((m) => m.nama).join(", ")} belum tercatat hadir maupun menyelesaikan tugas selama 300 hari. Adat Racana menetapkan pemberhentian setelah satu tahun tidak aktif.
            </AlertDescription>
          </Alert>
        ) : null}

        <section aria-labelledby="judul-tidak-aktif" className="flex flex-col gap-3">
          <h2 id="judul-tidak-aktif" className="text-base font-semibold text-foreground">
            Sedang ditandai
            <span className="nums ml-2 text-sm font-normal text-muted-foreground">{tidakAktif.length} orang</span>
          </h2>
          {tidakAktif.length === 0 ? (
            <EmptyState icon={UserCheck} title="Tidak ada Anggota tidak aktif" description="Semua Anggota dalam cakupan Anda berada di atas ambang dan tidak memiliki 3 Alpa berturut-turut." />
          ) : (
            <ul className="grid gap-3 md:grid-cols-2">
              {tidakAktif.map((b) => (
                <li key={b.anggotaId}>
                  <Card className="h-full">
                    <CardHeader>
                      <CardTitle className="flex flex-wrap items-center justify-between gap-2">
                        {lihatAnggota ? (
                          <Link href={`/pengurus/anggota/${b.anggotaId}`} className="underline-offset-4 hover:text-primary hover:underline">
                            {b.nama}
                          </Link>
                        ) : (
                          b.nama
                        )}
                        <StatusBadge domain="keaktifan" status="tidak_aktif" />
                      </CardTitle>
                      <CardDescription>{b.bidangNama ?? "Tanpa bidang"}</CardDescription>
                    </CardHeader>
                    <CardContent className="flex flex-col gap-2 text-sm">
                      <p className="nums text-foreground">
                        Skor <span className="font-semibold">{b.skor}</span> <span className="text-muted-foreground">(ambang {d.ambang})</span>
                      </p>
                      <ul className="list-disc pl-5 text-label">
                        {b.alasan.map((a) => (
                          <li key={a}>{LABEL_ALASAN[a]}</li>
                        ))}
                      </ul>
                      <p className="text-xs text-muted-foreground">
                        {b.ditandaiPada ? `Ditandai ${tgl(b.ditandaiPada)} · ` : ""}Aktivitas terakhir {tgl(b.aktivitasTerakhir)}
                      </p>
                      {b.mendekatiSetahun ? <StatusBadge domain="keaktifan" status="mendekati_batas" label="Mendekati batas 1 tahun tidak aktif" /> : null}
                    </CardContent>
                  </Card>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="judul-pulih" className="flex flex-col gap-3">
          <h2 id="judul-pulih" className="text-base font-semibold text-foreground">
            Sudah pulih
          </h2>
          {d.pulih.length === 0 ? (
            <EmptyState icon={History} title="Belum ada pemulihan" description="Anggota yang kembali di atas ambang akan tercatat di sini beserta tanggal pemulihannya." />
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-xl bg-card ring-1 ring-foreground/10">
              {d.pulih.map((p) => (
                <li key={`${p.anggotaId}-${p.dipulihkanPada.toISOString()}`} className="flex flex-col gap-1 p-4 sm:flex-row sm:items-center sm:justify-between">
                  <p className="font-semibold text-foreground">{p.nama}</p>
                  <p className="nums text-xs text-muted-foreground">
                    {LABEL_ALASAN[p.alasan]} · ditandai {tgl(p.ditandaiPada)} · pulih {tgl(p.dipulihkanPada)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
