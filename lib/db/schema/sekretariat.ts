import { sql } from "drizzle-orm";
import { check, date, index, integer, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAt, pk } from "./_helpers";
import { appUser, bidang, periode } from "./akun";
import { anggota } from "./anggota";
import { jenisDokumenEnum, kondisiBarangEnum, statusPeminjamanEnum, tingkatAksesEnum } from "./enums";
import { kegiatan, tugas } from "./kegiatan";

/** Dokumen & arsip (Req 26). Akses baca ditegakkan RLS berdasarkan `tingkat_akses`. */
export const dokumen = pgTable(
  "dokumen",
  {
    id: pk(),
    judul: text("judul").notNull(),
    jenis: jenisDokumenEnum("jenis").notNull(),
    periodeId: uuid("periode_id")
      .notNull()
      .references(() => periode.id, { onDelete: "restrict" }),
    bidangId: uuid("bidang_id").references(() => bidang.id, { onDelete: "set null" }),
    kegiatanId: uuid("kegiatan_id").references(() => kegiatan.id, { onDelete: "set null" }),
    tingkatAkses: tingkatAksesEnum("tingkat_akses").notNull(),
    /** Null = berkas belum diunggah (mis. Surat Keluar yang baru diberi nomor). */
    berkasPath: text("berkas_path"),
    /** Bucket Storage tempat `berkas_path` berada: `dokumen` untuk unggahan, `desain` untuk versi final Request_Desain (tanpa salin). */
    berkasBucket: text("berkas_bucket").notNull().default("dokumen"),
    berkasNama: text("berkas_nama"),
    /** Metadata bebas (perihal, tujuan, catatan) yang ikut dicari. */
    keterangan: text("keterangan"),
    /** Asal dokumen, mis. `request_desain:<id>`. */
    sumber: text("sumber"),
    /** Tugas LPJ yang dipenuhi dokumen ini (Req 26.5). */
    tugasId: uuid("tugas_id").references(() => tugas.id, { onDelete: "set null" }),
    nomorSurat: text("nomor_surat"),
    /** Urut dan tahun (WIB) nomor Surat Keluar; unik bersama agar penomoran tidak pernah ganda (Req 26.4). */
    nomorUrut: integer("nomor_urut"),
    tahunSurat: integer("tahun_surat"),
    diunggahOleh: uuid("diunggah_oleh").references(() => appUser.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("dokumen_nomor_surat_uq").on(t.nomorSurat).where(sql`${t.nomorSurat} is not null`),
    uniqueIndex("dokumen_surat_urut_uq").on(t.tahunSurat, t.nomorUrut).where(sql`${t.nomorUrut} is not null`),
    index("dokumen_periode_idx").on(t.periodeId),
  ],
);

export const barangInventaris = pgTable(
  "barang_inventaris",
  {
    id: pk(),
    kode: text("kode").notNull().unique(),
    nama: text("nama").notNull(),
    kategori: text("kategori").notNull(),
    jumlahTotal: integer("jumlah_total").notNull(),
    kondisi: kondisiBarangEnum("kondisi").notNull().default("Baik"),
    lokasi: text("lokasi"),
    fotoPath: text("foto_path"),
    createdAt: createdAt(),
  },
  (t) => [check("barang_inventaris_jumlah_nonneg", sql`${t.jumlahTotal} >= 0`)],
);

/** Peminjaman barang (Req 27). Konservasi stok (tersedia + dipinjam = total) dijaga service + domain. */
export const peminjaman = pgTable(
  "peminjaman",
  {
    id: pk(),
    barangId: uuid("barang_id")
      .notNull()
      .references(() => barangInventaris.id, { onDelete: "restrict" }),
    peminjamId: uuid("peminjam_id")
      .notNull()
      .references(() => anggota.id, { onDelete: "restrict" }),
    jumlah: integer("jumlah").notNull(),
    tglPinjam: date("tgl_pinjam", { mode: "string" }).notNull(),
    tglKembali: date("tgl_kembali", { mode: "string" }).notNull(),
    tglDikembalikan: date("tgl_dikembalikan", { mode: "string" }),
    keperluan: text("keperluan").notNull(),
    status: statusPeminjamanEnum("status").notNull().default("Diajukan"),
    createdAt: createdAt(),
  },
  (t) => [
    check("peminjaman_jumlah_positif", sql`${t.jumlah} > 0`),
    check("peminjaman_rentang_valid", sql`${t.tglKembali} >= ${t.tglPinjam}`),
    index("peminjaman_barang_idx").on(t.barangId),
  ],
);
