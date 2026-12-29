/**
 * Undangan akun dan tautan atur ulang sandi. Satu tempat untuk semua pengiriman (Admin, Sekretaris,
 * pemasangan awal) agar perilaku dan pesan galatnya sama.
 *
 * Mode db:
 *  - Bila email aplikasi siap (`BREVO_API_KEY` atau `RESEND_API_KEY`, + `EMAIL_FROM`): tautan dibuat dengan
 *    `auth.admin.generateLink` lalu dikirim lewat Brevo/Resend dengan teks Bahasa Indonesia. Cara ini tidak
 *    terkena batas email bawaan Supabase (2 email/jam, hanya ke anggota tim proyek).
 *  - Selain itu: email dikirim Supabase Auth (`inviteUserByEmail` / `resetPasswordForEmail`).
 * Mode demo: tidak ada email sungguhan; isinya dicatat di log agar alur bisa ditinjau.
 * Semua galat diterjemahkan oleh `terjemahkanGalatAuth`.
 */
import "server-only";
import { findDemoUserByEmail } from "@/lib/auth/demo-users";
import { createResetToken } from "@/lib/auth/reset-token";
import { authSecret, siteUrl } from "@/lib/env";
import { kirimEmailLangsung, konfigurasiEmail } from "@/lib/notif/email";
import { batasiLaju } from "@/lib/rate-limit";
import { getSupabaseAdmin } from "@/lib/supabase/admin";
import { galatBatasKirim, galatEmailTerdaftar, terjemahkanGalatAuth } from "@/lib/supabase/galat";
import { newId } from "../demo/store";
import { AksiDitolakError } from "../errors";
import { usesDatabase } from "../mode";

export type JalurEmail = "demo" | "email-aplikasi" | "supabase";

/** Batas kirim layanan email tercapai; pengiriman massal berhenti dan sisanya dicoba lagi nanti. */
export class BatasKirimError extends AksiDitolakError {
  constructor(message: string) {
    super(message, "email");
    this.name = "BatasKirimError";
  }
}

/** Lempar galat layanan akun/email sebagai pesan Bahasa Indonesia. */
function lempar(galat: unknown): never {
  const pesan = terjemahkanGalatAuth(galat);
  if (galatBatasKirim(galat)) throw new BatasKirimError(pesan);
  throw new AksiDitolakError(pesan, "email");
}

export interface HasilAkunBaru {
  userId: string;
  /** Email undangan benar-benar keluar. */
  terkirim: boolean;
  /** Pesan Bahasa Indonesia bila akun dibuat tetapi email gagal. */
  galat: string | null;
  jalur: JalurEmail;
}

export interface HasilKirimTautan {
  terkirim: boolean;
  jalur: JalurEmail;
  /** Mode demo: tautan atur ulang yang bisa dibuka langsung (tidak ada email). */
  tautanDemo?: string;
  /** Kirim ulang undangan untuk akun yang sudah aktif berubah menjadi tautan atur ulang sandi. */
  menjadiAturUlang?: boolean;
}

/** Tujuan tautan email; harus terdaftar di Supabase → Authentication → URL Configuration → Redirect URLs. */
export const tujuanKonfirmasi = (next: "/buat-sandi" | "/reset-sandi") => `${siteUrl()}/auth/konfirmasi?next=${next}`;

const BATAS_PER_EMAIL = { maks: 3, jendelaMs: 10 * 60_000 } as const;

function cekLaju(email: string) {
  const laju = batasiLaju(`undangan:${email.toLowerCase()}`, BATAS_PER_EMAIL);
  if (!laju.diizinkan) {
    throw new AksiDitolakError(`Email ke alamat ini baru saja dikirim beberapa kali. Tunggu ${Math.ceil(laju.tungguDetik / 60)} menit, lalu coba lagi.`);
  }
}

function emailAplikasiSiap(): boolean {
  return konfigurasiEmail().siap;
}

function isiUndangan(nama: string): string {
  return [
    `Halo ${nama},`,
    "Akun Anda di Web Pramuka IPB sudah dibuat. Buka tautan di bawah untuk membuat kata sandi, lalu masuk dengan email ini.",
    "Tautan berlaku 60 menit dan hanya bisa dipakai sekali. Bila sudah kedaluwarsa, minta Admin Sistem atau Sekretaris mengirim ulang undangan.",
    "Bila Anda tidak merasa terdaftar di Pramuka IPB, abaikan email ini.",
  ].join("\n\n");
}

function isiAturUlang(nama: string | null): string {
  return [
    nama ? `Halo ${nama},` : "Halo,",
    "Admin Sistem Pramuka IPB mengirim tautan untuk membuat kata sandi baru. Buka tautan di bawah, lalu ketik kata sandi baru Anda.",
    "Tautan berlaku 60 menit dan hanya bisa dipakai sekali. Kata sandi lama tetap berlaku sampai Anda menggantinya.",
  ].join("\n\n");
}

async function tautanDariSupabase(jenis: "invite" | "recovery", email: string, nama: string | null) {
  const admin = getSupabaseAdmin();
  const next = jenis === "invite" ? "/buat-sandi" : "/reset-sandi";
  const { data, error } =
    jenis === "invite"
      ? await admin.auth.admin.generateLink({ type: "invite", email, options: { data: nama ? { nama } : undefined, redirectTo: tujuanKonfirmasi(next) } })
      : await admin.auth.admin.generateLink({ type: "recovery", email, options: { redirectTo: tujuanKonfirmasi(next) } });
  if (error || !data.properties?.hashed_token) return { error: error ?? { message: "Tautan tidak dapat dibuat." }, userId: null, tautan: null };
  const tautan = `${siteUrl()}/auth/konfirmasi?token_hash=${encodeURIComponent(data.properties.hashed_token)}&type=${jenis}&next=${next}`;
  return { error: null, userId: data.user?.id ?? null, tautan };
}

