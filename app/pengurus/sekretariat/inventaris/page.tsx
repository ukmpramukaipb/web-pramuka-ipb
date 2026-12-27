import { Boxes } from "lucide-react";
import type { Metadata } from "next";
import { BarangDialog } from "@/components/inventaris/InventarisAksi";
import { FotoBarang, KondisiBadge, StokLabel } from "@/components/inventaris/BarangCells";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatCard } from "@/components/patterns/StatCard";
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { daftarInventaris } from "@/lib/services/inventaris";

export const metadata: Metadata = { title: "Inventaris" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => daftarInventaris(user));
  if (!r.ok) return <AccessDenied what="inventaris racana" />;
  const d = r.data;
  const totalUnit = d.items.reduce((s, b) => s + b.jumlahTotal, 0);
  const dipinjam = d.items.reduce((s, b) => s + b.dipinjam, 0);
  const perluPerhatian = d.items.filter((b) => b.kondisi !== "Baik").length;
  const tambah = d.bolehKelola ? <BarangDialog kategori={d.kategori} /> : undefined;

  return (
    <>
      <PageHeader
        title="Inventaris"
        description="Perlengkapan racana beserta kondisi, lokasi simpan, dan jumlah yang tersedia hari ini."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/sekretariat/inventaris")}
        actions={tambah}
      />
      <div className="flex flex-col gap-6">
        <div className="grid gap-3 sm:grid-cols-3">
          <StatCard label="Jenis barang" value={String(d.items.length)} hint={`${totalUnit.toLocaleString("id-ID")} unit seluruhnya`} />
          <StatCard label="Sedang dipinjam" value={String(dipinjam)} hint="Termasuk pengajuan yang menunggu keputusan" />
          <StatCard label="Perlu perhatian" value={String(perluPerhatian)} hint="Barang rusak ringan atau berat" />
        </div>

        {d.items.length === 0 ? (
          <EmptyState icon={Boxes} title="Inventaris masih kosong" description="Tambahkan perlengkapan racana agar Anggota dapat mengajukan peminjaman." action={tambah} />
        ) : (
          <div className="overflow-hidden rounded-xl bg-card ring-1 ring-foreground/10">
            <Table>
              <TableCaption className="sr-only">Daftar barang inventaris racana</TableCaption>
              <TableHeader>
                <TableRow className="hover:bg-transparent">
                  <TableHead scope="col">Barang</TableHead>
                  <TableHead scope="col" className="hidden sm:table-cell">
                    Kondisi
                  </TableHead>
                  <TableHead scope="col" className="hidden md:table-cell">
                    Lokasi
                  </TableHead>
                  <TableHead scope="col" className="text-right">
                    Tersedia
                  </TableHead>
                  {d.bolehKelola ? <TableHead scope="col">Aksi</TableHead> : null}
                </TableRow>
              </TableHeader>
              <TableBody>
                {d.items.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell className="whitespace-normal">
                      <div className="flex min-w-0 items-center gap-3">
                        <FotoBarang id={b.id} nama={b.nama} adaFoto={b.adaFoto} />
                        <div className="flex min-w-0 flex-col">
                          <span className="font-semibold text-foreground">{b.nama}</span>
                          <span className="nums font-mono text-xs text-muted-foreground">
                            {b.kode} · {b.kategori}
                          </span>
                          <span className="mt-1 sm:hidden">
                            <KondisiBadge kondisi={b.kondisi} />
                          </span>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden sm:table-cell">
                      <KondisiBadge kondisi={b.kondisi} />
                    </TableCell>
                    <TableCell className="hidden whitespace-normal text-sm text-label md:table-cell">{b.lokasi ?? "—"}</TableCell>
                    <TableCell className="text-right">
                      <StokLabel tersedia={b.tersedia} total={b.jumlahTotal} />
                      {b.dipinjam > 0 ? <p className="nums text-xs text-muted-foreground">{b.dipinjam} dipinjam</p> : null}
                    </TableCell>
                    {d.bolehKelola ? (
                      <TableCell>
                        <BarangDialog kategori={d.kategori} barang={{ id: b.id, kode: b.kode, nama: b.nama, kategori: b.kategori, jumlahTotal: b.jumlahTotal, kondisi: b.kondisi, lokasi: b.lokasi }} />
                      </TableCell>
                    ) : null}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </>
  );
}
