import { sql } from "drizzle-orm";
import { type AnyPgColumn, bigint, boolean, check, date, index, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAt, pk, tstz } from "./_helpers";
import { appUser, bidang } from "./akun";
import { anggota } from "./anggota";
import { jenisTransaksiEnum, jenjangEnum, namaBukuKasEnum, statusBuktiEnum, statusIuranEnum, statusPengajuanDanaEnum, statusTagihanAnggotaEnum } from "./enums";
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

/**
 * Tagihan sekali bayar dari Bendahara (mis. kaos angkatan, iuran kemah). Dibayar lewat satu QRIS statis
 * (`pengaturan_sistem` kunci `qris_pembayaran`); Bendahara memverifikasi klaim secara manual.
 */
export const tagihan = pgTable(
  "tagihan",
  {
    id: pk(),
    judul: text("judul").notNull(),
    keterangan: text("keterangan"),
    nominal: rupiah("nominal").notNull(),
    /** Tanggal terakhir pembayaran (WIB). */
    tenggat: date("tenggat", { mode: "string" }).notNull(),
    /** Buku kas bawaan untuk Pemasukan saat pembayaran diverifikasi. */
    bukuKasId: uuid("buku_kas_id")
      .notNull()
      .references(() => bukuKas.id, { onDelete: "restrict" }),
    /** Sasaran saat dibuat (untuk tampilan): seluruh Anggota aktif, satu jenjang, atau pilihan. */
    sasaran: text("sasaran", { enum: ["semua", "jenjang", "pilihan"] }).notNull(),
    sasaranJenjang: jenjangEnum("sasaran_jenjang"),
    /** Ditutup = Anggota tidak bisa lagi mengirim klaim bayar. */
    ditutup: boolean("ditutup").notNull().default(false),
    ditutupPada: tstz("ditutup_pada"),
    dibuatOleh: uuid("dibuat_oleh").references(() => appUser.id, { onDelete: "set null" }),
    dibuatPada: tstz("dibuat_pada").notNull().defaultNow(),
  },
  (t) => [
    check("tagihan_nominal_minimal", sql`${t.nominal} >= 1000`),
    check("tagihan_sasaran_valid", sql`${t.sasaran} in ('semua', 'jenjang', 'pilihan')`),
    check("tagihan_sasaran_jenjang", sql`${t.sasaran} <> 'jenjang' or ${t.sasaranJenjang} is not null`),
    index("tagihan_dibuat_idx").on(t.dibuatPada),
  ],
);

/** Satu baris per Anggota sasaran Tagihan. */
export const tagihanAnggota = pgTable(
  "tagihan_anggota",
  {
    id: pk(),
    tagihanId: uuid("tagihan_id")
      .notNull()
      .references(() => tagihan.id, { onDelete: "cascade" }),
    anggotaId: uuid("anggota_id")
      .notNull()
      .references(() => anggota.id, { onDelete: "cascade" }),
    status: statusTagihanAnggotaEnum("status").notNull().default("belum_bayar"),
    /** Waktu Anggota menekan "Saya sudah bayar". */
    klaimPada: tstz("klaim_pada"),
    /** Bukti bayar opsional dari Anggota (bucket `bukti`). */
    buktiPath: text("bukti_path"),
    catatanAnggota: text("catatan_anggota"),
    /** Alasan klaim terakhir ditolak; dikosongkan saat klaim baru dikirim. */
    alasanTolak: text("alasan_tolak"),
    /** Catatan Bendahara: bayar tunai tanpa klaim atau alasan dibebaskan. */
    catatanBendahara: text("catatan_bendahara"),
    diverifikasiOleh: uuid("diverifikasi_oleh").references(() => appUser.id, { onDelete: "set null" }),
    diverifikasiPada: tstz("diverifikasi_pada"),
    /** Pemasukan yang dibuat saat Lunas. */
    transaksiId: uuid("transaksi_id").references(() => transaksi.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("tagihan_anggota_uq").on(t.tagihanId, t.anggotaId),
    index("tagihan_anggota_anggota_idx").on(t.anggotaId),
    index("tagihan_anggota_status_idx").on(t.status),
    uniqueIndex("tagihan_anggota_transaksi_uq").on(t.transaksiId).where(sql`${t.transaksiId} is not null`),
  ],
);
