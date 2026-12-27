import type { Metadata } from "next";
import { BuatAkunMassal } from "@/components/anggota/AkunAnggota";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { can } from "@/lib/authz/can";
import { requirePortalUser } from "@/lib/authz/session";
import { pratinjauAkunMassal } from "@/lib/services/anggota/akun";
import { muatHalaman } from "@/lib/services/guard-page";
import { usesDatabase } from "@/lib/services/mode";

export const metadata: Metadata = { title: "Buat Akun Anggota" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => pratinjauAkunMassal(user));
  if (!r.ok) return <AccessDenied what="pembuatan akun anggota" />;
  // Admin Sistem tanpa izin buku induk kembali ke Pengguna & Peran.
  const kembali = can(user, "anggota.baca") ? { href: "/pengurus/anggota", label: "Ke buku induk" } : { href: "/pengurus/admin", label: "Ke Pengguna & Peran" };
  return (
    <>
      <PageHeader
        title="Buat akun untuk anggota"
        description="Anggota di bawah ini belum bisa masuk ke aplikasi. Centang yang ingin diundang, lengkapi email yang kosong, lalu periksa sekali lagi sebelum undangan dikirim. Setiap akun otomatis mendapat Peran Anggota."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/anggota/buat-akun")}
      />
      <BuatAkunMassal calon={r.data.calon} sudahPunya={r.data.sudahPunya} demo={!usesDatabase()} kembali={kembali} />
    </>
  );
}
