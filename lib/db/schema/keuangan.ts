import { sql } from "drizzle-orm";
import { type AnyPgColumn, bigint, boolean, check, date, index, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAt, pk, tstz } from "./_helpers";
import { appUser, bidang } from "./akun";
import { anggota } from "./anggota";
import { jenisTransaksiEnum, namaBukuKasEnum, statusBuktiEnum, statusIuranEnum, statusPengajuanDanaEnum } from "./enums";
import { kegiatan } from "./kegiatan";

/** Nominal rupiah bulat (bigint, mode number aman sampai 2^53). */
const rupiah = (name: string) => bigint(name, { mode: "number" });

/** Saldo TIDAK disimpan; dihitung dari transaksi (Req 17.3). */
export const bukuKas = pgTable("buku_kas", {
  id: pk(),
  nama: namaBukuKasEnum("nama").notNull().unique(),
  saldoAwal: rupiah("saldo_awal").notNull().default(0),
  createdAt: createdAt(),
});

export const pengajuanDana = pgTable(
  "pengajuan_dana",
  {
    id: pk(),
    kegiatanId: uuid("kegiatan_id").references(() => kegiatan.id, { onDelete: "set null" }),
    bidangId: uuid("bidang_id").references(() => bidang.id, { onDelete: "set null" }),
    diajukanOleh: uuid("diajukan_oleh")
      .notNull()
      .references(() => appUser.id, { onDelete: "restrict" }),
    /** [{ pos, nominal }] */
    posBiaya: jsonb("pos_biaya").notNull(),
    total: rupiah("total").notNull(),
    tanggalDibutuhkan: date("tanggal_dibutuhkan", { mode: "string" }).notNull(),
    status: statusPengajuanDanaEnum("status").notNull().default("Diajukan"),
    disetujuiBendaharaOleh: uuid("disetujui_bendahara_oleh").references(() => appUser.id, { onDelete: "set null" }),
    disetujuiKetuaOleh: uuid("disetujui_ketua_oleh").references(() => appUser.id, { onDelete: "set null" }),
    alasanTolak: text("alasan_tolak"),
    createdAt: createdAt(),
  },
  (t) => [check("pengajuan_dana_total_positif", sql`${t.total} > 0`)],
);

export const transaksi = pgTable(
  "transaksi",
  {
    id: pk(),
    bukuKasId: uuid("buku_kas_id")
      .notNull()
      .references(() => bukuKas.id, { onDelete: "restrict" }),
    tanggal: date("tanggal", { mode: "string" }).notNull(),
    jenis: jenisTransaksiEnum("jenis").notNull(),
    nominal: rupiah("nominal").notNull(),
    kategori: text("kategori").notNull(),
    keterangan: text("keterangan"),
    kegiatanId: uuid("kegiatan_id").references(() => kegiatan.id, { onDelete: "set null" }),
    pengajuanDanaId: uuid("pengajuan_dana_id").references((): AnyPgColumn => pengajuanDana.id, { onDelete: "set null" }),
    buktiPath: text("bukti_path"),
    buktiStatus: statusBuktiEnum("bukti_status").notNull().default("belum"),
    dibatalkan: boolean("dibatalkan").notNull().default(false),
    alasanUbah: text("alasan_ubah"),
    dicatatOleh: uuid("dicatat_oleh").references(() => appUser.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    check("transaksi_nominal_positif", sql`${t.nominal} > 0`),
    index("transaksi_buku_tanggal_idx").on(t.bukuKasId, t.tanggal),
  ],
);

export const anggaran = pgTable(
  "anggaran",
  {
    id: pk(),
    kegiatanId: uuid("kegiatan_id").references(() => kegiatan.id, { onDelete: "cascade" }),
    bidangId: uuid("bidang_id").references(() => bidang.id, { onDelete: "cascade" }),
    nominal: rupiah("nominal").notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check("anggaran_nominal_nonneg", sql`${t.nominal} >= 0`),
    check("anggaran_target", sql`${t.kegiatanId} is not null or ${t.bidangId} is not null`),
  ],
);

export const iuran = pgTable(
  "iuran",
  {
    id: pk(),
    anggotaId: uuid("anggota_id")
      .notNull()
      .references(() => anggota.id, { onDelete: "cascade" }),
    /** Tanggal 1 bulan tagihan. */
    bulan: date("bulan", { mode: "string" }).notNull(),
    nominal: rupiah("nominal").notNull(),
    status: statusIuranEnum("status").notNull().default("Belum Lunas"),
    buktiPath: text("bukti_path"),
    transaksiId: uuid("transaksi_id").references(() => transaksi.id, { onDelete: "set null" }),
    diverifikasiPada: tstz("diverifikasi_pada"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("iuran_anggota_bulan_uq").on(t.anggotaId, t.bulan),
    // Adat Racana: minimal Rp1.000 per bulan.
    check("iuran_nominal_minimal", sql`${t.nominal} >= 1000`),
    check("iuran_bulan_tanggal_1", sql`extract(day from ${t.bulan}) = 1`),
  ],
);
