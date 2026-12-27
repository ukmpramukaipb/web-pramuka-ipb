import { sql } from "drizzle-orm";
import { boolean, check, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAt, pk, tstz } from "./_helpers";
import { appUser, bidang } from "./akun";
import { anggota } from "./anggota";
import { jenisKontenEnum, jenisMateriEnum, statusRequestEnum } from "./enums";
import { kegiatan } from "./kegiatan";

/** Request_Desain (Req 22–24). Nomor tiket `HMI-{tahun}-{urut}`, unik per tahun. */
export const requestDesain = pgTable(
  "request_desain",
  {
    id: pk(),
    nomorTiket: text("nomor_tiket").notNull().unique(),
    tahun: integer("tahun").notNull(),
    nomorUrut: integer("nomor_urut").notNull(),
    jenisMateri: jenisMateriEnum("jenis_materi").notNull(),
    judul: text("judul").notNull(),
    pemohonId: uuid("pemohon_id")
      .notNull()
      .references(() => appUser.id, { onDelete: "restrict" }),
    bidangId: uuid("bidang_id").references(() => bidang.id, { onDelete: "set null" }),
    kegiatanId: uuid("kegiatan_id").references(() => kegiatan.id, { onDelete: "set null" }),
    isiTeks: text("isi_teks").notNull(),
    ukuranPlatform: text("ukuran_platform").notNull(),
    lampiranPaths: jsonb("lampiran_paths").notNull().default(sql`'[]'::jsonb`),
    tenggat: tstz("tenggat").notNull(),
    mendesak: boolean("mendesak").notNull().default(false),
    alasanMendesak: text("alasan_mendesak"),
    status: statusRequestEnum("status").notNull().default("Diajukan"),
    pengerjaId: uuid("pengerja_id").references(() => anggota.id, { onDelete: "set null" }),
    jumlahRevisi: integer("jumlah_revisi").notNull().default(0),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("request_desain_tahun_urut_uq").on(t.tahun, t.nomorUrut),
    index("request_desain_status_idx").on(t.status),
    check("request_desain_pemohon_scope", sql`${t.bidangId} is not null or ${t.kegiatanId} is not null`),
    check("request_desain_mendesak_alasan", sql`not ${t.mendesak} or ${t.alasanMendesak} is not null`),
    check("request_desain_revisi_nonneg", sql`${t.jumlahRevisi} >= 0`),
  ],
);

export const versiDesain = pgTable(
  "versi_desain",
  {
    id: pk(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => requestDesain.id, { onDelete: "cascade" }),
    nomorVersi: integer("nomor_versi").notNull(),
    berkasPath: text("berkas_path").notNull(),
    isFinal: boolean("is_final").notNull().default(false),
    diunggahOleh: uuid("diunggah_oleh").references(() => appUser.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("versi_desain_uq").on(t.requestId, t.nomorVersi)],
);

export const riwayatRequest = pgTable(
  "riwayat_request",
  {
    id: pk(),
    requestId: uuid("request_id")
      .notNull()
      .references(() => requestDesain.id, { onDelete: "cascade" }),
    dariStatus: statusRequestEnum("dari_status"),
    keStatus: statusRequestEnum("ke_status").notNull(),
    pelakuId: uuid("pelaku_id").references(() => appUser.id, { onDelete: "set null" }),
    catatan: text("catatan"),
    waktu: tstz("waktu").notNull().defaultNow(),
  },
  (t) => [index("riwayat_request_request_idx").on(t.requestId)],
);

/**
 * Konten Portal_Publik: berita dan galeri (Req 28.2).
 * - `terbit` + `terbit_pada`: tampil publik bila `terbit` dan `terbit_pada <= now()` (tanggal masa depan = terjadwal).
 * - `format_isi`: `teks` (isi lama, teks polos) atau `html` (editor; disaring allow-list sebelum disimpan).
 * - `slug_lama`: alamat lama yang dialihkan ke `slug` setelah alamat berita yang pernah terbit diubah.
 * - `pertama_terbit_pada`: saat konten pertama kali tampil publik; sejak itu slug tidak lagi mengikuti judul.
 */
export const kontenPublik = pgTable(
  "konten_publik",
  {
    id: pk(),
    jenis: jenisKontenEnum("jenis").notNull(),
    judul: text("judul").notNull(),
    slug: text("slug").notNull().unique(),
    isi: text("isi"),
    formatIsi: text("format_isi").notNull().default("teks"),
    mediaPaths: jsonb("media_paths").notNull().default(sql`'[]'::jsonb`),
    terbit: boolean("terbit").notNull().default(false),
    terbitPada: tstz("terbit_pada"),
    pertamaTerbitPada: tstz("pertama_terbit_pada"),
    slugLama: text("slug_lama").array().notNull().default(sql`'{}'::text[]`),
    penulisId: uuid("penulis_id").references(() => appUser.id, { onDelete: "set null" }),
    createdAt: createdAt(),
    diperbaruiPada: tstz("diperbarui_pada").notNull().defaultNow(),
  },
  (t) => [
    check("konten_publik_format_isi", sql`${t.formatIsi} in ('teks', 'html')`),
    index("konten_publik_terbit_idx").on(t.jenis, t.terbit, t.terbitPada),
    index("konten_publik_slug_lama_idx").using("gin", t.slugLama),
  ],
);
