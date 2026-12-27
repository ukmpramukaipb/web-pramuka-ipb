import type { EmailOtpType } from "@supabase/supabase-js";
import { type NextRequest, NextResponse } from "next/server";
import { createResetToken, RESET_TTL_MS } from "@/lib/auth/reset-token";
import { ACTIVITY_COOKIE, createActivityToken, RESET_SESSION_COOKIE, sessionCookieOptions } from "@/lib/auth/session-tokens";
import { authMode, authSecret } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

/** Jenis tautan email Supabase yang diterima. `recovery` = lupa sandi; lainnya = akun baru/undangan. */
const JENIS: readonly EmailOtpType[] = ["recovery", "invite", "magiclink", "signup", "email"];
const TUJUAN = ["/reset-sandi", "/buat-sandi"] as const;
type Tujuan = (typeof TUJUAN)[number];

function tujuanUntuk(jenis: string | null, next: string | null): Tujuan {
  if (next && (TUJUAN as readonly string[]).includes(next)) return next as Tujuan;
  return jenis === "recovery" ? "/reset-sandi" : "/buat-sandi";
}

/**
 * Tujuan tautan email Supabase (undangan akun dan atur ulang sandi). Menukar `token_hash` (atau `code`
 * PKCE) menjadi sesi — Supabase menolak token kedaluwarsa atau yang sudah dipakai — lalu memasang
 * cookie sekali pakai berumur 60 menit dan mengarahkan ke /buat-sandi (undangan) atau /reset-sandi.
 *
 * Templat email bawaan Supabase mengirim token di bagian `#` URL yang tidak terbaca server; untuk itu
 * permintaan tanpa token diteruskan ke /tautan yang membacanya di peramban.
 */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const jenis = url.searchParams.get("type");
  const tujuan = tujuanUntuk(jenis, url.searchParams.get("next"));
  const gagal = (alasan = "tautan") =>
    NextResponse.redirect(new URL(tujuan === "/buat-sandi" ? `/buat-sandi?galat=${alasan}` : `/lupa-sandi?galat=${alasan}`, url));
  if (authMode() !== "supabase") return gagal();

  // Supabase menolak tautan sebelum sampai di sini (mis. kedaluwarsa) dan menambahkan error_code.
  if (url.searchParams.get("error_code") || url.searchParams.get("error")) return gagal("tautan");

  const tokenHash = url.searchParams.get("token_hash");
  const code = url.searchParams.get("code");
  if (!tokenHash && !code) {
    // Kemungkinan token ada di fragmen (#access_token=…); peramban mempertahankannya saat dialihkan.
    return NextResponse.redirect(new URL(`/tautan?next=${tujuan}`, url));
  }

  const supabase = await createSupabaseServerClient();
  let userId: string | undefined;
  if (tokenHash && JENIS.includes((jenis ?? "") as EmailOtpType)) {
    const { data, error } = await supabase.auth.verifyOtp({ type: jenis as EmailOtpType, token_hash: tokenHash });
    if (!error) userId = data.user?.id;
  } else if (code) {
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) userId = data.user?.id;
  }
  if (!userId) return gagal();

  const secret = authSecret();
  const now = Date.now();
  const res = NextResponse.redirect(new URL(tujuan, url));
  res.cookies.set(RESET_SESSION_COOKIE, await createResetToken(userId, now, secret, crypto.randomUUID()), sessionCookieOptions(RESET_TTL_MS));
  res.cookies.set(ACTIVITY_COOKIE, await createActivityToken(userId, now, secret), sessionCookieOptions());
  return res;
}
