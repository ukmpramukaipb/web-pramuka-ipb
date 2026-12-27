import { ClipboardList } from "lucide-react";
import type { Metadata } from "next";
import { cn } from "@/lib/utils";
import Link from "next/link";
import { ProgramFormDialog, SahkanProgramDialog } from "@/components/kegiatan/ProgramAksi";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtRupiah, fmtTanggal } from "@/lib/format";
import { muatHalaman } from "@/lib/services/guard-page";
import { daftarProgram } from "@/lib/services/kegiatan";

export const metadata: Metadata = { title: "Program Kerja" };

function Butir({ label, children, className }: { label: string; children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col gap-0.5", className)}>
      <dt className="text-xs font-medium text-muted-foreground">{label}</dt>
      <dd className="text-sm text-foreground">{children}</dd>
    </div>
  );
}

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => daftarProgram(user));
  if (!r.ok) return <AccessDenied what="program kerja" />;
  const { items, bidang, bidangBoleh } = r.data;
  const perBidang = bidang.map((b) => ({ ...b, program: items.filter((p) => p.bidangId === b.id) })).filter((b) => b.program.length > 0);

  return (
    <>
      <PageHeader
        title="Program kerja"
        description="Rencana kerja setiap bidang. Setelah disahkan Ketua Dewan Racana dalam Rapat Kerja, isian terkunci dan tanggal pengesahan tercatat."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/program")}
        actions={bidangBoleh.length > 0 ? <ProgramFormDialog bidang={bidangBoleh} /> : undefined}
      />
      {perBidang.length === 0 ? (
        <EmptyState icon={ClipboardList} title="Belum ada program kerja" description="Kepala Bidang menyusun program kerja bidangnya, lalu Ketua Dewan Racana mengesahkannya dalam Rapat Kerja." />
      ) : (
        <div className="flex flex-col gap-8">
          {perBidang.map((b) => (
            <section key={b.id} aria-labelledby={`bidang-${b.id}`} className="flex flex-col gap-3">
              <h2 id={`bidang-${b.id}`} className="flex items-baseline gap-2 text-base font-semibold text-foreground">
                {b.nama}
                <span className="nums text-sm font-normal text-muted-foreground">{b.program.length} program</span>
              </h2>
              <ul className="grid gap-4 lg:grid-cols-2">
                {b.program.map((p) => (
                  <li key={p.id}>
                    <Card className="h-full">
                      <CardHeader>
                        <CardTitle className="flex flex-wrap items-start justify-between gap-2">
                          <span className="min-w-0 break-words">{p.nama}</span>
                          <StatusBadge domain="program_kerja" status={p.disahkan ? "sah" : "draf"} label={p.disahkan && p.tanggalSah ? `Disahkan ${fmtTanggal(p.tanggalSah, "pendek")}` : undefined} />
                        </CardTitle>
                        <CardDescription>
                          {p.jumlahKegiatan > 0 ? (
                            <Link href="/pengurus/program/kegiatan" className="underline-offset-4 hover:text-primary hover:underline">
                              {p.jumlahKegiatan} kegiatan
                            </Link>
                          ) : (
                            "Belum ada kegiatan"
                          )}
                        </CardDescription>
                      </CardHeader>
                      <CardContent className="flex h-full flex-col justify-between gap-4">
                        <dl className="grid gap-3 sm:grid-cols-2">
                          <Butir label="Tujuan" className="sm:col-span-2">{p.tujuan}</Butir>
                          <Butir label="Sasaran" className="sm:col-span-2">{p.sasaran}</Butir>
                          <Butir label="Perkiraan waktu">{p.perkiraanWaktu}</Butir>
                          <Butir label="Perkiraan anggaran">
                            <span className="nums font-semibold">{p.perkiraanAnggaran === null ? "—" : fmtRupiah(p.perkiraanAnggaran)}</span>
                          </Butir>
                        </dl>
                        {p.bolehUbah || p.bolehSahkan ? (
                          <div className="flex flex-wrap items-center gap-2">
                            {p.bolehUbah ? (
                              <ProgramFormDialog
                                bidang={bidangBoleh}
                                nilai={{ id: p.id, bidangId: p.bidangId, nama: p.nama, tujuan: p.tujuan ?? "", sasaran: p.sasaran ?? "", perkiraanWaktu: p.perkiraanWaktu ?? "", perkiraanAnggaran: p.perkiraanAnggaran }}
                              />
                            ) : null}
                            {p.bolehSahkan ? <SahkanProgramDialog id={p.id} nama={p.nama} /> : null}
                          </div>
                        ) : null}
                      </CardContent>
                    </Card>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </>
  );
}
