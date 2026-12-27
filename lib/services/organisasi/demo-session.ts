/**
 * Mode demo: Peran sesi dibaca dari data demo (bukan dari definisi akun statis) pada setiap
 * request, sehingga pemberian/pencabutan Peran oleh Admin_Sistem berlaku pada request berikutnya
 * (Req 2.2). Middleware tetap memakai Peran statis untuk gerbang portal; layout portal dan
 * `authorize()` memakai hasil di sini.
 */
import type { Role } from "@/lib/authz/roles";
import type { RoleAssignment, SessionUser } from "@/lib/authz/types";
import { demoAnggota } from "../demo/seed/anggota";
import { demoOrganisasi } from "../demo/seed/organisasi";
import { hariIni, peranBerlaku } from "./types";

/** `null` bila akun dinonaktifkan Admin_Sistem. */
export function terapkanPeranDemo(user: SessionUser, now = new Date()): SessionUser | null {
  const org = demoOrganisasi();
  const akun = org.akun.find((a) => a.id === user.id);
  if (akun?.status === "nonaktif") return null;
  const tanggal = hariIni(now);
  const assignments: RoleAssignment[] = org.peran
    .filter((p) => p.userId === user.id && peranBerlaku(p, tanggal))
    .map((p) => ({ role: p.role, bidangId: p.bidangId, bidangKode: org.bidang.find((b) => b.id === p.bidangId)?.kode ?? null }));
  const roles = [...new Set(assignments.map((a) => a.role))] as Role[];
  const profil = demoAnggota().anggota.find((a) => a.userId === user.id);
  return { ...user, assignments, roles, anggotaId: profil?.id ?? null };
}
