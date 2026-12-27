import type { Metadata } from "next";
import { NomorSuratForm } from "@/components/admin/PengaturanForms";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { ambilPengaturan } from "@/lib/services/organisasi";

export const metadata: Metadata = { title: "Format Nomor Surat" };

export default async function Page() {
  const p = await ambilPengaturan();
  return (
    <>
      <PageHeader
        title="Format nomor surat"
        description="Format wajib memuat tepat satu {URUT} agar setiap Surat Keluar bernomor unik."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/admin/nomor-surat")}
      />
      <div className="max-w-2xl">
        {/* Urut terakhir dibaca dari modul Sekretariat (tugas Surat Keluar); sementara 0. */}
        <NomorSuratForm format={p.formatNomorSurat} urutTerakhir={0} />
      </div>
    </>
  );
}
