import type { Metadata } from "next";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { EmptyState } from "@/components/patterns/EmptyState";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { jamWIB, tanggalSingkatWIB } from "@/components/rapat/format";
import { IzinForm } from "@/components/rapat/RapatAksi";
import { requirePortalUser } from "@/lib/authz/session";
import { muatHalaman } from "@/lib/services/guard-page";
import { izinSaya } from "@/lib/services/rapat/presensi";

export const metadata: Metadata = { title: "Ajukan Izin" };

export default async function Page() {
  const user = await requirePortalUser("anggota");
  const r = await muatHalaman(() => izinSaya(user));
  if (!r.ok) return <AccessDenied what="pengajuan izin" />;
  const d = r.data;
  if (!d.punyaProfil) return <EmptyState title="Profil Anggota belum tertaut" description="Akun ini belum terhubung ke buku induk. Hubungi Sekretaris." />;
  return (
    <>
      <PageHeader title="Ajukan izin" description="Ajukan izin atau sakit sebelum rapat agar ketidakhadiran Anda tidak tercatat Alpa. Penyelenggara akan memutuskan pengajuan Anda." breadcrumbs={crumbsFor("anggota", "/anggota/presensi/izin")} />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,32rem)_minmax(0,1fr)]">
        <div className="flex flex-col gap-3">
          {d.pilihan.length === 0 ? <p className="rounded-lg bg-muted px-3 py-2.5 text-sm text-muted-foreground">Tidak ada rapat mendatang yang dapat diberi izin.</p> : null}
          <IzinForm pilihan={d.pilihan.map((p) => ({ id: p.id, judul: p.judul, label: `${p.judul} · ${tanggalSingkatWIB(p.mulai)}, ${jamWIB(p.mulai)}` }))} />
        </div>
        <section aria-labelledby="judul-izin-saya" className="flex min-w-0 flex-col gap-3">
          <h2 id="judul-izin-saya" className="text-base font-semibold text-foreground">
            Pengajuan saya
          </h2>
          {d.izin.length === 0 ? (
            <EmptyState title="Belum ada pengajuan" description="Pengajuan izin Anda dan keputusannya tampil di sini." />
          ) : (
            <ul className="flex flex-col divide-y divide-border rounded-xl bg-card ring-1 ring-foreground/10">
              {d.izin.map((i) => (
                <li key={i.id} className="flex flex-col gap-1.5 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-semibold text-foreground">{i.rapatJudul}</p>
                    <StatusBadge domain="izin" status={i.status} />
                  </div>
                  <p className="nums text-xs text-muted-foreground">
                    {i.jenis} · {tanggalSingkatWIB(i.rapatMulai)}
                  </p>
                  <p className="text-sm text-label">{i.alasan}</p>
                  {i.alasanTolak ? <p className="text-sm text-danger-text">Alasan penolakan: {i.alasanTolak}</p> : null}
                  {i.status === "Terlambat_diajukan" ? <p className="text-xs text-warning-text">Diajukan setelah sesi ditutup; penyelenggara memutuskan secara manual.</p> : null}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </>
  );
}
