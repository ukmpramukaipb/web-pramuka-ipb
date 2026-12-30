import { type NextRequest, NextResponse } from "next/server";
import { writeAccessDenied } from "@/lib/audit";
import { findDemoUserById } from "@/lib/auth/demo-users";
import { HEADER_ALASAN_SESI, JALUR_DETAK } from "@/lib/auth/penjaga-sesi";
import { PENANDA_MASUK } from "@/lib/auth/sesi-publik";
import {
  ACTIVITY_COOKIE,
  checkActivityToken,
  createActivityToken,
  DEMO_SESSION_COOKIE,
  markerCookieOptions,
  needsActivityRefresh,
  readDemoSessionToken,
  sessionCookieOptions,
} from "@/lib/auth/session-tokens";
import { canAccessPortal, portalForPath, postLoginPath } from "@/lib/authz/portals";
import { demoSessionUser, loadSessionUserFromDb } from "@/lib/authz/session-core";
import type { SessionUser } from "@/lib/authz/types";
import { authMode, authSecret } from "@/lib/env";
import { copyCookies, createSupabaseMiddlewareClient } from "@/lib/supabase/middleware";

/**
 * Gerbang sesi dan Peran untuk portal (design: "Alur request dan penegakan akses").
 *  1. Sesi tanpa aktivitas > 30 menit → diakhiri (Req 1.5).
 *  2. Portal tanpa sesi → redirect /login?next=… .
 *  3. Peran tidak mengizinkan portal → 403 + Log_Audit (Req 2.3).
 *  4. /login dengan sesi aktif → redirect ke portal Peran utama (Req 1.1).
 *  5. `JALUR_DETAK` (/api/sesi/aktif): POST = detak `PenjagaSesi` (204 bila sesi sah dan diperpanjang, 401 bila
 *     tidak; sesi kedaluwarsa tidak pernah dihidupkan lagi), DELETE = akhiri sesi perangkat ini (204).
 * Peran dibaca dari basis data pada setiap request (Req 2.2), maka runtime Node.js.
 */
export const config = {
  runtime: "nodejs",
  // Nilai matcher harus literal (dianalisis saat build); "/api/sesi/aktif" = JALUR_DETAK.
  matcher: ["/anggota/:path*", "/pengurus/:path*", "/pembina/:path*", "/login", "/api/sesi/aktif"],
};

function loginRedirect(request: NextRequest, reason?: string): NextResponse {
  const url = new URL("/login", request.url);
  const portalPath = request.nextUrl.pathname;
  if (portalPath !== "/login") url.searchParams.set("next", portalPath + request.nextUrl.search);
  if (reason) url.searchParams.set("alasan", reason);
  return NextResponse.redirect(url);
}

/** Respons tanpa isi dan tanpa cache untuk `JALUR_DETAK`. */
function tanpaIsi(status: 204 | 401 | 405, extra?: Record<string, string>): NextResponse {
  return new NextResponse(null, { status, headers: { "Cache-Control": "no-store", ...extra } });
}

