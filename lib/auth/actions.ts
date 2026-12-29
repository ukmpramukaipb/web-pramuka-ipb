"use server";

import { eq } from "drizzle-orm";
import { cookies, headers } from "next/headers";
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
import { alamatKlien, ATURAN, kunciBatas, menitTunggu, nilaiBatas } from "./batas";
import { galatCaptcha, PESAN_CAPTCHA, tokenCaptcha } from "./captcha";
import { penyimpanBatas } from "./batas-store";
import { DEMO_PASSWORD, findDemoUserByEmail, findDemoUserById } from "./demo-users";
import type { AuthFormState } from "./form-state";
import { usedResetNonces } from "./reset-nonces";
import { namaCookieSesi, PENANDA_MASUK } from "./sesi-publik";
import { sesiDariTautanEmail } from "./tautan";
import { createResetToken, RESET_TTL_MS, verifyResetToken } from "./reset-token";
import {
  ACTIVITY_COOKIE,
  createActivityToken,
  createDemoSessionToken,
  DEMO_SESSION_COOKIE,
  markerCookieOptions,
  RESET_SESSION_COOKIE,
  sessionCookieOptions,
} from "./session-tokens";

const NOT_CONFIGURED = "Layanan masuk belum dikonfigurasi. Hubungi Admin Sistem.";

function lockMessage(minutes: number): string {
  return `Terlalu banyak percobaan masuk. Demi keamanan, coba lagi dalam ${minutes} menit atau atur ulang kata sandi.`;
}

function pesanJaringan(minutes: number): string {
  return `Terlalu banyak percobaan masuk yang gagal dari jaringan ini. Demi keamanan, coba lagi dalam ${minutes} menit.`;
}

const PESAN_SIBUK = "Layanan masuk sedang sibuk. Tunggu beberapa menit, lalu coba lagi.";

function pesanSalah(sisa: number): string {
  return sisa <= 2 ? `${LOGIN_GENERIC_ERROR}. Sisa ${sisa} kali percobaan sebelum dikunci sementara.` : LOGIN_GENERIC_ERROR;
}

/** Galat Supabase karena batas permintaan miliknya sendiri (bukan sandi salah): tidak dihitung sebagai gagal. */
function galatBatasSupabase(error: { status?: number; code?: string } | null): boolean {
  return Boolean(error && (error.status === 429 || error.code === "over_request_rate_limit"));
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
  jar.set(PENANDA_MASUK, "1", markerCookieOptions());
}

