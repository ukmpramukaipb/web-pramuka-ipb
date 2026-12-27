import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { findDemoUserById } from "@/lib/auth/demo-users";
import { ACTIVITY_COOKIE, checkActivityToken, DEMO_SESSION_COOKIE, readDemoSessionToken } from "@/lib/auth/session-tokens";
import { authMode, authSecret } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import type { PortalKey } from "@/lib/navigation";
import { terapkanPeranDemo } from "@/lib/services/organisasi/demo-session";
import { canAccessPortal } from "./portals";
import { demoSessionUser, loadSessionUserFromDb } from "./session-core";
import type { SessionUser } from "./types";

/**
 * Pengguna yang sedang login, atau `null`. Peran dibaca ulang dari `peran_assignment` pada
 * SETIAP request; `cache()` React hanya berlaku dalam satu request (tidak lintas request).
 * Cookie aktivitas juga diperiksa di sini (selain di middleware) sebagai pertahanan berlapis.
 */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  // Baca cookie lebih dulu di semua mode agar halaman portal selalu dinamis (tidak di-prerender saat build).
  const jar = await cookies();
  const mode = authMode();
  if (mode === "unconfigured") return null;
  const secret = authSecret();
  const now = Date.now();

  if (mode === "demo") {
    const demoId = await readDemoSessionToken(jar.get(DEMO_SESSION_COOKIE)?.value, secret);
    const demoUser = demoId ? findDemoUserById(demoId) : undefined;
    if (!demoUser) return null;
    const activity = await checkActivityToken(jar.get(ACTIVITY_COOKIE)?.value, demoUser.id, now, secret);
    // Peran demo dibaca ulang dari data demo setiap request (Req 2.2; lihat terapkanPeranDemo).
    return activity.status === "valid" ? terapkanPeranDemo(demoSessionUser(demoUser)) : null;
  }

  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) return null;
  const activity = await checkActivityToken(jar.get(ACTIVITY_COOKIE)?.value, data.user.id, now, secret);
  if (activity.status !== "valid") return null;
  return loadSessionUserFromDb(data.user.id);
});

/** Wajib login; tanpa sesi → /login. */
export async function requireSessionUser(nextPath?: string): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(nextPath ? `/login?next=${encodeURIComponent(nextPath)}` : "/login");
  return user;
}

/**
 * Pertahanan berlapis untuk layout portal. Middleware sudah menolak dengan 403 + audit;
 * bila tetap lolos (mis. middleware dinonaktifkan), arahkan ke halaman akses ditolak.
 */
export async function requirePortalUser(portal: PortalKey): Promise<SessionUser> {
  const user = await requireSessionUser(`/${portal}`);
  if (!canAccessPortal(user.roles, portal)) redirect("/akses-ditolak");
  return user;
}
