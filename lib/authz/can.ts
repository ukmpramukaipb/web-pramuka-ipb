import { type Grant, grantFor, type Permission } from "./permissions";
import type { RoleAssignment, Scope, SessionUser } from "./types";

/** Subset SessionUser yang dibutuhkan evaluasi izin (memudahkan pengujian). */
export type AuthzSubject = Pick<SessionUser, "assignments" | "anggotaId" | "kegiatanIds">;

export class ForbiddenError extends Error {
  readonly status = 403;
  constructor(
    readonly permission: Permission,
    readonly scope?: Scope,
  ) {
    super(`Akses ditolak: ${permission}`);
    this.name = "ForbiddenError";
  }
}

function grantSatisfied(grant: Grant, assignment: RoleAssignment, user: AuthzSubject, scope: Scope | undefined): boolean {
  switch (grant) {
    case "all":
      return true;
    case "huminfo":
      return assignment.bidangKode === "huminfo";
    case "bidang":
      // Tanpa scope = cek kapabilitas ("boleh di suatu bidang"). Dengan scope = wajib cocok.
      if (scope === undefined) return assignment.bidangId !== null;
      return assignment.bidangId !== null && scope.bidangId != null && scope.bidangId === assignment.bidangId;
    case "kegiatan":
      if (scope === undefined) return true;
      return scope.kegiatanId != null && user.kegiatanIds.includes(scope.kegiatanId);
    case "self":
      if (scope === undefined) return true;
      return scope.anggotaId != null && user.anggotaId !== null && scope.anggotaId === user.anggotaId;
  }
}

/**
 * Evaluasi izin murni.
 *
 * - `can(user, perm)` tanpa scope: apakah pengguna memiliki kapabilitas ini pada scope mana pun
 *   (untuk menampilkan menu/halaman).
 * - `can(user, perm, scope)`: izin untuk data tertentu. Grant ber-scope hanya lolos bila field
 *   scope yang relevan diisi dan cocok; field kosong = ditolak (gagal tertutup).
 */
export function can(user: AuthzSubject | null | undefined, permission: Permission, scope?: Scope): boolean {
  if (!user) return false;
  return user.assignments.some((a) => {
    const grant = grantFor(permission, a.role);
    return grant !== undefined && grantSatisfied(grant, a, user, scope);
  });
}

/** Melempar ForbiddenError bila tidak berizin. Untuk pencatatan audit, pakai `authorize()`. */
export function guard(user: AuthzSubject | null | undefined, permission: Permission, scope?: Scope): void {
  if (!can(user, permission, scope)) throw new ForbiddenError(permission, scope);
}
