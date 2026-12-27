import { Boxes } from "lucide-react";
import type { Metadata } from "next";
import { FotoBarang, KondisiBadge } from "@/components/inventaris/BarangCells";
import { AjukanPinjamDialog } from "@/components/inventaris/InventarisAksi";
import { PeminjamanKelompok } from "@/components/inventaris/PeminjamanDaftar";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Badge } from "@/components/ui/badge";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { katalogInventaris } from "@/lib/services/inventaris";

export const metadata: Metadata = { title: "Inventaris" };

export default async function Page() {
  const user = await requirePortalUser("anggota");
  const r = await muatHalaman(() => katalogInventaris(user));
  if (!r.ok) return <AccessDenied what="katalog inventaris" backHref="/anggota" />;
  const d = r.data;

  return (
    <>
      <PageHeader
        title="Inventaris"
        description="Perlengkapan racana yang dapat dipinjam. Ajukan pinjam, lalu Sekretaris memutuskan. Kembalikan paling lambat pada tanggal kembali."
        breadcrumbs={crumbsFor("anggota", "/anggota/inventaris")}
      />
      <div className="flex flex-col gap-8">
        {d.items.length === 0 ? (
          <EmptyState icon={Boxes} title="Belum ada barang" description="Sekretaris belum mencatat perlengkapan racana." />
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3" aria-label="Katalog barang">
            {d.items.map((b) => (
              <li key={b.id} className="flex items-start gap-3 rounded-xl bg-card p-4 ring-1 ring-foreground/10">
                <FotoBarang id={b.id} nama={b.nama} adaFoto={b.adaFoto} />
                <div className="flex min-w-0 flex-1 flex-col gap-2">
                  <div className="flex min-w-0 flex-col">
                    <span className="font-semibold text-foreground">{b.nama}</span>
                    <span className="nums font-mono text-xs text-muted-foreground">
                      {b.kode} · {b.kategori}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <KondisiBadge kondisi={b.kondisi} />
                    <Badge variant={b.tersedia > 0 ? "neutral" : "danger"} className="nums">
                      Tersedia {b.tersedia} dari {b.jumlahTotal}
                    </Badge>
                  </div>
                  {b.lokasi ? <p className="text-xs text-muted-foreground">{b.lokasi}</p> : null}
                  {d.bolehPinjam && b.bisaDipinjam ? <AjukanPinjamDialog barangId={b.id} nama={b.nama} tersedia={b.tersedia} hari={d.hariIni} /> : null}
                </div>
              </li>
            ))}
          </ul>
        )}
        {d.bolehPinjam ? <PeminjamanKelompok id="judul-saya" judul="Peminjaman saya" daftar={d.saya} kosong="Anda belum pernah mengajukan peminjaman." tampilPeminjam={false} /> : null}
      </div>
    </>
  );
}
