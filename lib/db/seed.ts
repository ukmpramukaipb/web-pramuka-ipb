/**
 * Seed data bawaan (tugas 3.1). Jalankan: `npm run db:seed` (butuh DATABASE_URL).
 *
 * Idempoten — aman dijalankan berulang:
 *  - 4 Buku_Kas (Kas Induk, Kas Dewan Racana, Kas Kegiatan, Sponsorship)
 *  - Periode aktif bawaan + Bidang bawaan (BPH, Huminfo, PPM, Diklat, Rumah Tangga)
 *  - Bobot keaktifan 50/25/15/10, Ambang_Tidak_Aktif 40, Jendela_Penilaian 90 hari
 *  - Opsional SEED_DEMO_USERS=true: akun demo per Peran di Supabase Auth (butuh
 *    SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY). Jangan dipakai di produksi.
 *  - Opsional ADMIN_EMAIL (+ ADMIN_NAMA): Admin Sistem pertama, diundang lewat email bila belum ada.
 *
 * Impor relatif (bukan alias `@/`) agar dapat dijalankan langsung oleh tsx.
 */
import { createClient } from "@supabase/supabase-js";
import { and, eq, isNull } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { DEMO_PASSWORD, DEMO_USERS } from "../auth/demo-users";
import { terjemahkanGalatAuth } from "../supabase/galat";
import * as schema from "./schema";

try {
  process.loadEnvFile(".env.local");
} catch {
  // .env.local opsional; variabel bisa berasal dari lingkungan shell/CI.
}

const BUKU_KAS = ["Kas Induk", "Kas Dewan Racana", "Kas Kegiatan", "Sponsorship"] as const;
const BIDANG_BAWAAN = [
  { kode: "bph", nama: "Badan Pengurus Harian" },
  { kode: "huminfo", nama: "Hubungan Masyarakat dan Informasi" },
  { kode: "ppm", nama: "Pengabdian pada Masyarakat" },
  { kode: "diklat", nama: "Pendidikan dan Latihan" },
  { kode: "rumah_tangga", nama: "Rumah Tangga" },
] as const;
const PENGATURAN = [
  { kunci: "ambang_tidak_aktif", nilai: 40 },
  { kunci: "jendela_penilaian_hari", nilai: 90 },
  { kunci: "format_nomor_surat", nilai: "{URUT:3}/RSTK-IPK/{BULAN_ROMAWI}/{TAHUN}" },
  { kunci: "pendaftaran_dibuka", nilai: false },
] as const;

type Db = ReturnType<typeof drizzle<typeof schema>>;

/** Periode kepengurusan berjalan: Agustus–Juli. */
function defaultPeriode(today = new Date()) {
  const startYear = today.getMonth() >= 7 ? today.getFullYear() : today.getFullYear() - 1;
  return { nama: `${startYear}/${startYear + 1}`, mulai: `${startYear}-08-01`, selesai: `${startYear + 1}-07-31` };
}

async function seedBase(db: Db) {
  await db
    .insert(schema.bukuKas)
    .values(BUKU_KAS.map((nama) => ({ nama, saldoAwal: 0 })))
    .onConflictDoNothing({ target: schema.bukuKas.nama });

  let [periode] = await db.select().from(schema.periode).where(eq(schema.periode.aktif, true)).limit(1);
  if (!periode) {
    [periode] = await db
      .insert(schema.periode)
      .values({ ...defaultPeriode(), aktif: true })
      .returning();
  }
  if (!periode) throw new Error("Gagal membuat Periode aktif.");

  await db
    .insert(schema.bidang)
    .values(BIDANG_BAWAAN.map((b) => ({ ...b, periodeId: periode.id })))
    .onConflictDoNothing({ target: [schema.bidang.periodeId, schema.bidang.kode] });

  const [bobot] = await db.select({ id: schema.bobotKeaktifan.id }).from(schema.bobotKeaktifan).limit(1);
  if (!bobot) await db.insert(schema.bobotKeaktifan).values({ presensi: 50, tugas: 25, rekaKerja: 15, iuran: 10 });

  await db.insert(schema.pengaturanSistem).values([...PENGATURAN]).onConflictDoNothing({ target: schema.pengaturanSistem.kunci });

  console.info(`✓ Data bawaan: ${BUKU_KAS.length} Buku_Kas, Periode ${periode.nama}, ${BIDANG_BAWAAN.length} Bidang, bobot 50/25/15/10, ambang 40, jendela 90 hari`);
  return periode;
}

