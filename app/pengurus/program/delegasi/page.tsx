import { Plane } from "lucide-react";
import type { Metadata } from "next";
import { DelegasiDialog } from "@/components/kegiatan/KegiatanAksi";
import { fmtTenggat } from "@/components/kegiatan/waktu";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtTanggal } from "@/lib/format";
import { muatHalaman } from "@/lib/services/guard-page";
import { daftarDelegasi } from "@/lib/services/kegiatan";
import type { StatusTugas } from "@/lib/services/tugas";

export const metadata: Metadata = { title: "Delegasi Racana" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => daftarDelegasi(user));
  if (!r.ok) return <AccessDenied what="delegasi racana" />;
  const { items, anggota, bolehBuat } = r.data;

  return (
    <>
      <PageHeader
        title="Delegasi Racana"
        description="Anggota yang mewakili Racana pada kegiatan luar. Setiap delegasi menerima Tugas “Unggah LPJ Delegasi” bertenggat 21 hari setelah kegiatan selesai."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/program/delegasi")}
        actions={bolehBuat ? <DelegasiDialog anggota={anggota} /> : undefined}
      />
      {items.length === 0 ? (
        <EmptyState icon={Plane} title="Belum ada delegasi" description="Tunjuk Anggota sebagai Delegasi Racana; sistem langsung membuat tugas LPJ-nya." />
      ) : (
        <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
          <Table>
            <TableCaption className="sr-only">Daftar Delegasi Racana beserta status tugas LPJ</TableCaption>
            <TableHeader>
              <TableRow className="hover:bg-transparent">
                <TableHead scope="col">Kegiatan luar</TableHead>
                <TableHead scope="col" className="hidden sm:table-cell">
                  Delegasi
                </TableHead>
                <TableHead scope="col">LPJ</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map((d) => (
                <TableRow key={d.id}>
                  <TableCell className="min-w-0 whitespace-normal">
                    <div className="flex flex-col gap-0.5">
                      <span className="font-semibold text-foreground">{d.namaKegiatanLuar}</span>
                      <span className="nums text-xs text-muted-foreground">Selesai {fmtTanggal(d.tanggalSelesai, "pendek")}</span>
                      <span className="text-xs text-muted-foreground sm:hidden">
                        {d.anggotaNama}
                        {d.bidangNama ? ` · ${d.bidangNama}` : ""}
                      </span>
                    </div>
                  </TableCell>
                  <TableCell className="hidden whitespace-normal sm:table-cell">
                    <div className="flex flex-col">
                      <span className="text-sm text-foreground">{d.anggotaNama}</span>
                      <span className="text-xs text-muted-foreground">{d.bidangNama ?? "Tanpa bidang"}</span>
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-normal">
                    {d.tugasLpj ? (
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge domain="tugas" status={d.tugasLpj.status as StatusTugas} />
                        <span className="nums text-xs text-muted-foreground">Tenggat {fmtTenggat(d.tugasLpj.tenggat)}</span>
                      </div>
                    ) : (
                      <span className="text-abu-400">—</span>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}
