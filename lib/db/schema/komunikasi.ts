import { sql } from "drizzle-orm";
import { boolean, check, index, integer, jsonb, pgTable, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { createdAt, pk, tstz } from "./_helpers";
import { appUser } from "./akun";
import { kanalOutboxEnum, kategoriNotifikasiEnum, statusOutboxEnum } from "./enums";

export const percakapan = pgTable("percakapan", {
  id: pk(),
  judul: text("judul"),
  dibuatOleh: uuid("dibuat_oleh").references(() => appUser.id, { onDelete: "set null" }),
  createdAt: createdAt(),
});

/** Hanya peserta yang boleh membaca percakapan (Req 16.6, ditegakkan RLS). */
export const pesertaPercakapan = pgTable(
  "peserta_percakapan",
  {
    percakapanId: uuid("percakapan_id")
      .notNull()
      .references(() => percakapan.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUser.id, { onDelete: "cascade" }),
    terakhirDibaca: tstz("terakhir_dibaca"),
  },
  (t) => [primaryKey({ columns: [t.percakapanId, t.userId] }), index("peserta_percakapan_user_idx").on(t.userId)],
);

export const pesan = pgTable(
  "pesan",
  {
    id: pk(),
    percakapanId: uuid("percakapan_id")
      .notNull()
      .references(() => percakapan.id, { onDelete: "cascade" }),
    pengirimId: uuid("pengirim_id")
      .notNull()
      .references(() => appUser.id, { onDelete: "restrict" }),
    isi: text("isi").notNull(),
    dibaca: boolean("dibaca").notNull().default(false),
    createdAt: createdAt(),
  },
  (t) => [index("pesan_percakapan_idx").on(t.percakapanId, t.createdAt)],
);

export const notifikasi = pgTable(
  "notifikasi",
  {
    id: pk(),
    userId: uuid("user_id")
      .notNull()
      .references(() => appUser.id, { onDelete: "cascade" }),
    kategori: kategoriNotifikasiEnum("kategori").notNull(),
    judul: text("judul").notNull(),
    isi: text("isi"),
    tautan: text("tautan"),
    dibaca: boolean("dibaca").notNull().default(false),
    dibuatPada: tstz("dibuat_pada").notNull().defaultNow(),
  },
  (t) => [index("notifikasi_user_dibaca_idx").on(t.userId, t.dibaca)],
);

/** Antrean email & pengingat terjadwal (Req 25.4: retry ≤3 kali dengan backoff). */
export const notificationOutbox = pgTable(
  "notification_outbox",
  {
    id: pk(),
    userId: uuid("user_id").references(() => appUser.id, { onDelete: "cascade" }),
    kanal: kanalOutboxEnum("kanal").notNull(),
    kategori: kategoriNotifikasiEnum("kategori").notNull(),
    payload: jsonb("payload").notNull(),
    /** Kunci idempoten agar pengingat yang sama tidak diantrekan dua kali. */
    dedupeKey: text("dedupe_key").unique(),
    status: statusOutboxEnum("status").notNull().default("menunggu"),
    retryCount: integer("retry_count").notNull().default(0),
    nextAttempt: tstz("next_attempt").notNull().defaultNow(),
    errorTerakhir: text("error_terakhir"),
    createdAt: createdAt(),
  },
  (t) => [
    index("notification_outbox_due_idx").on(t.status, t.nextAttempt),
    check("notification_outbox_retry_max", sql`${t.retryCount} between 0 and 3`),
  ],
);

/** Preferensi email per kategori (Req 25.2). Tidak ada baris = email nonaktif. */
export const preferensiNotifikasi = pgTable(
  "preferensi_notifikasi",
  {
    userId: uuid("user_id")
      .notNull()
      .references(() => appUser.id, { onDelete: "cascade" }),
    kategori: kategoriNotifikasiEnum("kategori").notNull(),
    email: boolean("email").notNull().default(false),
  },
  (t) => [primaryKey({ columns: [t.userId, t.kategori] })],
);
