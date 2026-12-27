import { Users } from "lucide-react";
import type { Metadata } from "next";
import { fmtRentangTanggal } from "@/components/kegiatan/waktu";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { daftarReka } from "@/lib/services/kegiatan";

export const metadata: Metadata = { title: "Reka Kerja" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => daftarReka(user));
  if (!r.ok) return <AccessDenied what="Reka Kerja" />;
  const daftar = r.data;

  return (
    <>
      <PageHeader title="Reka kerja" description="Susunan panitia setiap kegiatan. Ketua Reka Kerja menerima Tugas evaluasi dan LPJ setelah kegiatan selesai." breadcrumbs={crumbsFor("pengurus", "/pengurus/program/reka-kerja")} />
      {daftar.length === 0 ? (
        <EmptyState icon={Users} title="Belum ada Reka Kerja" description="Reka Kerja dibuat bersama kegiatan." />
      ) : (
        <ul className="grid gap-4 lg:grid-cols-2">
          {daftar.map((k) => (
            <li key={k.kegiatanId}>
              <Card className="h-full">
                <CardHeader>
                  <CardTitle className="flex flex-wrap items-start justify-between gap-2">
                    <span className="min-w-0 break-words">{k.namaReka}</span>
                    <StatusBadge domain="kegiatan" status={k.status} />
                  </CardTitle>
                  <CardDescription>
                    {k.kegiatanNama} · <span className="nums">{fmtRentangTanggal(k.mulai, k.selesai)}</span>
                    {k.bidangNama ? ` · ${k.bidangNama}` : ""}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  {k.anggota.length === 0 ? (
                    <p className="text-sm text-muted-foreground">Belum ada anggota.</p>
                  ) : (
                    <ul className="flex flex-col divide-y divide-border">
                      {k.anggota.map((a) => (
                        <li key={a.anggotaId} className="flex items-center justify-between gap-3 py-2 first:pt-0 last:pb-0">
                          <span className="min-w-0 truncate text-sm font-medium text-foreground">{a.nama}</span>
                          <span className="shrink-0 text-xs text-muted-foreground">{a.jabatan ?? "Anggota"}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
