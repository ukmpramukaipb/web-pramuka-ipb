import { sql } from "drizzle-orm";
import { bigint, boolean, check, date, index, integer, pgTable, primaryKey, text, uuid } from "drizzle-orm/pg-core";
import { createdAt, pk, tstz } from "./_helpers";
import { appUser, bidang } from "./akun";
import { anggota } from "./anggota";
import { statusKegiatanEnum, statusTugasEnum } from "./enums";
import { rapat } from "./rapat";

export const programKerja = pgTable("program_kerja", {
  id: pk(),
  bidangId: uuid("bidang_id")
    .notNull()
    .references(() => bidang.id, { onDelete: "cascade" }),
  nama: text("nama").notNull(),
  tujuan: text("tujuan"),
  sasaran: text("sasaran"),
  perkiraanWaktu: text("perkiraan_waktu"),
  /** Rupiah bulat. */
  perkiraanAnggaran: bigint("perkiraan_anggaran", { mode: "number" }),
  disahkan: boolean("disahkan").notNull().default(false),
  tanggalSah: date("tanggal_sah", { mode: "string" }),
  createdAt: createdAt(),
});

export const kegiatan = pgTable(
  "kegiatan",
  {
    id: pk(),
    programKerjaId: uuid("program_kerja_id").references(() => programKerja.id, { onDelete: "set null" }),
    bidangId: uuid("bidang_id").references(() => bidang.id, { onDelete: "set null" }),
    nama: text("nama").notNull(),
    mulai: date("mulai", { mode: "string" }).notNull(),
    selesai: date("selesai", { mode: "string" }).notNull(),
    lokasi: text("lokasi"),
    /** Anggota yang menjadi Ketua_Reka_Kerja (scope "-kegiatan" pada matriks RBAC). */
    ketuaRekaId: uuid("ketua_reka_id").references(() => anggota.id, { onDelete: "set null" }),
    status: statusKegiatanEnum("status").notNull().default("Direncanakan"),
    createdAt: createdAt(),
  },
  (t) => [check("kegiatan_rentang_valid", sql`${t.selesai} >= ${t.mulai}`), index("kegiatan_ketua_reka_idx").on(t.ketuaRekaId)],
);

export const rekaKerja = pgTable("reka_kerja", {
  id: pk(),
  kegiatanId: uuid("kegiatan_id")
    .notNull()
    .unique()
    .references(() => kegiatan.id, { onDelete: "cascade" }),
  nama: text("nama").notNull(),
  createdAt: createdAt(),
});

export const rekaAnggota = pgTable(
  "reka_anggota",
  {
    rekaKerjaId: uuid("reka_kerja_id")
      .notNull()
      .references(() => rekaKerja.id, { onDelete: "cascade" }),
    anggotaId: uuid("anggota_id")
      .notNull()
      .references(() => anggota.id, { onDelete: "cascade" }),
    jabatan: text("jabatan"),
  },
  (t) => [primaryKey({ columns: [t.rekaKerjaId, t.anggotaId] })],
);

export const laporanPerkembangan = pgTable("laporan_perkembangan", {
  id: pk(),
  kegiatanId: uuid("kegiatan_id")
    .notNull()
    .references(() => kegiatan.id, { onDelete: "cascade" }),
  teks: text("teks").notNull(),
  fotoPath: text("foto_path"),
  olehId: uuid("oleh_id").references(() => appUser.id, { onDelete: "set null" }),
  waktu: tstz("waktu").notNull().defaultNow(),
});

/** Delegasi_Racana ke kegiatan luar (Req 10.7). */
export const delegasi = pgTable("delegasi", {
  id: pk(),
  kegiatanId: uuid("kegiatan_id").references(() => kegiatan.id, { onDelete: "set null" }),
  namaKegiatanLuar: text("nama_kegiatan_luar").notNull(),
  anggotaId: uuid("anggota_id")
    .notNull()
    .references(() => anggota.id, { onDelete: "cascade" }),
  suratTugasPath: text("surat_tugas_path"),
  tanggalSelesai: date("tanggal_selesai", { mode: "string" }).notNull(),
  createdAt: createdAt(),
});

export const tugas = pgTable(
  "tugas",
  {
    id: pk(),
    judul: text("judul").notNull(),
    deskripsi: text("deskripsi"),
    penerimaId: uuid("penerima_id")
      .notNull()
      .references(() => anggota.id, { onDelete: "cascade" }),
    pemberiId: uuid("pemberi_id").references(() => appUser.id, { onDelete: "set null" }),
    tenggat: tstz("tenggat").notNull(),
    kegiatanId: uuid("kegiatan_id").references(() => kegiatan.id, { onDelete: "set null" }),
    bidangId: uuid("bidang_id").references(() => bidang.id, { onDelete: "set null" }),
    /** Rapat asal bila Tugas berasal dari butir tindak lanjut Risalah_Rapat (Req 9.2). */
    rapatId: uuid("rapat_id").references(() => rapat.id, { onDelete: "set null" }),
    status: statusTugasEnum("status").notNull().default("Baru"),
    waktuSelesai: tstz("waktu_selesai"),
    nilaiKualitas: integer("nilai_kualitas"),
    catatan: text("catatan"),
    createdAt: createdAt(),
  },
  (t) => [
    index("tugas_penerima_idx").on(t.penerimaId),
    check("tugas_nilai_kualitas_rentang", sql`${t.nilaiKualitas} is null or ${t.nilaiKualitas} between 1 and 5`),
  ],
);
