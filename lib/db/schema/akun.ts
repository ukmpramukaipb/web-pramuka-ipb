import { sql } from "drizzle-orm";
import { type AnyPgColumn, boolean, check, date, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAt, pk, tstz } from "./_helpers";
import { anggota } from "./anggota";
import { peranEnum, statusAkunEnum } from "./enums";

/**
 * Akun aplikasi (design: entitas `user`). Nama tabel `app_user` karena `user` adalah kata
 * kunci Postgres. `id` sama dengan `auth.users.id` Supabase; kata sandi dikelola Supabase
 * Auth (bcrypt + salt, Req 1.6) dan TIDAK disimpan di sini.
 */
export const appUser = pgTable(
  "app_user",
  {
    id: uuid("id").primaryKey(),
    email: text("email").notNull(),
    status: statusAkunEnum("status").notNull().default("aktif"),
    /**
     * Kolom penguncian lama (Req 1.3). Tidak dipakai lagi sejak pembatasan pindah ke `batas_percobaan`;
     * dibiarkan agar migrasi tetap aditif.
     */
    loginFailCount: integer("login_fail_count").notNull().default(0),
    loginFailWindowStart: tstz("login_fail_window_start"),
    lockedUntil: tstz("locked_until"),
    lastLoginAt: tstz("last_login_at"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("app_user_email_lower_uq").on(sql`lower(${t.email})`),
    check("app_user_login_fail_count_nonneg", sql`${t.loginFailCount} >= 0`),
  ],
);

/**
 * Catatan percobaan untuk pembatasan (salah kata sandi, permintaan tautan atur ulang). Satu baris per
 * percobaan; `kunci` = jenis + HMAC email/IP (lihat `lib/auth/batas.ts`), jadi email dan IP tidak
 * tersimpan mentah. Menggantikan kolom penguncian di `app_user` yang tidak aman terhadap permintaan
 * serentak dan tidak mencakup email yang tidak terdaftar. Baris lebih dari 1 hari dihapus cron harian.
 */
export const batasPercobaan = pgTable(
  "batas_percobaan",
  {
    id: pk(),
    kunci: text("kunci").notNull(),
    waktu: tstz("waktu").notNull().defaultNow(),
  },
  (t) => [index("batas_percobaan_kunci_waktu_idx").on(t.kunci, t.waktu)],
);

export const periode = pgTable(
  "periode",
  {
    id: pk(),
    nama: text("nama").notNull(),
    mulai: date("mulai", { mode: "string" }).notNull(),
    selesai: date("selesai", { mode: "string" }).notNull(),
    aktif: boolean("aktif").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    check("periode_rentang_valid", sql`${t.selesai} >= ${t.mulai}`),
    // Paling banyak satu Periode aktif.
    uniqueIndex("periode_satu_aktif_uq").on(t.aktif).where(sql`${t.aktif} = true`),
  ],
);

export const bidang = pgTable(
  "bidang",
  {
    id: pk(),
    periodeId: uuid("periode_id")
      .notNull()
      .references(() => periode.id, { onDelete: "cascade" }),
    /** Kode stabil untuk logika scope, mis. `huminfo` (Req 2.6, matriks RBAC "-huminfo"). */
    kode: text("kode").notNull(),
    nama: text("nama").notNull(),
    kepalaAnggotaId: uuid("kepala_anggota_id").references((): AnyPgColumn => anggota.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("bidang_periode_kode_uq").on(t.periodeId, t.kode)],
);

/** Penugasan Peran per akun (Req 2.1, 2.5, 2.6). Satu akun boleh banyak Peran. */
export const peranAssignment = pgTable(
  "peran_assignment",
  {
    id: pk(),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUser.id, { onDelete: "cascade" }),
    role: peranEnum("role").notNull(),
    bidangId: uuid("bidang_id").references(() => bidang.id, { onDelete: "set null" }),
    periodeId: uuid("periode_id").references(() => periode.id, { onDelete: "set null" }),
    mulai: date("mulai", { mode: "string" }).notNull().default(sql`current_date`),
    /** null = masih berlaku. Diisi saat Peran dicabut atau Periode berganti. */
    selesai: date("selesai", { mode: "string" }),
    createdAt: createdAt(),
  },
  (t) => [
    index("peran_assignment_user_idx").on(t.userId),
    check("peran_assignment_rentang_valid", sql`${t.selesai} is null or ${t.selesai} >= ${t.mulai}`),
    // Kepala_Bidang wajib terikat Bidang (scope tulis, Req 2.6).
    check("peran_assignment_kabid_bidang", sql`${t.role} <> 'Kepala_Bidang' or ${t.bidangId} is not null`),
  ],
);

/**
 * Pengaturan sistem key–value (Ambang_Tidak_Aktif, Jendela_Penilaian, format nomor surat,
 * media sosial, masa pendaftaran). Nilai jsonb agar fleksibel.
 */
export const pengaturanSistem = pgTable("pengaturan_sistem", {
  kunci: text("kunci").primaryKey(),
  nilai: jsonb("nilai").notNull(),
  diubahOleh: uuid("diubah_oleh").references(() => appUser.id, { onDelete: "set null" }),
  diubahPada: tstz("diubah_pada").notNull().defaultNow(),
});
