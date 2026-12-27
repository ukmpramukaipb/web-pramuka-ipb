/**
 * Pemuatan SessionUser tanpa dependensi `next/headers` sehingga dapat dipakai middleware
 * (runtime Node.js) maupun Server Component. Selalu membaca Peran aktif dari basis data
 * pada setiap pemanggilan (Req 2.2).
 */
import { and, eq, gt, isNull, lte, or, sql } from "drizzle-orm";
import { DEMO_BIDANG_HUMINFO_ID, type DemoUser } from "@/lib/auth/demo-users";
import { getDb } from "@/lib/db/client";
import { anggota, appUser, bidang, kegiatan, pengaturanSistem, peranAssignment } from "@/lib/db/schema";
import type { Role } from "./roles";
import type { RoleAssignment, SessionUser } from "./types";

function uniqueRoles(assignments: readonly RoleAssignment[]): Role[] {
  return [...new Set(assignments.map((a) => a.role))];
}

/** SessionUser dari akun demo statis (mode demo). */
export function demoSessionUser(user: DemoUser): SessionUser {
  const assignments: RoleAssignment[] = user.roles.map((r) => ({
    role: r.role,
    bidangKode: r.bidangKode ?? null,
    bidangId: r.bidangKode === "huminfo" ? DEMO_BIDANG_HUMINFO_ID : null,
  }));
  const roles = uniqueRoles(assignments);
  return {
    id: user.id,
    email: user.email,
    nama: user.nama,
    anggotaId: roles.includes("Anggota") ? user.id : null,
    assignments,
    roles,
    kegiatanIds: user.kegiatanIds ?? [],
    demo: true,
  };
}

/**
 * SessionUser dari basis data (mode Supabase). `null` bila akun tidak ada di `app_user`
 * atau berstatus nonaktif (Req 1.1: hanya akun aktif).
 */
export async function loadSessionUserFromDb(userId: string): Promise<SessionUser | null> {
  const db = getDb();
  const [account] = await db
    .select({ id: appUser.id, email: appUser.email, status: appUser.status })
    .from(appUser)
    .where(eq(appUser.id, userId))
    .limit(1);
  if (!account || account.status !== "aktif") return null;

  // Peran aktif: mulai <= hari ini dan (selesai kosong atau selesai > hari ini). Sama dengan current_roles() di RLS.
  const [assignmentRows, profileRows] = await Promise.all([
    db
      .select({ role: peranAssignment.role, bidangId: peranAssignment.bidangId, bidangKode: bidang.kode })
      .from(peranAssignment)
      .leftJoin(bidang, eq(bidang.id, peranAssignment.bidangId))
      .where(
        and(
          eq(peranAssignment.userId, userId),
          lte(peranAssignment.mulai, sql`current_date`),
          or(isNull(peranAssignment.selesai), gt(peranAssignment.selesai, sql`current_date`)),
        ),
      ),
    db.select({ id: anggota.id, nama: anggota.nama }).from(anggota).where(eq(anggota.userId, userId)).limit(1),
  ]);

  const profile = profileRows[0];
  const assignments: RoleAssignment[] = assignmentRows.map((r) => ({ role: r.role, bidangId: r.bidangId, bidangKode: r.bidangKode ?? null }));
  const roles = uniqueRoles(assignments);

  let kegiatanIds: string[] = [];
  if (profile && roles.includes("Ketua_Reka_Kerja")) {
    const rows = await db.select({ id: kegiatan.id }).from(kegiatan).where(eq(kegiatan.ketuaRekaId, profile.id));
    kegiatanIds = rows.map((r) => r.id);
  }

  // Akun tanpa data Anggota (Pembina, Admin): nama yang diketik saat akun dibuat (`nama_akun`,
  // lihat lib/services/organisasi/repo.ts), baru kemudian bagian depan email.
  let namaTampil: string | null = profile?.nama ?? null;
  if (!namaTampil) {
    const [baris] = await db.select({ nilai: pengaturanSistem.nilai }).from(pengaturanSistem).where(eq(pengaturanSistem.kunci, "nama_akun")).limit(1);
    const peta = baris?.nilai && typeof baris.nilai === "object" ? (baris.nilai as Record<string, unknown>) : {};
    const n = peta[account.id];
    namaTampil = typeof n === "string" && n.trim() ? n.trim() : null;
  }

  return {
    id: account.id,
    email: account.email,
    nama: namaTampil ?? account.email.split("@")[0] ?? account.email,
    anggotaId: profile?.id ?? null,
    assignments,
    roles,
    kegiatanIds,
    demo: false,
  };
}
