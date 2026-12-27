import { ClipboardCheck } from "lucide-react";
import type { Metadata } from "next";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatCard } from "@/components/patterns/StatCard";
import { UnggahLpjDialog } from "@/components/dokumen/DokumenAksi";
import { TandaiSelesaiButton } from "@/components/tugas/TugasAksi";
import { TugasKartu } from "@/components/tugas/TugasKartu";
import { requirePortalUser } from "@/lib/authz/session";
import { jenisLpjDariJudulTugas } from "@/lib/domain/dokumen";
import { muatHalaman } from "@/lib/services/guard-page";
import { tugasSaya } from "@/lib/services/tugas";

export const metadata: Metadata = { title: "Tugas Saya" };

export default async function Page() {
  const user = await requirePortalUser("anggota");
  const now = new Date();
  const r = await muatHalaman(() => tugasSaya(user, now));
  if (!r.ok) return <AccessDenied what="halaman tugas" backHref="/anggota" />;
  const d = r.data;
  const perlu = d.items.filter((t) => t.status === "Baru" || t.status === "Terlambat");

  return (
    <>
      <PageHeader
        title="Tugas saya"
        description="Tugas dari pengurus beserta tenggatnya. Tandai selesai setelah dikerjakan; pemberi tugas akan memverifikasinya."
        breadcrumbs={crumbsFor("anggota", "/anggota/tugas")}
      />
      {!d.punyaProfil ? (
        <EmptyState icon={ClipboardCheck} title="Profil Anggota belum tertaut" description="Akun ini belum terhubung ke buku induk sehingga tugas belum dapat ditampilkan. Hubungi Sekretaris." />
      ) : (
        <div className="flex flex-col gap-8">
          <section aria-labelledby="judul-ringkasan" className="flex flex-col gap-3">
            <h2 id="judul-ringkasan" className="text-base font-semibold text-foreground">
              Kinerja {d.jendelaHari} hari terakhir
            </h2>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <StatCard label="Tugas diterima" value={String(d.ringkasan!.diterima)} />
              <StatCard label="Selesai tepat waktu" value={String(d.ringkasan!.selesaiTepatWaktu)} />
              <StatCard label="Selesai terlambat" value={String(d.ringkasan!.selesaiTerlambat)} />
              <StatCard label="Belum selesai" value={String(d.ringkasan!.belumSelesai)} />
            </div>
          </section>

          <section aria-labelledby="judul-daftar" className="flex flex-col gap-3">
            <h2 id="judul-daftar" className="text-base font-semibold text-foreground">
              Daftar tugas
              {perlu.length > 0 ? <span className="nums ml-2 text-sm font-normal text-muted-foreground">{perlu.length} perlu dikerjakan</span> : null}
            </h2>
            {d.items.length === 0 ? (
              <EmptyState icon={ClipboardCheck} title="Belum ada tugas" description="Tugas yang diberikan pengurus kepada Anda akan tampil di sini." />
            ) : (
              <ul className="flex flex-col divide-y divide-border rounded-xl bg-card ring-1 ring-foreground/10">
                {d.items.map((t) => (
                  <TugasKartu key={t.id} item={t} now={now} aksi={t.status === "Baru" || t.status === "Terlambat" ? jenisLpjDariJudulTugas(t.judul) ? <UnggahLpjDialog tugasId={t.id} judul={t.judul} /> : <TandaiSelesaiButton id={t.id} judul={t.judul} /> : null} />
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </>
  );
}
