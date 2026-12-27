import { Download, FileSpreadsheet } from "lucide-react";
import type { Metadata } from "next";
import { ImporCsv } from "@/components/anggota/ImporCsv";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { authorize } from "@/lib/authz/guard";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { HEADER_ANGGOTA, KOLOM_WAJIB } from "@/lib/validation/anggota";

export const metadata: Metadata = { title: "Impor/Ekspor CSV" };

const KETERANGAN: Record<string, string> = {
  nama: "Nama lengkap",
  nim: "Huruf fakultas + 8–10 angka, mis. G6401231045; kosong bila bukan mahasiswa IPB",
  jenis_kelamin: "L atau P",
  racana: "stk (Surya Tirta Kencana) atau ipk (Inggita Puspa Kirana)",
  fakultas: "Nama fakultas/sekolah",
  angkatan: "Tahun masuk 4 digit, mis. 2025",
  kontak: "Nomor WhatsApp",
  jenjang: "tamu, calon_pandega, atau pandega",
  tanggal_pelantikan: "YYYY-MM-DD; tanggal pelantikan jenjang saat ini",
  bidang: "Kode atau nama Bidang Periode aktif; boleh kosong",
  status: "aktif (bawaan), nonaktif, pendaftar, atau alumni",
};

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => authorize(user, "anggota.csv"));
  if (!r.ok) return <AccessDenied what="impor dan ekspor data anggota" />;
  const wajib = new Set<string>(KOLOM_WAJIB);

  return (
    <>
      <PageHeader
        title="Impor & ekspor CSV"
        description="Pindahkan buku induk dari spreadsheet lama tanpa mengetik ulang, atau unduh salinan buku induk."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/anggota/impor-ekspor")}
      />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Card>
          <CardHeader>
            <CardTitle>Impor anggota</CardTitle>
            <CardDescription>Baris dengan kolom wajib kosong, NIM tidak valid/ganda, atau jenjang di luar daftar dilaporkan per baris dan tidak disimpan.</CardDescription>
          </CardHeader>
          <CardContent>
            <ImporCsv />
          </CardContent>
        </Card>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader>
              <CardTitle>Ekspor & templat</CardTitle>
              <CardDescription>CSV UTF-8 dengan urutan kolom yang sama dengan templat impor.</CardDescription>
            </CardHeader>
            <CardFooter className="flex-col items-stretch gap-2">
              <Button asChild>
                <a href="/api/export/anggota" download>
                  <Download data-icon="inline-start" aria-hidden="true" />
                  Ekspor buku induk
                </a>
              </Button>
              <Button asChild variant="outline">
                <a href="/api/export/templat-anggota" download>
                  <FileSpreadsheet data-icon="inline-start" aria-hidden="true" />
                  Unduh templat CSV
                </a>
              </Button>
            </CardFooter>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle>Kolom templat</CardTitle>
              <CardDescription>Urutan kolom bebas selama nama header sesuai.</CardDescription>
            </CardHeader>
            <CardContent>
              <dl className="flex flex-col divide-y divide-border">
                {HEADER_ANGGOTA.map((k) => (
                  <div key={k} className="flex flex-col gap-0.5 py-2">
                    <dt className="flex items-center gap-2">
                      <code className="font-mono text-xs font-semibold text-anggrek-700">{k}</code>
                      {wajib.has(k) ? <span className="text-xs font-medium text-danger-text">wajib</span> : <span className="text-xs text-muted-foreground">opsional</span>}
                    </dt>
                    <dd className="text-xs text-muted-foreground">{KETERANGAN[k]}</dd>
                  </div>
                ))}
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>
    </>
  );
}