export async function middleware(request: NextRequest) {
  const mode = authMode();
  const pathname = request.nextUrl.pathname;
  const portal = portalForPath(pathname);
  const detak = pathname === JALUR_DETAK;

  if (detak && request.method !== "POST" && request.method !== "DELETE") return tanpaIsi(405, { Allow: "POST, DELETE" });
  if (mode === "unconfigured") {
    if (detak) return tanpaIsi(request.method === "DELETE" ? 204 : 401);
    return portal ? loginRedirect(request) : NextResponse.next();
  }

  const secret = authSecret();
  const now = Date.now();
  let base = NextResponse.next({ request });
  let identityId: string | null = null;
  let demoToken: string | null = null;
  let loadUser: () => Promise<SessionUser | null> = async () => null;
  let endSession: (scope: "local" | "global") => Promise<void> = async () => {};

  if (mode === "demo") {
    const token = request.cookies.get(DEMO_SESSION_COOKIE)?.value;
    const demoId = await readDemoSessionToken(token, secret);
    const demoUser = demoId ? findDemoUserById(demoId) : undefined;
    if (demoUser) {
      identityId = demoUser.id;
      demoToken = token ?? null;
      loadUser = async () => demoSessionUser(demoUser);
    }
  } else {
    const { supabase, response } = createSupabaseMiddlewareClient(request);
    const { data } = await supabase.auth.getUser();
    base = response();
    if (data.user) {
      const userId = data.user.id;
      identityId = userId;
      loadUser = () => loadSessionUserFromDb(userId);
      endSession = async (scope) => {
        await supabase.auth.signOut({ scope });
        base = response();
      };
    }
  }

  /** Tempel cookie Supabase yang disegarkan + cookie aktivitas pada respons akhir. */
  let activityToken: string | null = null;
  const finish = (res: NextResponse): NextResponse => {
    copyCookies(base, res);
    if (activityToken) {
      res.cookies.set(ACTIVITY_COOKIE, activityToken, sessionCookieOptions());
      res.cookies.set(PENANDA_MASUK, "1", markerCookieOptions());
      // Cookie sesi demo berumur sama dengan batas idle, jadi ikut diperpanjang bersama cookie aktivitas.
      if (demoToken) res.cookies.set(DEMO_SESSION_COOKIE, demoToken, sessionCookieOptions());
    }
    return res;
  };
  const terminate = async (reason: "sesi-berakhir" | "akun-nonaktif", akhir?: NextResponse): Promise<NextResponse> => {
    // Batas idle dihitung per peramban, jadi hanya sesi perangkat ini yang diakhiri; akun nonaktif keluar di semua perangkat.
    await endSession(reason === "sesi-berakhir" ? "local" : "global");
    const res = finish(akhir ?? (detak ? tanpaIsi(401, { [HEADER_ALASAN_SESI]: reason }) : portal ? loginRedirect(request, reason) : NextResponse.next({ request })));
    res.cookies.delete(ACTIVITY_COOKIE);
    res.cookies.delete(DEMO_SESSION_COOKIE);
    res.cookies.delete(PENANDA_MASUK);
    return res;
  };

  // PenjagaSesi: layar ditinggal melewati batas idle → akhiri sesi di perangkat ini.
  if (detak && request.method === "DELETE") return terminate("sesi-berakhir", tanpaIsi(204));

  if (identityId) {
    const activity = await checkActivityToken(request.cookies.get(ACTIVITY_COOKIE)?.value, identityId, now, secret);
    if (activity.status !== "valid") return terminate("sesi-berakhir");
    // Panggilan Server Action (header `Next-Action`) bisa terjadi tanpa pengguna, mis. muat ulang notifikasi
    // di latar belakang, jadi tidak dihitung aktivitas. Interaksi nyata dihitung lewat detak PenjagaSesi.
    const latar = request.headers.has("next-action");
    if (detak || (!latar && needsActivityRefresh(activity.lastActiveMs, now))) activityToken = await createActivityToken(identityId, now, secret);
  }

  if (detak) {
    if (!identityId) return finish(tanpaIsi(401));
    const user = await loadUser();
    if (!user) return terminate("akun-nonaktif");
    return finish(tanpaIsi(204));
  }

  if (pathname === "/login") {
    if (!identityId) return finish(NextResponse.next({ request }));
    const user = await loadUser();
    if (!user) return terminate("akun-nonaktif");
    return finish(NextResponse.redirect(new URL(postLoginPath(user.roles, request.nextUrl.searchParams.get("next")), request.url)));
  }

  if (!portal) return finish(base);
  if (!identityId) return finish(loginRedirect(request));

  const user = await loadUser();
  if (!user) return terminate("akun-nonaktif");

  if (!canAccessPortal(user.roles, portal)) {
    await writeAccessDenied({ pelakuId: user.id, path: pathname });
    return finish(NextResponse.rewrite(new URL("/akses-ditolak", request.url), { status: 403 }));
  }

  return finish(base);
}