async function seedDemoUsers(db: Db, periodeId: string) {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SEED_DEMO_USERS=true butuh SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY.");
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  const { data: list, error: listError } = await admin.auth.admin.listUsers({ perPage: 1000 });
  if (listError) throw listError;
  const bidangRows = await db.select().from(schema.bidang).where(eq(schema.bidang.periodeId, periodeId));
  const bidangByKode = new Map(bidangRows.map((b) => [b.kode, b.id]));

  for (const [i, demo] of DEMO_USERS.entries()) {
    let userId = list.users.find((u) => u.email?.toLowerCase() === demo.email)?.id;
    if (!userId) {
      const { data, error } = await admin.auth.admin.createUser({ email: demo.email, password: DEMO_PASSWORD, email_confirm: true });
      if (error || !data.user) throw error ?? new Error(`Gagal membuat ${demo.email}`);
      userId = data.user.id;
    }
    await db.insert(schema.appUser).values({ id: userId, email: demo.email }).onConflictDoNothing({ target: schema.appUser.id });

    let anggotaId: string | null = null;
    if (demo.roles.some((r) => r.role === "Anggota")) {
      const [existing] = await db.select({ id: schema.anggota.id }).from(schema.anggota).where(eq(schema.anggota.userId, userId)).limit(1);
      anggotaId =
        existing?.id ??
        (
          await db
            .insert(schema.anggota)
            .values({
              userId,
              nama: demo.nama,
              email: demo.email,
              jenisKelamin: i % 2 === 0 ? "L" : "P",
              racana: i % 2 === 0 ? "stk" : "ipk",
              jenjang: "pandega",
              status: "aktif",
              angkatan: 58,
              fakultas: "FMIPA",
            })
            .returning({ id: schema.anggota.id })
        )[0]?.id ??
        null;
    }

    // Ganti Peran aktif akun demo agar sama dengan definisi DEMO_USERS.
    await db.delete(schema.peranAssignment).where(and(eq(schema.peranAssignment.userId, userId), isNull(schema.peranAssignment.selesai)));
    await db.insert(schema.peranAssignment).values(
      demo.roles.map((r) => ({
        userId,
        role: r.role,
        periodeId,
        bidangId: r.bidangKode ? (bidangByKode.get(r.bidangKode) ?? null) : null,
      })),
    );

    if (anggotaId && demo.roles.some((r) => r.role === "Ketua_Reka_Kerja")) {
      const [keg] = await db.select({ id: schema.kegiatan.id }).from(schema.kegiatan).where(eq(schema.kegiatan.ketuaRekaId, anggotaId)).limit(1);
      if (!keg) {
        await db.insert(schema.kegiatan).values({
          nama: "Kegiatan Demo Reka Kerja",
          mulai: new Date().toISOString().slice(0, 10),
          selesai: new Date(Date.now() + 14 * 86_400_000).toISOString().slice(0, 10),
          ketuaRekaId: anggotaId,
          bidangId: bidangByKode.get("ppm") ?? null,
          status: "Persiapan",
        });
      }
    }
  }
  console.info(`✓ ${DEMO_USERS.length} akun demo (kata sandi: ${DEMO_PASSWORD})`);
}

/**
 * ADMIN_EMAIL (opsional): jadikan email ini Admin Sistem. Bila akunnya belum ada di Supabase Auth,
 * undangan "buat kata sandi" dikirim. Idempoten: dilewati bila email itu sudah Admin Sistem aktif.
 * Alternatif tanpa terminal: halaman /pasang dengan SETUP_TOKEN.
 */
async function seedAdmin(db: Db, emailMentah: string, nama: string | undefined) {
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("ADMIN_EMAIL butuh SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY.");
  const email = emailMentah.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error(`ADMIN_EMAIL tidak valid: ${emailMentah}`);
  const admin = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });

  let userId: string | undefined;
  for (let page = 1; page <= 20 && !userId; page++) {
    const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(`Daftar akun Supabase tidak bisa dibaca: ${terjemahkanGalatAuth(error)}`);
    userId = data.users.find((u) => u.email?.toLowerCase() === email)?.id;
    if (data.users.length < 200) break;
  }
  let diundang = false;
  if (!userId) {
    const site = (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
    const { data, error } = await admin.auth.admin.inviteUserByEmail(email, { data: nama ? { nama } : undefined, redirectTo: `${site}/auth/konfirmasi?next=/buat-sandi` });
    if (error || !data.user) throw new Error(`Undangan Admin gagal: ${terjemahkanGalatAuth(error)}`);
    userId = data.user.id;
    diundang = true;
  }

  await db.insert(schema.appUser).values({ id: userId, email }).onConflictDoNothing({ target: schema.appUser.id });
  await db.update(schema.appUser).set({ status: "aktif" }).where(eq(schema.appUser.id, userId));
  if (nama?.trim()) {
    const [baris] = await db.select().from(schema.pengaturanSistem).where(eq(schema.pengaturanSistem.kunci, "nama_akun")).limit(1);
    const peta = baris?.nilai && typeof baris.nilai === "object" ? (baris.nilai as Record<string, string>) : {};
    const nilai = { ...peta, [userId]: nama.trim() };
    await db
      .insert(schema.pengaturanSistem)
      .values({ kunci: "nama_akun", nilai })
      .onConflictDoUpdate({ target: schema.pengaturanSistem.kunci, set: { nilai, diubahPada: new Date() } });
  }
  const hariIni = new Date(Date.now() + 7 * 3_600_000).toISOString().slice(0, 10);
  const peran = await db
    .select({ id: schema.peranAssignment.id, selesai: schema.peranAssignment.selesai })
    .from(schema.peranAssignment)
    .where(and(eq(schema.peranAssignment.userId, userId), eq(schema.peranAssignment.role, "Admin_Sistem")));
  if (peran.some((p) => p.selesai === null || p.selesai > hariIni)) {
    console.info(`✓ ${email} sudah Admin Sistem (dilewati)`);
    return;
  }
  await db.insert(schema.peranAssignment).values({ userId, role: "Admin_Sistem", periodeId: null, bidangId: null, mulai: hariIni });
  console.info(`✓ ${email} kini Admin Sistem${diundang ? " (undangan buat kata sandi dikirim)" : ""}`);
}

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL belum diatur. Isi .env.local terlebih dahulu (lihat README).");
    process.exit(1);
  }
  const client = postgres(url, { prepare: false, max: 1 });
  const db = drizzle(client, { schema });
  try {
    const periode = await seedBase(db);
    if (process.env.SEED_DEMO_USERS === "true") await seedDemoUsers(db, periode.id);
    if (process.env.ADMIN_EMAIL?.trim()) await seedAdmin(db, process.env.ADMIN_EMAIL, process.env.ADMIN_NAMA?.trim() || undefined);
  } finally {
    await client.end();
  }
}

main().catch((error) => {
  console.error("Seed gagal:", error);
  process.exit(1);
});
