import { type PortalKey, portals, portalsForRoles } from "@/lib/navigation";
import { primaryRole, type Role } from "./roles";
import type { SessionUser } from "./types";

/** Portal yang diizinkan untuk pengguna; sumber data pemilih portal (Req 2.4). */
export function portalsFor(user: Pick<SessionUser, "roles"> | null | undefined): PortalKey[] {
  return user ? portalsForRoles(user.roles) : [];
}

export function canAccessPortal(roles: readonly Role[], portal: PortalKey): boolean {
  return portals[portal].roles.some((r) => roles.includes(r));
}

/** Prefiks URL → portal. `null` untuk halaman non-portal (publik, auth). */
export function portalForPath(pathname: string): PortalKey | null {
  for (const key of Object.keys(portals) as PortalKey[]) {
    const base = portals[key].basePath;
    if (pathname === base || pathname.startsWith(`${base}/`)) return key;
  }
  return null;
}

// Saat satu Peran diizinkan di beberapa portal, portal kerja diutamakan.
const PORTAL_PREFERENCE: readonly PortalKey[] = ["pembina", "pengurus", "anggota"];

/** Portal Peran utama untuk redirect pasca-login (Req 1.1). */
export function primaryPortal(roles: readonly Role[]): PortalKey | null {
  const role = primaryRole(roles);
  if (!role) return null;
  return PORTAL_PREFERENCE.find((key) => portals[key].roles.includes(role)) ?? portalsForRoles(roles)[0] ?? null;
}

/**
 * Tujuan pasca-login: `next` hanya dipakai bila path internal yang aman (bukan `//host`,
 * bukan skema) dan portalnya diizinkan; selain itu portal Peran utama.
 */
export function postLoginPath(roles: readonly Role[], next?: string | null): string {
  if (next && next.startsWith("/") && !next.startsWith("//") && !next.includes("\\")) {
    const portal = portalForPath(next.split("?")[0] ?? next);
    if (portal && canAccessPortal(roles, portal)) return next;
  }
  const portal = primaryPortal(roles);
  return portal ? portals[portal].basePath : "/akses-ditolak";
}
