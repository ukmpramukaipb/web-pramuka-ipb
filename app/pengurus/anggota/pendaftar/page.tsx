import type { Metadata } from "next";
import { LantikTamuDialog, PendaftaranToggle } from "@/components/anggota/PendaftarPanel";
import { AccessDenied } from "@/components/patterns/AccessDenied";
import { crumbsFor } from "@/components/patterns/crumbs";
import { DataTable } from "@/components/patterns/DataTable";
import { PageHeader } from "@/components/patterns/PageHeader";
import { requirePortalUser } from "@/lib/authz/session";
import { fmtWaktu, LABEL_RACANA_PENDEK } from "@/lib/format";
import { daftarPendaftar } from "@/lib/services/anggota/pendaftaran";
import { muatHalaman } from "@/lib/services/guard-page";
import { hariIni } from "@/lib/services/organisasi/types";

export const metadata: Metadata = { title: "Pendaftar" };

export default async function Page() {
  const user = await requirePortalUser("pengurus");
  const r = await muatHalaman(() => daftarPendaftar(user));
  if (!r.ok) return <AccessDenied what="daftar pendaftar" />;
  const d = r.data;
  const today = hariIni();

  return (
    <>
      <PageHeader
        title="Pendaftar"
        description="Calon Tamu Racana yang mengisi formulir di Portal Publik. Catat pelantikan untuk membuat akun dan mengirim undangan aktivasi."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/anggota/pendaftar")}
      />
      <div className="flex flex-col gap-6">
        {d.bolehAtur ? <PendaftaranToggle dibuka={d.dibuka} jadwal={d.jadwal} /> : null}
        <DataTable
          caption="Daftar pendaftar Tamu Racana"
          columns={[
            { key: "nama", header: "Nama & NIM" },
            { key: "fakultas", header: "Fakultas & angkatan", hideOnMobile: true },
            { key: "kontak", header: "Kontak", hideOnMobile: true },
            { key: "motivasi", header: "Motivasi", hideOnMobile: true },
            { key: "masuk", header: "Mendaftar", hideOnMobile: true },
            { key: "aksi", header: "Aksi", align: "right" },
          ]}
          total={d.pendaftar.length}
          page={1}
          pageSize={Math.max(d.pendaftar.length, 1)}
          emptyTitle="Belum ada pendaftar"
          emptyDescription={d.dibuka ? "Pendaftar akan muncul di sini setelah mengisi formulir di halaman Daftar." : "Pendaftaran sedang ditutup. Buka pendaftaran agar calon anggota dapat mengisi formulir."}
          rows={d.pendaftar.map((a) => ({
            id: a.id,
            cells: {
              nama: (
                <div className="flex min-w-0 flex-col">
                  <span className="font-semibold text-foreground">{a.nama}</span>
                  <span className="nums font-mono text-xs text-muted-foreground">{a.nim ?? "Tanpa NIM"}</span>
                  <span className="text-xs text-muted-foreground">{LABEL_RACANA_PENDEK[a.racana]}</span>
                </div>
              ),
              fakultas: (
                <span className="text-sm text-label">
                  {a.fakultas ?? "—"}
                  {a.angkatan ? ` · ${a.angkatan}` : ""}
                </span>
              ),
              kontak: (
                <div className="flex flex-col text-sm text-label">
                  <span className="nums">{a.kontak ?? "—"}</span>
                  <span className="break-all text-xs text-muted-foreground">{a.email ?? "Tanpa email"}</span>
                </div>
              ),
              motivasi: <span className="block max-w-xs text-sm whitespace-normal text-label">{a.motivasi ?? "—"}</span>,
              masuk: <span className="nums text-sm text-label">{fmtWaktu(a.createdAt)}</span>,
              aksi: d.bolehLantik ? <LantikTamuDialog anggotaId={a.id} nama={a.nama} email={a.email} hariIni={today} /> : <span className="text-xs text-muted-foreground">Pelantikan dicatat Sekretaris</span>,
            },
          }))}
        />
      </div>
    </>
  );
}
