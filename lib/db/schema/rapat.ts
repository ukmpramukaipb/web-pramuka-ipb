import { sql } from "drizzle-orm";
import { boolean, check, index, integer, pgTable, primaryKey, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAt, pk, tstz } from "./_helpers";
import { appUser, bidang } from "./akun";
import { anggota } from "./anggota";
import { jenisIzinEnum, jenisRapatEnum, statusIzinEnum, statusPresensiEnum, statusRapatEnum } from "./enums";
import { kegiatan } from "./kegiatan";

/** Rapat (Req 5.1). `bidang_id`/`kegiatan_id` menentukan scope pengelola (matriks RBAC). */
export const rapat = pgTable(
  "rapat",
  {
    id: pk(),
    jenisRapat: jenisRapatEnum("jenis_rapat").notNull(),
    judul: text("judul").notNull(),
    mulai: tstz("mulai").notNull(),
    selesai: tstz("selesai"),
    lokasi: text("lokasi"),
    tautan: text("tautan"),
    agenda: text("agenda"),
    bidangId: uuid("bidang_id").references(() => bidang.id, { onDelete: "set null" }),
    kegiatanId: uuid("kegiatan_id").references(() => kegiatan.id, { onDelete: "set null" }),
    wajibKuorum: boolean("wajib_kuorum").notNull().default(false),
    dibuatOleh: uuid("dibuat_oleh")
      .notNull()
      .references(() => appUser.id, { onDelete: "restrict" }),
    status: statusRapatEnum("status").notNull().default("terjadwal"),
    sesiPresensiBuka: boolean("sesi_presensi_buka").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [
    index("rapat_mulai_idx").on(t.mulai),
    check("rapat_rentang_valid", sql`${t.selesai} is null or ${t.selesai} >= ${t.mulai}`),
  ],
);

export const pesertaWajib = pgTable(
  "peserta_wajib",
  {
    rapatId: uuid("rapat_id")
      .notNull()
      .references(() => rapat.id, { onDelete: "cascade" }),
    anggotaId: uuid("anggota_id")
      .notNull()
      .references(() => anggota.id, { onDelete: "cascade" }),
  },
  (t) => [primaryKey({ columns: [t.rapatId, t.anggotaId] })],
);

/** Jejak Kode_Presensi yang pernah dibangkitkan (Req 6.1). Validasi memakai HMAC, bukan lookup. */
export const kodePresensi = pgTable(
  "kode_presensi",
  {
    id: pk(),
    rapatId: uuid("rapat_id")
      .notNull()
      .references(() => rapat.id, { onDelete: "cascade" }),
    token: text("token").notNull(),
    nonce: text("nonce").notNull(),
    berlakuMulai: tstz("berlaku_mulai").notNull(),
    berlakuSampai: tstz("berlaku_sampai").notNull(),
  },
  (t) => [
    index("kode_presensi_rapat_idx").on(t.rapatId),
    check("kode_presensi_token_6", sql`char_length(${t.token}) = 6`),
    check("kode_presensi_rentang", sql`${t.berlakuSampai} > ${t.berlakuMulai}`),
  ],
);

export const presensi = pgTable(
  "presensi",
  {
    id: pk(),
    rapatId: uuid("rapat_id")
      .notNull()
      .references(() => rapat.id, { onDelete: "cascade" }),
    anggotaId: uuid("anggota_id")
      .notNull()
      .references(() => anggota.id, { onDelete: "cascade" }),
    status: statusPresensiEnum("status").notNull(),
    waktuPresensi: tstz("waktu_presensi"),
    dikoreksiOleh: uuid("dikoreksi_oleh").references(() => appUser.id, { onDelete: "set null" }),
    alasanKoreksi: text("alasan_koreksi"),
    createdAt: createdAt(),
  },
  // Mencegah presensi ganda (Req 6.5).
  (t) => [uniqueIndex("presensi_rapat_anggota_uq").on(t.rapatId, t.anggotaId), index("presensi_anggota_idx").on(t.anggotaId)],
);

export const izin = pgTable(
  "izin",
  {
    id: pk(),
    rapatId: uuid("rapat_id")
      .notNull()
      .references(() => rapat.id, { onDelete: "cascade" }),
    anggotaId: uuid("anggota_id")
      .notNull()
      .references(() => anggota.id, { onDelete: "cascade" }),
    jenis: jenisIzinEnum("jenis").notNull(),
    alasan: text("alasan").notNull(),
    buktiPath: text("bukti_path"),
    status: statusIzinEnum("status").notNull().default("Menunggu"),
    alasanTolak: text("alasan_tolak"),
    diputuskanOleh: uuid("diputuskan_oleh").references(() => appUser.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("izin_rapat_anggota_uq").on(t.rapatId, t.anggotaId)],
);

export const risalahRapat = pgTable("risalah_rapat", {
  id: pk(),
  rapatId: uuid("rapat_id")
    .notNull()
    .unique()
    .references(() => rapat.id, { onDelete: "cascade" }),
  isi: text("isi").notNull().default(""),
  versi: integer("versi").notNull().default(1),
  diterbitkan: boolean("diterbitkan").notNull().default(false),
  diterbitkanPada: tstz("diterbitkan_pada"),
  diubahOleh: uuid("diubah_oleh").references(() => appUser.id, { onDelete: "set null" }),
  diubahPada: tstz("diubah_pada").notNull().defaultNow(),
  /** Berkas notulensi opsional (bucket privat `dokumen`, awalan `notulensi/<rapatId>/`). */
  lampiranPath: text("lampiran_path"),
  /** Nama asli berkas yang sudah dibersihkan, untuk ditampilkan. */
  lampiranNama: text("lampiran_nama"),
  /** Ukuran berkas dalam byte. */
  lampiranUkuran: integer("lampiran_ukuran"),
});

/** Snapshot setiap versi Risalah_Rapat (Req 9.4). */
export const risalahVersi = pgTable(
  "risalah_versi",
  {
    id: pk(),
    risalahId: uuid("risalah_id")
      .notNull()
      .references(() => risalahRapat.id, { onDelete: "cascade" }),
    versi: integer("versi").notNull(),
    isi: text("isi").notNull(),
    dibuatOleh: uuid("dibuat_oleh").references(() => appUser.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("risalah_versi_uq").on(t.risalahId, t.versi)],
);
