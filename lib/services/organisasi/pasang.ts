/**
 * Pemasangan awal: membuat Admin Sistem pertama tanpa SQL (halaman /pasang).
 *
 * Hanya bekerja bila (1) mode db, (2) belum ada akun aktif berPeran Admin Sistem, dan (3) kode
 * pemasangan cocok dengan variabel lingkungan `SETUP_TOKEN` (min. 16 karakter). Setelah Admin pertama
 * ada, halaman otomatis terkunci. Alternatif tanpa halaman: `ADMIN_EMAIL` saat `npm run db:seed`.
 */
import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";
import { dataMode } from "@/lib/services/mode";
import { batasiLaju } from "@/lib/rate-limit";
import { getSupabaseAdmin, isSupabaseAdminConfigured } from "@/lib/supabase/admin";
import { galatEmailTerdaftar, terjemahkanGalatAuth } from "@/lib/supabase/galat";
import { pasangSchema } from "@/lib/validation/akun";
import { AksiDitolakError, parseInput } from "../errors";
import { withTransaction } from "../tx";
import { hitungAdminAktif } from "./index";
import { organisasiRepo } from "./repo";
import { hariIni, peranBerlaku } from "./types";
import { tujuanKonfirmasi, undangAkunBaru } from "./undangan";

export const PANJANG_MIN_TOKEN = 16;

export type KeadaanPasang =
  | { keadaan: "demo" }
  | { keadaan: "belum-siap"; alasan: string }
  | { keadaan: "terkunci-token" }
  | { keadaan: "siap" }
  | { keadaan: "selesai"; jumlahAdmin: number };

function tokenServer(): string | null {
  const t = process.env.SETUP_TOKEN?.trim();
  return t && t.length >= PANJANG_MIN_TOKEN ? t : null;
}

function cocok(a: string, b: string): boolean {
  const ha = createHash("sha256").update(a).digest();
  const hb = createHash("sha256").update(b).digest();
  return timingSafeEqual(ha, hb);
}

async function jumlahAdminAktif(): Promise<number> {
  const repo = organisasiRepo();
  const [peran, akun] = await Promise.all([repo.listPeran(), repo.listAkun()]);
  return hitungAdminAktif(peran, akun, hariIni()).length;
}

export async function keadaanPemasangan(): Promise<KeadaanPasang> {
  if (dataMode() === "demo") return { keadaan: "demo" };
  if (!isSupabaseAdminConfigured()) return { keadaan: "belum-siap", alasan: "SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY belum diisi." };
  const n = await jumlahAdminAktif();
  if (n > 0) return { keadaan: "selesai", jumlahAdmin: n };
  if (!tokenServer()) return { keadaan: "terkunci-token" };
  return { keadaan: "siap" };
}

/** Batas percobaan kode pemasangan per alamat IP. */
export const BATAS_PASANG = { maks: 5, jendelaMs: 15 * 60_000 } as const;

export interface HasilPasang {
  nama: string;
  email: string;
  cara: "sandi" | "undangan";
  terkirim: boolean;
  galat: string | null;
}

export async function pasangAdminPertama(input: unknown, konteks: { ip: string }): Promise<HasilPasang> {
  const laju = batasiLaju(`pasang:${konteks.ip}`, BATAS_PASANG);
  if (!laju.diizinkan) throw new AksiDitolakError(`Terlalu banyak percobaan. Coba lagi dalam ${Math.ceil(laju.tungguDetik / 60)} menit.`);
  const k = await keadaanPemasangan();
  if (k.keadaan === "demo") throw new AksiDitolakError("Mode demo tidak memerlukan pemasangan. Masuk dengan akun demo Admin Sistem.");
  if (k.keadaan === "belum-siap") throw new AksiDitolakError(`Pemasangan belum bisa dilakukan: ${k.alasan}`);
  if (k.keadaan === "selesai") throw new AksiDitolakError("Admin Sistem sudah ada. Halaman ini tidak bisa dipakai lagi; masuk lewat halaman Masuk.");
  if (k.keadaan === "terkunci-token") throw new AksiDitolakError("Halaman ini masih terkunci karena SETUP_TOKEN belum diisi di server.");
  const v = parseInput(pasangSchema, input);
  if (!cocok(v.token, tokenServer()!)) throw new AksiDitolakError("Kode pemasangan salah. Salin persis dari pengaturan SETUP_TOKEN.", "token");

  const admin = getSupabaseAdmin();
  let userId: string;
  let terkirim = false;
  let galat: string | null = null;
  if (v.cara === "sandi") {
    const dibuat = await admin.auth.admin.createUser({ email: v.email, password: v.password, email_confirm: true, user_metadata: { nama: v.nama } });
    if (dibuat.data.user) userId = dibuat.data.user.id;
    else if (galatEmailTerdaftar(dibuat.error)) {
      // Akun Auth sudah ada (mis. dibuat di dasbor Supabase): pakai akun itu dan setel sandinya.
      const id = await cariUserAuth(v.email);
      if (!id) throw new AksiDitolakError(terjemahkanGalatAuth(dibuat.error), "email");
      const ubah = await admin.auth.admin.updateUserById(id, { password: v.password, email_confirm: true });
      if (ubah.error) throw new AksiDitolakError(terjemahkanGalatAuth(ubah.error), "password");
      userId = id;
    } else throw new AksiDitolakError(terjemahkanGalatAuth(dibuat.error), "email");
  } else {
    const ada = await cariUserAuth(v.email);
    if (ada) {
      userId = ada;
      const r = await admin.auth.resetPasswordForEmail(v.email, { redirectTo: tujuanKonfirmasi("/reset-sandi") });
      terkirim = !r.error;
      galat = r.error ? terjemahkanGalatAuth(r.error) : null;
    } else {
      const u = await undangAkunBaru({ email: v.email, nama: v.nama });
      userId = u.userId;
      terkirim = u.terkirim;
      galat = u.galat;
    }
  }

  const today = hariIni();
  await withTransaction(async (u) => {
    const o = organisasiRepo(u.db);
    const akun = await o.getAkun(userId);
    if (!akun) await o.insertAkun({ id: userId, email: v.email, nama: v.nama, status: "aktif" });
    else {
      if (akun.status !== "aktif") await o.setStatusAkun(userId, "aktif");
      await o.simpanNamaAkun(userId, v.nama, userId);
    }
    const sudah = (await o.listPeran(userId)).some((p) => p.role === "Admin_Sistem" && peranBerlaku(p, today));
    if (!sudah) await o.insertPeran({ userId, role: "Admin_Sistem", bidangId: null, periodeId: null, mulai: today, selesai: null });
    await u.audit({ pelakuId: userId, aksi: "admin_pertama_dibuat", entitas: "akun", entitasId: userId, sesudah: { email: v.email, cara: v.cara, ip: konteks.ip } });
  });
  return { nama: v.nama, email: v.email, cara: v.cara, terkirim, galat };
}

async function cariUserAuth(email: string): Promise<string | null> {
  const target = email.toLowerCase();
  const admin = getSupabaseAdmin();
  for (let page = 1; page <= 20; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) return null;
    const hit = data.users.find((x) => x.email?.toLowerCase() === target);
    if (hit) return hit.id;
    if (data.users.length < 200) return null;
  }
  return null;
}