/**
 * Buat akun di layanan masuk dan kirim undangan "buat kata sandi". Melempar `AksiDitolakError` berbahasa
 * Indonesia bila akun tidak dapat dibuat. Bila akun dibuat tetapi email gagal, hasil `terkirim: false`.
 */
export async function undangAkunBaru(input: { email: string; nama: string }): Promise<HasilAkunBaru> {
  const email = input.email.toLowerCase();
  cekLaju(email);
  if (!usesDatabase()) {
    await kirimEmailLangsung(email, { judul: "Undangan akun Pramuka IPB (mode demo)", isi: isiUndangan(input.nama), tautan: "/login" });
    return { userId: newId(), terkirim: false, galat: null, jalur: "demo" };
  }
  if (emailAplikasiSiap()) {
    const t = await tautanDariSupabase("invite", email, input.nama);
    if (t.error || !t.userId || !t.tautan) lempar(t.error);
    const kirim = await kirimEmailLangsung(email, { judul: "Undangan akun Pramuka IPB", isi: isiUndangan(input.nama), tautan: t.tautan });
    return { userId: t.userId, terkirim: kirim.ok, galat: kirim.ok ? null : terjemahkanGalatAuth(kirim.error), jalur: "email-aplikasi" };
  }
  const { data, error } = await getSupabaseAdmin().auth.admin.inviteUserByEmail(email, { data: { nama: input.nama }, redirectTo: tujuanKonfirmasi("/buat-sandi") });
  if (error || !data.user) lempar(error ?? "Undangan tidak dapat dibuat.");
  return { userId: data.user.id, terkirim: true, galat: null, jalur: "supabase" };
}

/**
 * Kirim ulang undangan untuk akun yang sudah ada. Bila orangnya ternyata sudah pernah membuat kata
 * sandi, yang dikirim adalah tautan atur ulang sandi (hasilnya sama: ia bisa masuk lagi).
 */
export async function kirimUlangUndangan(input: { email: string; nama: string }): Promise<HasilKirimTautan> {
  const email = input.email.toLowerCase();
  cekLaju(email);
  if (!usesDatabase()) {
    await kirimEmailLangsung(email, { judul: "Undangan akun Pramuka IPB (mode demo)", isi: isiUndangan(input.nama), tautan: "/login" });
    return { terkirim: false, jalur: "demo" };
  }
  if (emailAplikasiSiap()) {
    let t = await tautanDariSupabase("invite", email, input.nama);
    let menjadiAturUlang = false;
    if (t.error && galatEmailTerdaftar(t.error)) {
      t = await tautanDariSupabase("recovery", email, input.nama);
      menjadiAturUlang = true;
    }
    if (t.error || !t.tautan) lempar(t.error);
    const kirim = await kirimEmailLangsung(email, {
      judul: menjadiAturUlang ? "Tautan membuat kata sandi Pramuka IPB" : "Undangan akun Pramuka IPB",
      isi: menjadiAturUlang ? isiAturUlang(input.nama) : isiUndangan(input.nama),
      tautan: t.tautan,
    });
    if (!kirim.ok) lempar(kirim.error);
    return { terkirim: true, jalur: "email-aplikasi", menjadiAturUlang };
  }
  const admin = getSupabaseAdmin();
  const { error } = await admin.auth.admin.inviteUserByEmail(email, { data: { nama: input.nama }, redirectTo: tujuanKonfirmasi("/buat-sandi") });
  if (!error) return { terkirim: true, jalur: "supabase" };
  if (!galatEmailTerdaftar(error)) lempar(error);
  const reset = await admin.auth.resetPasswordForEmail(email, { redirectTo: tujuanKonfirmasi("/reset-sandi") });
  if (reset.error) lempar(reset.error);
  return { terkirim: true, jalur: "supabase", menjadiAturUlang: true };
}

/** Kirim tautan atur ulang sandi atas permintaan Admin (untuk orang yang lupa sandi). */
export async function kirimTautanAturUlang(input: { email: string; nama: string | null }): Promise<HasilKirimTautan> {
  const email = input.email.toLowerCase();
  cekLaju(email);
  if (!usesDatabase()) {
    const demo = findDemoUserByEmail(email);
    if (!demo) return { terkirim: false, jalur: "demo" };
    const token = await createResetToken(demo.id, Date.now(), authSecret(), crypto.randomUUID());
    return { terkirim: false, jalur: "demo", tautanDemo: `/reset-sandi?token=${encodeURIComponent(token)}` };
  }
  if (emailAplikasiSiap()) {
    const t = await tautanDariSupabase("recovery", email, input.nama);
    if (t.error || !t.tautan) lempar(t.error);
    const kirim = await kirimEmailLangsung(email, { judul: "Tautan atur ulang kata sandi Pramuka IPB", isi: isiAturUlang(input.nama), tautan: t.tautan });
    if (!kirim.ok) lempar(kirim.error);
    return { terkirim: true, jalur: "email-aplikasi" };
  }
  const { error } = await getSupabaseAdmin().auth.resetPasswordForEmail(email, { redirectTo: tujuanKonfirmasi("/reset-sandi") });
  if (error) lempar(error);
  return { terkirim: true, jalur: "supabase" };
}
