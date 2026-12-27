import type { Metadata } from "next";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { AttendanceScanner } from "@/components/rapat/AttendanceScanner";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { sesiTerbukaSaya } from "@/lib/services/rapat/presensi";
import { AccessDenied } from "@/components/patterns/AccessDenied";

export const metadata: Metadata = { title: "Presensi" };

export default async function Page() {
  const user = await requirePortalUser("anggota");
  const r = await muatHalaman(() => sesiTerbukaSaya(user));
  if (!r.ok) return <AccessDenied what="presensi" />;
  return (
    <>
      <PageHeader title="Presensi rapat" description="Pindai kode QR di layar penyelenggara atau ketik kode 6 karakter. Kehadiran lebih dari 15 menit setelah rapat dimulai tercatat Terlambat." breadcrumbs={crumbsFor("anggota", "/anggota/presensi")} />
      {r.data.punyaProfil ? (
        <AttendanceScanner sesi={r.data.sesi.map((s) => ({ id: s.id, judul: s.judul, mulai: s.mulai.toISOString(), sudahTercatat: s.sudahTercatat === "Hadir" || s.sudahTercatat === "Terlambat" ? s.sudahTercatat : null }))} />
      ) : (
        <EmptyState title="Profil Anggota belum tertaut" description="Akun ini belum terhubung ke buku induk sehingga presensi belum dapat dicatat. Hubungi Sekretaris." />
      )}
    </>
  );
}
