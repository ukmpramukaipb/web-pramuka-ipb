"use server";

import { eq } from "drizzle-orm";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { timingSafeEqual } from "node:crypto";
import { writeAudit } from "@/lib/audit";
import { postLoginPath } from "@/lib/authz/portals";
import { loadSessionUserFromDb } from "@/lib/authz/session-core";
import type { Role } from "@/lib/authz/roles";
import { getDb } from "@/lib/db/client";
import { appUser } from "@/lib/db/schema";
import { authMode, authSecret, siteUrl } from "@/lib/env";
import { PESAN_GALAT_UMUM, terjemahkanGalatAuth } from "@/lib/supabase/galat";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { firstFieldErrors, forgotPasswordSchema, LOGIN_GENERIC_ERROR, loginSchema, resetPasswordSchema } from "@/lib/validation/auth";
import { DEMO_PASSWORD, findDemoUserByEmail } from "./demo-users";
import type { AuthFormState } from "./form-state";
import { dbAttemptStore, type LoginAttemptStore, memoryAttemptStore } from "./login-attempts";
import { isLocked, recordFailure, recordSuccess, remainingLockMinutes } from "./lockout";
import { usedResetNonces } from "./reset-nonces";
import { createResetToken, RESET_TTL_MS, verifyResetToken } from "./reset-token";
import {
  ACTIVITY_COOKIE,
  createActivityToken,
  createDemoSessionToken,
  DEMO_SESSION_COOKIE,
  RESET_SESSION_COOKIE,
  sessionCookieOptions,
} from "./session-tokens";

const NOT_CONFIGURED = "Layanan masuk belum dikonfigurasi. Hubungi Admin Sistem.";

function lockMessage(minutes: number): string {
  return `Terlalu banyak percobaan masuk. Demi keamanan, coba lagi dalam ${minutes} menit atau atur ulang kata sandi.`;
}

function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

async function startSessionCookies(userId: string, demo: boolean): Promise<void> {
  const jar = await cookies();
  const secret = authSecret();
  const now = Date.now();
  jar.set(ACTIVITY_COOKIE, await createActivityToken(userId, now, secret), sessionCookieOptions());
  if (demo) jar.set(DEMO_SESSION_COOKIE, await createDemoSessionToken(userId, now, secret), sessionCookieOptions());
}

async function clearSessionCookies(): Promise<void> {
  const jar = await cookies();
  for (const name of [ACTIVITY_COOKIE, DEMO_SESSION_COOKIE, RESET_SESSION_COOKIE]) jar.delete(name);
}

/** Login (Req 1.1–1.3). */
export async function masuk(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = loginSchema.safeParse({
    email: formData.get("email") ?? "",
    password: formData.get("password") ?? "",
    next: formData.get("next") || undefined,
  });
  const rawEmail = String(formData.get("email") ?? "");
  if (!parsed.success) {
    return { status: "error", message: "Periksa kembali isian yang ditandai.", fieldErrors: firstFieldErrors(parsed.error), email: rawEmail };
  }
  const { email, password, next } = parsed.data;
  const mode = authMode();
  if (mode === "unconfigured") return { status: "error", message: NOT_CONFIGURED, email };

  const store: LoginAttemptStore = mode === "demo" ? memoryAttemptStore : dbAttemptStore;
  const now = new Date();
  const lockState = await store.get(email);
  if (isLocked(lockState, now)) {
    return { status: "error", message: lockMessage(remainingLockMinutes(lockState, now)), email };
  }

  let signedIn: { userId: string; roles: readonly Role[] } | null = null;
  if (mode === "demo") {
    const demoUser = findDemoUserByEmail(email);
    if (demoUser && safeEqual(password, DEMO_PASSWORD)) {
      signedIn = { userId: demoUser.id, roles: demoUser.roles.map((r) => r.role) };
    }
  } else {
    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (!error && data.user) {
      const user = await loadSessionUserFromDb(data.user.id);
      if (user) signedIn = { userId: user.id, roles: user.roles };
      else await supabase.auth.signOut(); // akun nonaktif / belum terdaftar di app_user
    }
  }

  if (!signedIn) {
    const nextState = recordFailure(lockState, now);
    await store.save(email, nextState);
    if (isLocked(nextState, now)) {
      await writeAudit({ pelakuId: null, aksi: "akun_dikunci", entitas: "akun", entitasId: email, sesudah: { lockedUntil: nextState.lockedUntil } }).catch(
        (e) => console.error("[audit] gagal mencatat akun_dikunci", e),
      );
      return { status: "error", message: lockMessage(remainingLockMinutes(nextState, now)), email };
    }
    return { status: "error", message: LOGIN_GENERIC_ERROR, email };
  }

  await store.save(email, recordSuccess());
  if (mode === "supabase") {
    await getDb().update(appUser).set({ lastLoginAt: now }).where(eq(appUser.id, signedIn.userId));
  }
  await startSessionCookies(signedIn.userId, mode === "demo");
  redirect(postLoginPath(signedIn.roles, next));
}

/** Logout. */
export async function keluar(): Promise<void> {
  if (authMode() === "supabase") {
    const supabase = await createSupabaseServerClient();
    await supabase.auth.signOut();
  }
  await clearSessionCookies();
  redirect("/login?keluar=1");
}

const RESET_SENT =
  "Jika email tersebut terdaftar, tautan pengaturan ulang sudah kami kirim. Tautan berlaku 60 menit dan hanya dapat dipakai satu kali.";

