import { type NextRequest, NextResponse } from "next/server";
import { writeAccessDenied } from "@/lib/audit";
import { findDemoUserById } from "@/lib/auth/demo-users";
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
 *  1. Sesi tanpa aktivitas > 7 hari → diakhiri (Req 1.5).
 *  2. Portal tanpa sesi → redirect /login?next=… .
 *  3. Peran tidak mengizinkan portal → 403 + Log_Audit (Req 2.3).
 *  4. /login dengan sesi aktif → redirect ke portal Peran utama (Req 1.1).
 * Peran dibaca dari basis data pada setiap request (Req 2.2), maka runtime Node.js.
 */
export const config = {
  runtime: "nodejs",
  matcher: ["/anggota/:path*", "/pengurus/:path*", "/pembina/:path*", "/login"],
};

function loginRedirect(request: NextRequest, reason?: string): NextResponse {
  const url = new URL("/login", request.url);
  const portalPath = request.nextUrl.pathname;
  if (portalPath !== "/login") url.searchParams.set("next", portalPath + request.nextUrl.search);
  if (reason) url.searchParams.set("alasan", reason);
  return NextResponse.redirect(url);
}

export async function middleware(request: NextRequest) {
  const mode = authMode();
  const pathname = request.nextUrl.pathname;
  const portal = portalForPath(pathname);

  if (mode === "unconfigured") {
    return portal ? loginRedirect(request) : NextResponse.next();
  }

  const secret = authSecret();
  const now = Date.now();
  let base = NextResponse.next({ request });
  let identityId: string | null = null;
  let loadUser: () => Promise<SessionUser | null> = async () => null;
  let endSession: () => Promise<void> = async () => {};

  if (mode === "demo") {
    const demoId = await readDemoSessionToken(request.cookies.get(DEMO_SESSION_COOKIE)?.value, secret);
    const demoUser = demoId ? findDemoUserById(demoId) : undefined;
    if (demoUser) {
      identityId = demoUser.id;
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
      endSession = async () => {
        await supabase.auth.signOut();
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
    }
    return res;
  };
  const terminate = async (reason: string): Promise<NextResponse> => {
    await endSession();
    const res = finish(portal ? loginRedirect(request, reason) : NextResponse.next({ request }));
    res.cookies.delete(ACTIVITY_COOKIE);
    res.cookies.delete(DEMO_SESSION_COOKIE);
    res.cookies.delete(PENANDA_MASUK);
    return res;
  };

  if (identityId) {
    const activity = await checkActivityToken(request.cookies.get(ACTIVITY_COOKIE)?.value, identityId, now, secret);
    if (activity.status !== "valid") return terminate("sesi-berakhir");
    if (needsActivityRefresh(activity.lastActiveMs, now)) activityToken = await createActivityToken(identityId, now, secret);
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
