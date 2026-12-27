import { Lock } from "lucide-react";
import type { Metadata } from "next";
import { KeaktifanForm } from "@/components/admin/PengaturanForms";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePortalUser } from "@/lib/authz/session";
import { KOMPONEN, type Komponen } from "@/lib/domain/keaktifan";
import { muatHalaman } from "@/lib/services/guard-page";
import { pengaturanBobot } from "@/lib/services/keaktifan";

export const metadata: Metadata = { title: "Pengaturan Bobot" };

const LABEL: Record<Komponen, { nama: string; ket: string }> = {
  kehadiran: { nama: "Kehadiran rapat", ket: "Persentase Rapat wajib yang dihadiri (Hadir atau Terlambat)" },
  tugas: { nama: "Tugas tepat waktu", ket: "Persentase Tugas yang selesai sebelum tenggat" },
  rekaKerja: { nama: "Keterlibatan Reka Kerja", ket: "Jumlah kegiatan yang diikuti sebagai panitia" },
  iuran: { nama: "Iuran lunas", ket: "Persentase tagihan iuran bulanan yang lunas" },
};

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => pengaturanBobot(user));
  if (!r.ok) return <AccessDenied what="pengaturan bobot keaktifan" />;
  const d = r.data;

  return (
    <>
      <PageHeader
        title="Pengaturan bobot"
        description="Bobot komponen Skor Keaktifan, ambang tidak aktif, dan jendela penilaian. Total bobot wajib tepat 100%."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/kinerja/bobot")}
      />
      {d.bolehUbah ? (
        <KeaktifanForm ambang={d.ambang} jendela={d.jendelaHari} bobot={d.bobot} />
      ) : (
        <div className="flex max-w-3xl flex-col gap-6">
          <Alert>
            <Lock aria-hidden="true" />
            <AlertTitle>Hanya Admin Sistem yang dapat mengubah bobot</AlertTitle>
            <AlertDescription>Perubahan bobot menghitung ulang Skor Keaktifan seluruh Anggota dan tercatat di Log Audit. Hubungi Admin Sistem bila perlu penyesuaian.</AlertDescription>
          </Alert>
          <Card>
            <CardHeader>
              <CardTitle>Bobot saat ini</CardTitle>
              <CardDescription>
                Ambang tidak aktif <span className="nums font-semibold text-foreground">{d.ambang}</span> · jendela penilaian <span className="nums font-semibold text-foreground">{d.jendelaHari} hari</span>
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableCaption className="sr-only">Bobot komponen Skor Keaktifan</TableCaption>
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead scope="col">Komponen</TableHead>
                    <TableHead scope="col" className="text-right">
                      Bobot
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {KOMPONEN.map((k) => (
                    <TableRow key={k}>
                      <TableCell className="whitespace-normal">
                        <div className="flex flex-col gap-0.5">
                          <span className="font-semibold text-foreground">{LABEL[k].nama}</span>
                          <span className="text-xs text-muted-foreground">{LABEL[k].ket}</span>
                        </div>
                      </TableCell>
                      <TableCell className="nums text-right font-semibold text-foreground">{d.bobot[k]}%</TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="hover:bg-transparent">
                    <TableCell className="font-semibold text-foreground">Total</TableCell>
                    <TableCell className="nums text-right font-semibold text-foreground">{KOMPONEN.reduce((s, k) => s + d.bobot[k], 0)}%</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>
      )}
    </>
  );
}
