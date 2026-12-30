import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AnggotaForm } from "@/components/anggota/AnggotaForm";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { authorize } from "@/lib/authz/guard";
import { requirePortalUser } from "@/lib/authz/session";
import { detailAnggota } from "@/lib/services/anggota";
import { TidakDitemukanError } from "@/lib/services/errors";
import { muatHalaman } from "@/lib/services/guard-page";
import { hariIni } from "@/lib/services/organisasi/types";

export const metadata: Metadata = { title: "Ubah Anggota" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const user = await requirePortalUser("pengurus");
  let r;
  try {
    r = await muatHalaman(async () => {
      await authorize(user, "anggota.tulis", { anggotaId: null });
      return detailAnggota(user, id);
    });
  } catch (error) {
    if (error instanceof TidakDitemukanError) notFound();
    throw error;
  }
  if (!r.ok) return <AccessDenied what="pengubahan data anggota" />;
  const a = r.data.anggota;
  if (a.status === "alumni") notFound();
  return (
    <>
      <PageHeader
        title={`Ubah data ${a.nama}`}
        breadcrumbs={crumbsFor("pengurus", "/pengurus/anggota", [{ title: a.nama, href: `/pengurus/anggota/${a.id}` }, { title: "Ubah" }])}
      />
      <div className="max-w-3xl">
        <AnggotaForm
          mode="ubah"
          bidang={r.data.bidangAktif.map((b) => ({ value: b.id, label: b.nama }))}
          hariIni={hariIni()}
          kesehatan={r.data.boleh.kesehatan}
          nilai={{
            id: a.id,
            nama: a.nama,
            nim: a.nim ?? "",
            jenisKelamin: a.jenisKelamin,
            racana: a.racana,
            fakultas: a.fakultas ?? "",
            angkatan: a.angkatan ? String(a.angkatan) : "",
            kontak: a.kontak ?? "",
            email: a.email ?? "",
            bidangId: a.bidangId,
            status: a.status,
            tempatLahir: a.tempatLahir ?? null,
            tanggalLahir: a.tanggalLahir ?? null,
            agama: a.agama ?? null,
            alamatDomisili: a.alamatDomisili ?? null,
            kontakDaruratNama: a.kontakDaruratNama ?? null,
            kontakDaruratHubungan: a.kontakDaruratHubungan ?? null,
            kontakDaruratTelepon: a.kontakDaruratTelepon ?? null,
            // Hanya terisi bila pembaca berizin `anggota.kesehatan` (detailAnggota sudah membuangnya bila tidak).
            golonganDarah: a.golonganDarah ?? null,
            catatanKesehatan: a.catatanKesehatan ?? null,
          }}
        />
      </div>
    </>
  );
}
