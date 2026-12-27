import { BookOpen, UsersRound } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { BeriPeranDialog, KelolaAkunDialog, PeranChip, TambahPenggunaDialog } from "@/components/admin/PenggunaActions";
import { crumbsFor } from "@/components/patterns/crumbs";
import { DataTable } from "@/components/patterns/DataTable";
import { PageHeader } from "@/components/patterns/PageHeader";
import { StatusBadge } from "@/components/patterns/StatusBadge";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ROLE_LABELS } from "@/lib/authz/roles";
import { requirePortalUser } from "@/lib/authz/session";
import { usesDatabase } from "@/lib/services/mode";
import { daftarPengguna, kandidatAkunAnggota } from "@/lib/services/organisasi";

export const metadata: Metadata = { title: "Pengguna & Peran" };

const COLUMNS = [
  { key: "pengguna", header: "Pengguna" },
  { key: "peran", header: "Peran berlaku", hideOnMobile: true },
  { key: "status", header: "Status", hideOnMobile: true },
  { key: "aksi", header: "Aksi", align: "right" as const, hideOnMobile: true },
];

export default async function Page({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const user = await requirePortalUser("pengurus");
  const { q } = await searchParams;
  const [{ pengguna, bidangAktif, jumlahAdmin }, kandidat] = await Promise.all([daftarPengguna(user), kandidatAkunAnggota(user)]);
  const db = usesDatabase();
  const kata = q?.trim().toLowerCase() ?? "";
  const tampil = kata ? pengguna.filter((p) => p.nama.toLowerCase().includes(kata) || p.email.toLowerCase().includes(kata)) : pengguna;
  const totalPeran = pengguna.reduce((n, p) => n + p.peran.length, 0);
  const belumMasuk = db ? pengguna.filter((p) => p.status === "aktif" && !p.terakhirMasuk).length : 0;

  return (
    <>
      <PageHeader
        title="Pengguna & Peran"
        description="Buat akun, beri atau cabut Peran, dan bantu orang yang belum menerima undangan atau lupa kata sandi. Setiap perubahan tercatat di Log Audit."
        breadcrumbs={crumbsFor("pengurus", "/pengurus/admin")}
        actions={
          <>
            <Button asChild variant="outline">
              <Link href="/pengurus/admin/peran">
                <BookOpen data-icon="inline-start" aria-hidden="true" />
                Tentang Peran
              </Link>
            </Button>
            <TambahPenggunaDialog demo={!db} kandidat={kandidat} />
          </>
        }
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="nums text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">{pengguna.length}</span> akun · <span className="font-semibold text-foreground">{totalPeran}</span> Peran berlaku ·{" "}
          <span className="font-semibold text-foreground">{pengguna.filter((p) => p.status === "nonaktif").length}</span> nonaktif
          {db ? (
            <>
              {" "}
              · <span className="font-semibold text-foreground">{belumMasuk}</span> belum pernah masuk
            </>
          ) : null}
        </p>
        {kandidat.length > 0 ? (
          <Button asChild variant="secondary" size="sm">
            <Link href="/pengurus/anggota/buat-akun">
              <UsersRound data-icon="inline-start" aria-hidden="true" />
              Buat akun untuk {kandidat.length} anggota yang belum punya
            </Link>
          </Button>
        ) : null}
      </div>
      <DataTable
        caption="Daftar pengguna dan Peran"
        columns={COLUMNS}
        total={tampil.length}
        page={1}
        pageSize={Math.max(1, tampil.length)}
        hasActiveFilters={Boolean(kata)}
        searchPlaceholder="Cari nama atau email"
        emptyTitle={kata ? "Tidak ada pengguna yang cocok" : "Belum ada pengguna"}
        emptyDescription={kata ? "Periksa ejaan nama atau email." : "Tambahkan akun pengurus dan anggota melalui tombol Tambah pengguna."}
        rows={tampil.map((p) => {
          const adminTerakhir = jumlahAdmin <= 1 && p.peran.some((r) => r.role === "Admin_Sistem");
          const peran =
            p.peran.length > 0 ? (
              <div className="flex max-w-md flex-wrap gap-1.5 whitespace-normal">
                {p.peran.map((r) => (
                  <PeranChip key={r.id} peranId={r.id} nama={p.nama} label={r.bidangNama ? `${ROLE_LABELS[r.role]} · ${r.bidangNama}` : ROLE_LABELS[r.role]} />
                ))}
              </div>
            ) : (
              <span className="text-sm text-muted-foreground">Belum ada Peran</span>
            );
          const aksi = (
            <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
              <BeriPeranDialog userId={p.id} nama={p.nama} bidang={bidangAktif} dimiliki={p.peran.map((r) => r.role)} tertaut={p.anggotaId !== null} />
              <KelolaAkunDialog
                userId={p.id}
                nama={p.nama}
                email={p.email}
                status={p.status}
                diriSendiri={p.id === user.id}
                pernahMasuk={db ? Boolean(p.terakhirMasuk) : null}
                adminTerakhir={adminTerakhir}
              />
            </div>
          );
          return {
            id: p.id,
            cells: {
              pengguna: (
                <div className="flex min-w-0 flex-col gap-0.5 whitespace-normal">
                  <span className="font-semibold text-foreground">
                    {p.nama}
                    {p.id === user.id ? <span className="ml-1.5 text-xs font-medium text-muted-foreground">(Anda)</span> : null}
                  </span>
                  <span className="text-xs break-all text-muted-foreground">{p.email}</span>
                  <span className="flex flex-wrap gap-1">
                    {p.status === "nonaktif" ? <Badge variant="neutral" className="sm:hidden">Nonaktif</Badge> : null}
                    {db && p.status === "aktif" && !p.terakhirMasuk ? <Badge variant="warning">Belum pernah masuk</Badge> : null}
                    {!p.anggotaId && !p.peran.some((r) => r.role === "Pembina" || r.role === "Admin_Sistem") ? <Badge variant="neutral">Tanpa buku induk</Badge> : null}
                  </span>
                  {/* Ponsel: Peran dan tombol di bawah nama agar tidak perlu menggeser tabel ke samping. */}
                  <div className="mt-2 flex flex-col gap-2 sm:hidden">
                    {peran}
                    {aksi}
                  </div>
                </div>
              ),
              peran,
              status: <StatusBadge domain="akun" status={p.status} />,
              aksi,
            },
          };
        })}
      />
    </>
  );
}
