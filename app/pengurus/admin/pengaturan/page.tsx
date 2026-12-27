import type { Metadata } from "next";
import Link from "next/link";
import { KeaktifanForm } from "@/components/admin/PengaturanForms";
import { JadwalPendaftaranForm, PendaftaranToggle } from "@/components/anggota/PendaftarPanel";
import { crumbsFor } from "@/components/patterns/crumbs";
import { PageHeader } from "@/components/patterns/PageHeader";
import { Separator } from "@/components/ui/separator";
import { ambilJadwalPendaftaran } from "@/lib/services/anggota/pendaftaran";
import { ambilPengaturan, hariIni } from "@/lib/services/organisasi";

export const metadata: Metadata = { title: "Pendaftaran & Keaktifan" };

export default async function Page() {
  const [p, jadwal] = await Promise.all([ambilPengaturan(), ambilJadwalPendaftaran()]);
  return (
    <>
      <PageHeader
        title="Pendaftaran & keaktifan"
        description="Buka atau tutup pendaftaran anggota baru, lalu atur cara Skor Keaktifan dihitung. Perubahan tercatat di Log Audit."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/admin/pengaturan")}
      />
      <section aria-labelledby="judul-pendaftaran" className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 id="judul-pendaftaran" className="text-lg font-semibold text-foreground">
            Pendaftaran Tamu Racana
          </h2>
          <p className="text-sm text-muted-foreground">
            Daftar orang yang sudah mendaftar ada di{" "}
            <Link href="/pengurus/anggota/pendaftar" className="font-medium text-primary underline underline-offset-4">
              Anggota → Pendaftar
            </Link>
            .
          </p>
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <PendaftaranToggle dibuka={p.pendaftaranDibuka} jadwal={jadwal} />
          <JadwalPendaftaranForm jadwal={jadwal} hariIni={hariIni()} />
        </div>
      </section>
      <Separator className="my-8" />
      <section aria-labelledby="judul-keaktifan" className="flex flex-col gap-4">
        <h2 id="judul-keaktifan" className="text-lg font-semibold text-foreground">
          Skor Keaktifan
        </h2>
        <KeaktifanForm ambang={p.ambangTidakAktif} jendela={p.jendelaPenilaianHari} bobot={p.bobot} />
      </section>
    </>
  );
}
