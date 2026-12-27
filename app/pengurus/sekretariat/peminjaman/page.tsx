import type { Metadata } from "next";
import { PeminjamanKelompok } from "@/components/inventaris/PeminjamanDaftar";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { daftarPeminjaman } from "@/lib/services/inventaris";

export const metadata: Metadata = { title: "Peminjaman Barang" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => daftarPeminjaman(user));
  if (!r.ok) return <AccessDenied what="peminjaman barang" />;
  const d = r.data;
  const terlambat = d.aktif.filter((p) => p.hariTerlambat > 0).length;

  return (
    <>
      <PageHeader
        title="Peminjaman barang"
        description={`Putuskan pengajuan pinjam dan catat pengembalian. Peminjaman yang lewat tanggal kembali ditandai terlambat dan diingatkan setiap hari.${terlambat ? ` Saat ini ${terlambat} peminjaman terlambat.` : ""}`}
        breadcrumbs={crumbsFor("pengurus", "/pengurus/sekretariat/peminjaman")}
      />
      <div className="flex flex-col gap-8">
        <PeminjamanKelompok id="judul-menunggu" judul="Menunggu keputusan" daftar={d.menunggu} kosong="Tidak ada pengajuan yang menunggu." />
        <PeminjamanKelompok id="judul-aktif" judul="Sedang dipinjam" daftar={d.aktif} kosong="Tidak ada barang yang sedang dipinjam." />
        <PeminjamanKelompok id="judul-riwayat" judul="Riwayat" daftar={d.riwayat} kosong="Belum ada riwayat peminjaman." />
      </div>
    </>
  );
}