async function clearSessionCookies(): Promise<void> {
  const jar = await cookies();
  for (const name of [ACTIVITY_COOKIE, DEMO_SESSION_COOKIE, RESET_SESSION_COOKIE, PENANDA_MASUK]) jar.delete(name);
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

  // Batas salah sandi per akun (5 kali / 15 menit) dan per jaringan (30 kali / 15 menit). Percobaan dicatat
  // sebelum sandi diperiksa agar permintaan serentak tidak bisa menembus batas (lihat lib/auth/batas.ts).
  const store = penyimpanBatas();
  const rahasia = authSecret();
  const now = new Date();
  const kunciAkun = kunciBatas("masuk:akun", email, rahasia);
  const kunciJaringan = kunciBatas("masuk:ip", alamatKlien(await headers()), rahasia);
  const akun = await store.catat(kunciAkun, ATURAN.masukAkun, now);
  const jaringan = await store.catat(kunciJaringan, ATURAN.masukJaringan, now);
  if (!akun.hasil.diizinkan || !jaringan.hasil.diizinkan) {
    await Promise.all([store.hapus(akun.id), store.hapus(jaringan.id)]);
    const message = !akun.hasil.diizinkan ? lockMessage(menitTunggu(akun.hasil.tungguMs)) : pesanJaringan(menitTunggu(jaringan.hasil.tungguMs));
    return { status: "error", message, email };
  }

  let signedIn: { userId: string; roles: readonly Role[] } | null = null;
  if (mode === "demo") {
    const demoUser = findDemoUserByEmail(email);
    if (demoUser && safeEqual(password, DEMO_PASSWORD)) {
      signedIn = { userId: demoUser.id, roles: demoUser.roles.map((r) => r.role) };
    }
  } else {
    const supabase = await createSupabaseServerClient();
    const captchaToken = tokenCaptcha(formData);
    const { data, error } = await supabase.auth.signInWithPassword({ email, password, options: captchaToken ? { captchaToken } : undefined });
    if (galatCaptcha(error)) {
      // CAPTCHA ditolak sebelum kata sandi diperiksa: bukan tebakan sandi, jadi tidak dihitung gagal.
      await Promise.all([store.hapus(akun.id), store.hapus(jaringan.id)]);
      return { status: "error", message: PESAN_CAPTCHA, email };
    }
    if (galatBatasSupabase(error)) {
      // Batas Supabase (dihitung per alamat server), bukan kesalahan pengguna: jangan dihitung gagal.
      console.error("[auth] signInWithPassword dibatasi Supabase", error?.message);
      await Promise.all([store.hapus(akun.id), store.hapus(jaringan.id)]);
      return { status: "error", message: PESAN_SIBUK, email };
    }
    if (!error && data.user) {
      const user = await loadSessionUserFromDb(data.user.id);
      if (user) signedIn = { userId: user.id, roles: user.roles };
      else await supabase.auth.signOut(); // akun nonaktif / belum terdaftar di app_user
    }
  }

  if (!signedIn) {
    if (akun.hasil.sisa === 0) {
      const berikut = nilaiBatas([now.getTime(), ...akun.sebelumnya], ATURAN.masukAkun, now.getTime());
      await writeAudit({ pelakuId: null, aksi: "akun_dikunci", entitas: "akun", entitasId: email, sesudah: { tungguMenit: menitTunggu(berikut.tungguMs) } }).catch(
        (e) => console.error("[audit] gagal mencatat akun_dikunci", e),
      );
      return { status: "error", message: lockMessage(menitTunggu(berikut.tungguMs)), email };
    }
    return { status: "error", message: pesanSalah(akun.hasil.sisa), email };
  }

  // Berhasil: hitungan salah sandi akun dikosongkan; percobaan ini tidak dihitung pada batas jaringan.
  await Promise.all([store.hapusKunci(kunciAkun), store.hapus(jaringan.id)]);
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

/**
 * Dipanggil `BersihkanSesiPortal` saat halaman publik (Beranda, Tentang, dst.) benar-benar ditampilkan:
 * sesi portal di perangkat ini diakhiri sehingga kembali ke portal wajib memasukkan kata sandi lagi.
 * Hanya sesi perangkat ini (`scope: "local"`); sesi di perangkat lain tetap. Mengembalikan true bila ada
 * sesi yang diakhiri.
 */
export async function akhiriSesiDiHalamanPublik(): Promise<boolean> {
  const jar = await cookies();
  const sesi = jar.getAll().filter((c) => namaCookieSesi(c.name));
  if (sesi.length === 0) {
    if (jar.has(PENANDA_MASUK)) jar.delete(PENANDA_MASUK);
    return false;
  }
  if (authMode() === "supabase" && sesi.some((c) => c.name.startsWith("sb-"))) {
    try {
      const supabase = await createSupabaseServerClient();
      await supabase.auth.signOut({ scope: "local" });
    } catch (e) {
      console.error("[auth] signOut di halaman publik gagal; cookie tetap dihapus", e);
    }
  }
  for (const c of sesi) jar.delete(c.name);
  jar.delete(PENANDA_MASUK);
  return true;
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

  // Batas permintaan tautan: 3 kali per email per jam dan 10 kali per jaringan per jam. Dihitung untuk
  // email apa pun (terdaftar atau tidak) agar pesan tidak membocorkan email terdaftar.
  const store = penyimpanBatas();
  const rahasia = authSecret();
  const now = new Date();
  const perEmail = await store.catat(kunciBatas("reset:email", email, rahasia), ATURAN.resetEmail, now);
  const perJaringan = await store.catat(kunciBatas("reset:ip", alamatKlien(await headers()), rahasia), ATURAN.resetJaringan, now);
  if (!perEmail.hasil.diizinkan || !perJaringan.hasil.diizinkan) {
    await Promise.all([store.hapus(perEmail.id), store.hapus(perJaringan.id)]);
    const menit = menitTunggu(Math.max(perEmail.hasil.tungguMs, perJaringan.hasil.tungguMs));
    return {
      status: "error",
      message: `Permintaan tautan terlalu sering. Coba lagi dalam ${menit} menit. Tautan yang sudah terkirim tetap berlaku 60 menit; periksa juga folder Spam atau Promosi.`,
      email,
    };
  }

  if (mode === "demo") {
    const demoUser = findDemoUserByEmail(email);
    if (!demoUser) return { status: "success", message: RESET_SENT, email };
    const token = await createResetToken(demoUser.id, Date.now(), authSecret(), crypto.randomUUID());
    return { status: "success", message: RESET_SENT, email, demoLink: `/reset-sandi?token=${encodeURIComponent(token)}` };
  }

  const supabase = await createSupabaseServerClient();
  // Masa berlaku 60 menit & sekali pakai ditegakkan Supabase Auth (Email OTP expiry = 3600 dtk, lihat README).
  const captchaToken = tokenCaptcha(formData);
  const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${siteUrl()}/auth/konfirmasi?next=/reset-sandi`, captchaToken });
  if (galatCaptcha(error)) {
    // Tidak berkaitan dengan email yang diminta, jadi aman ditampilkan; tidak dihitung pada batas permintaan.
    await Promise.all([store.hapus(perEmail.id), store.hapus(perJaringan.id)]);
    return { status: "error", message: PESAN_CAPTCHA, email };
  }
  if (error) console.error("[auth] resetPasswordForEmail gagal", error.message);
  return { status: "success", message: RESET_SENT, email };
}

const LINK_INVALID: Record<"invalid" | "expired" | "used", string> = {
  invalid: "Tautan pengaturan ulang tidak valid. Minta tautan baru.",
  expired: "Tautan pengaturan ulang sudah kedaluwarsa (lebih dari 60 menit). Minta tautan baru.",
  used: "Tautan pengaturan ulang sudah pernah dipakai. Minta tautan baru.",
};

/**
 * Kata sandi baru tersimpan lewat tautan email: kunci salah sandi akun itu dibuka, sesuai pesan kunci
 * ("coba lagi dalam … menit atau atur ulang kata sandi"). Pemilik tautan sudah membuktikan memegang emailnya.
 */
async function bukaKunciMasuk(email: string | null | undefined): Promise<void> {
  if (!email) return;
  await penyimpanBatas()
    .hapusKunci(kunciBatas("masuk:akun", email, authSecret()))
    .catch((e) => console.error("[auth] gagal membuka kunci masuk setelah ganti sandi", e));
}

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
    await bukaKunciMasuk(findDemoUserById(check.userId)?.email);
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
  await bukaKunciMasuk(data.user.email);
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
  // Hanya sesi dari tautan email. Token hasil login kata sandi (mis. tebakan langsung ke API Supabase)
  // ditolak agar tidak bisa dipakai melewati pembatasan login aplikasi.
  if (!sesiDariTautanEmail(data.session?.access_token ?? accessToken)) {
    await supabase.auth.signOut({ scope: "local" });
    return { ok: false, pesan: "Tautan tidak berlaku. Minta tautan baru dari halaman Lupa kata sandi." };
  }
  const jar = await cookies();
  const now = Date.now();
  const secret = authSecret();
  jar.set(RESET_SESSION_COOKIE, await createResetToken(data.user.id, now, secret, crypto.randomUUID()), sessionCookieOptions(RESET_TTL_MS));
  jar.set(ACTIVITY_COOKIE, await createActivityToken(data.user.id, now, secret), sessionCookieOptions());
  const tujuan = TUJUAN_TAUTAN.find((t) => t === input.next) ?? "/buat-sandi";
  return { ok: true, tujuan };
}
