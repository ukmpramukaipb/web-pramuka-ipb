import { Target } from "lucide-react";
import type { Metadata } from "next";
import { fmtRentangTanggal } from "@/components/kegiatan/waktu";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Progress } from "@/components/ui/progress";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtRupiah, fmtTanggal } from "@/lib/format";
import { programPembina } from "@/lib/services/dasbor";
import { muatHalaman } from "@/lib/services/guard-page";

export const metadata: Metadata = { title: "Program Kerja" };

export default async function Page() {
  const user = await requirePortalUser("pembina");
  const r = await muatHalaman(() => programPembina(user));
  if (!r.ok) return <AccessDenied what="program kerja" backHref="/pembina" />;
  const d = r.data;

  return (
    <>
      <PageHeader
        title="Program kerja per bidang"
        description={`Progres program kerja dan kegiatan setiap bidang${d.periode ? ` pada Periode ${d.periode}` : ""}. Halaman ini hanya untuk dibaca.`}
        breadcrumbs={crumbsFor("pembina", "/pembina/program")}
      />
      {d.bidang.length === 0 ? (
        <EmptyState icon={Target} title="Belum ada bidang" description="Bidang dan program kerja akan tampil setelah Periode aktif ditetapkan." />
      ) : (
        <ul className="flex flex-col gap-6">
          {d.bidang.map((b) => (
            <li key={b.id}>
              <Card>
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-baseline justify-between gap-2">
                    {b.nama}
                    <span className="nums text-sm font-semibold text-foreground">{b.progresPersen === null ? "Belum ada kegiatan" : `${b.progresPersen}% kegiatan selesai`}</span>
                  </CardTitle>
                  <CardDescription className="nums">
                    {b.proker.disahkan} dari {b.proker.total} program kerja sah · {b.kegiatan.selesai} dari {b.kegiatan.total} kegiatan selesai
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-col gap-4">
                  <Progress value={b.progresPersen ?? 0} className="h-1.5" aria-label={`Progres ${b.nama}`} />
                  {b.program.length === 0 && b.tanpaProgram.length === 0 ? <p className="text-sm text-muted-foreground">Belum ada program kerja atau kegiatan.</p> : null}
                  <ul className="flex flex-col divide-y divide-border">
                    {b.program.map((p) => (
                      <li key={p.id} className="flex flex-col gap-2 py-3 first:pt-0 last:pb-0">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-foreground">{p.nama}</span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            <StatusBadge domain="program_kerja" status={p.disahkan ? "sah" : "draf"} />
                            {p.perkiraanAnggaran ? <Badge variant="neutral">{fmtRupiah(p.perkiraanAnggaran)}</Badge> : null}
                          </div>
                        </div>
                        {p.tujuan ? <p className="max-w-[72ch] text-sm text-label">{p.tujuan}</p> : null}
                        <p className="nums text-xs text-muted-foreground">
                          {p.perkiraanWaktu ? `${p.perkiraanWaktu} · ` : ""}
                          {p.disahkan && p.tanggalSah ? `disahkan ${fmtTanggal(p.tanggalSah, "pendek")}` : "belum disahkan Ketua DR"}
                        </p>
                        {p.kegiatan.length ? (
                          <ul className="flex flex-col gap-1.5 border-l-2 border-border pl-3">
                            {p.kegiatan.map((k) => (
                              <li key={k.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                                <span className="text-sm text-foreground">
                                  {k.nama}
                                  <span className="nums ml-2 text-xs text-muted-foreground">{fmtRentangTanggal(k.mulai, k.selesai)}</span>
                                </span>
                                <StatusBadge domain="kegiatan" status={k.status} />
                              </li>
                            ))}
                          </ul>
                        ) : null}
                      </li>
                    ))}
                    {b.tanpaProgram.length ? (
                      <li className="flex flex-col gap-1.5 py-3 first:pt-0 last:pb-0">
                        <span className="text-sm font-semibold text-foreground">Kegiatan di luar program kerja</span>
                        <ul className="flex flex-col gap-1.5 border-l-2 border-border pl-3">
                          {b.tanpaProgram.map((k) => (
                            <li key={k.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                              <span className="text-sm text-foreground">
                                {k.nama}
                                <span className="nums ml-2 text-xs text-muted-foreground">{fmtRentangTanggal(k.mulai, k.selesai)}</span>
                              </span>
                              <StatusBadge domain="kegiatan" status={k.status} />
                            </li>
                          ))}
                        </ul>
                      </li>
                    ) : null}
                  </ul>
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