/** Minta tautan reset (Req 1.4). Respons selalu sama agar tidak membocorkan email terdaftar. */
export async function mintaResetSandi(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = forgotPasswordSchema.safeParse({ email: formData.get("email") ?? "" });
  if (!parsed.success) {
    return { status: "error", message: "Periksa kembali isian yang ditandai.", fieldErrors: firstFieldErrors(parsed.error), email: String(formData.get("email") ?? "") };
  }
  const { email } = parsed.data;
  const mode = authMode();
  if (mode === "unconfigured") return { status: "error", message: NOT_CONFIGURED, email };

  if (mode === "demo") {
    const demoUser = findDemoUserByEmail(email);
    if (!demoUser) return { status: "success", message: RESET_SENT, email };
    const token = await createResetToken(demoUser.id, Date.now(), authSecret(), crypto.randomUUID());
    return { status: "success", message: RESET_SENT, email, demoLink: `/reset-sandi?token=${encodeURIComponent(token)}` };
  }

  const supabase = await createSupabaseServerClient();
  // Masa berlaku 60 menit & sekali pakai ditegakkan Supabase Auth (Email OTP expiry = 3600 dtk, lihat README).
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${siteUrl()}/auth/konfirmasi?next=/reset-sandi` });
  if (error) console.error("[auth] resetPasswordForEmail gagal", error.message);
  return { status: "success", message: RESET_SENT, email };
}

const LINK_INVALID: Record<"invalid" | "expired" | "used", string> = {
  invalid: "Tautan pengaturan ulang tidak valid. Minta tautan baru.",
  expired: "Tautan pengaturan ulang sudah kedaluwarsa (lebih dari 60 menit). Minta tautan baru.",
  used: "Tautan pengaturan ulang sudah pernah dipakai. Minta tautan baru.",
};

/** Simpan kata sandi baru dari tautan reset (Req 1.4). */
export async function aturUlangSandi(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = resetPasswordSchema.safeParse({
    password: formData.get("password") ?? "",
    konfirmasi: formData.get("konfirmasi") ?? "",
    token: formData.get("token") || undefined,
  });
  if (!parsed.success) {
    return { status: "error", message: "Periksa kembali isian yang ditandai.", fieldErrors: firstFieldErrors(parsed.error) };
  }
  const mode = authMode();
  if (mode === "unconfigured") return { status: "error", message: NOT_CONFIGURED };
  const secret = authSecret();
  const now = Date.now();

  if (mode === "demo") {
    const used = usedResetNonces();
    const check = await verifyResetToken(parsed.data.token, now, secret, (n) => used.has(n));
    if (!check.ok) return { status: "error", message: LINK_INVALID[check.reason] };
    used.add(check.nonce);
    return {
      status: "success",
      message: `Kata sandi berhasil diubah. Mode demo tidak menyimpan kata sandi baru; tetap masuk dengan "${DEMO_PASSWORD}".`,
    };
  }

  // Mode Supabase: sesi pemulihan dibuat /auth/konfirmasi + cookie reset sekali pakai (60 menit).
  const jar = await cookies();
  const check = await verifyResetToken(jar.get(RESET_SESSION_COOKIE)?.value, now, secret, () => false);
  const supabase = await createSupabaseServerClient();
  const { data } = await supabase.auth.getUser();
  if (!check.ok || !data.user || data.user.id !== check.userId) {
    jar.delete(RESET_SESSION_COOKIE);
    return { status: "error", message: LINK_INVALID[check.ok ? "invalid" : check.reason] };
  }
  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    const pesan = terjemahkanGalatAuth(error);
    const soalSandi = error.code === "weak_password" || error.code === "same_password";
    return {
      status: "error",
      message: pesan.startsWith(PESAN_GALAT_UMUM) ? "Kata sandi belum dapat disimpan. Coba lagi beberapa saat lagi." : pesan,
      fieldErrors: soalSandi ? { password: pesan } : undefined,
    };
  }

  jar.delete(RESET_SESSION_COOKIE);
  await writeAudit({ pelakuId: data.user.id, aksi: "ubah_sandi", entitas: "akun", entitasId: data.user.id });
  await supabase.auth.signOut();
  await clearSessionCookies();
  redirect("/login?sandi=diubah");
}

const TUJUAN_TAUTAN = ["/buat-sandi", "/reset-sandi"] as const;

/**
 * Tautan email bawaan Supabase (undangan, atur ulang) membawa token di fragmen URL (`#access_token=…`)
 * yang hanya terbaca peramban. Halaman /tautan mengirimkannya ke sini; Supabase memverifikasi token,
 * lalu cookie sekali pakai 60 menit dipasang seperti pada /auth/konfirmasi.
 */
export async function terimaSesiTautan(input: { accessToken: string; refreshToken: string; next: string | null }): Promise<{ ok: true; tujuan: string } | { ok: false; pesan: string }> {
  if (authMode() !== "supabase") return { ok: false, pesan: "Tautan email hanya berlaku saat layanan masuk sudah dipasang." };
  const accessToken = String(input.accessToken ?? "").slice(0, 4096);
  const refreshToken = String(input.refreshToken ?? "").slice(0, 1024);
  if (!accessToken || !refreshToken) return { ok: false, pesan: "Tautan tidak lengkap. Minta tautan baru." };
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.setSession({ access_token: accessToken, refresh_token: refreshToken });
  if (error || !data.user) return { ok: false, pesan: terjemahkanGalatAuth(error ?? "Tautan tidak berlaku.") };
  const jar = await cookies();
  const now = Date.now();
  const secret = authSecret();
  jar.set(RESET_SESSION_COOKIE, await createResetToken(data.user.id, now, secret, crypto.randomUUID()), sessionCookieOptions(RESET_TTL_MS));
  jar.set(ACTIVITY_COOKIE, await createActivityToken(data.user.id, now, secret), sessionCookieOptions());
  const tujuan = TUJUAN_TAUTAN.find((t) => t === input.next) ?? "/buat-sandi";
  return { ok: true, tujuan };
}
