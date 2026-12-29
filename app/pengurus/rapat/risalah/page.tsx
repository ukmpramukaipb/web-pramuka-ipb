import { FileText, Paperclip } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { rentangJamWIB, tanggalSingkatWIB } from "@/components/rapat/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { requirePortalUser } from "@/lib/authz/session";
import { LABEL_JENIS_RAPAT } from "@/lib/domain/rapat";
import { muatHalaman } from "@/lib/services/guard-page";
import { daftarRisalah } from "@/lib/services/rapat/risalah";

export const metadata: Metadata = { title: "Risalah Rapat" };

const label = { belum: { teks: "Belum ditulis", varian: "neutral" }, draf: { teks: "Draf", varian: "warning" }, terbit: { teks: "Terbit", varian: "success" } } as const;

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => daftarRisalah(user));
  if (!r.ok) return <AccessDenied what="risalah rapat" />;
  return (
    <>
      <PageHeader title="Risalah rapat" description="Catat keputusan dan tindak lanjut tiap rapat. Butir tindak lanjut otomatis menjadi tugas, dan penerbitan memberi tahu peserta wajib." breadcrumbs={crumbsFor("pengurus", "/pengurus/rapat/risalah")} />
      {r.data.length === 0 ? (
        <EmptyState icon={FileText} title="Belum ada rapat yang dapat diberi risalah" description="Rapat yang sudah berlangsung atau akan dimulai dalam 24 jam akan tampil di sini." />
      ) : (
        <ul className="flex flex-col divide-y divide-border rounded-xl bg-card ring-1 ring-foreground/10">
          {r.data.map((x) => (
            <li key={x.id} className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex min-w-0 flex-col gap-1">
                <p className="font-semibold text-foreground">{x.judul}</p>
                <p className="text-sm text-muted-foreground">
                  {LABEL_JENIS_RAPAT[x.jenisRapat]} · {tanggalSingkatWIB(x.mulai)}, <span className="nums">{rentangJamWIB(x.mulai, null)}</span>
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <Badge variant={label[x.status].varian}>
                    {label[x.status].teks}
                    {x.versi > 1 ? ` · versi ${x.versi}` : ""}
                  </Badge>
                  {x.adaLampiran ? (
                    <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                      <Paperclip className="size-3.5" aria-hidden="true" />
                      Ada lampiran
                    </span>
                  ) : null}
                </div>
              </div>
              <Button asChild variant={x.status === "belum" ? "default" : "outline"} className="w-fit">
                <Link href={`/pengurus/rapat/${x.id}/risalah`}>{x.bolehUbah ? (x.status === "belum" ? "Tulis risalah" : "Buka editor") : "Lihat"}</Link>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
