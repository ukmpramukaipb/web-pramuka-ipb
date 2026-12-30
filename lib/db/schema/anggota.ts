import { sql } from "drizzle-orm";
import { type AnyPgColumn, boolean, check, date, index, integer, jsonb, pgTable, text, uniqueIndex, uuid } from "drizzle-orm/pg-core";
import { createdAt, pk, tstz } from "./_helpers";
import { appUser, bidang, periode } from "./akun";
import {
  agamaEnum,
  alasanTidakAktifEnum,
  bentukPembinaanEnum,
  golonganDarahEnum,
  hasilPembinaanEnum,
  jenisKelaminEnum,
  jenisPersetujuanEnum,
  jenisSkuSkkEnum,
  jenjangEnum,
  racanaEnum,
  statusAnggotaEnum,
  statusPersetujuanEnum,
} from "./enums";

/** Data induk Anggota (Req 3.1). Pendaftar publik disatukan di sini dengan status `pendaftar` (Req 29). */
export const anggota = pgTable(
  "anggota",
  {
    id: pk(),
    userId: uuid("user_id").references((): AnyPgColumn => appUser.id, { onDelete: "set null" }),
    nama: text("nama").notNull(),
    nim: text("nim"),
    jenisKelamin: jenisKelaminEnum("jenis_kelamin").notNull(),
    racana: racanaEnum("racana").notNull(),
    fakultas: text("fakultas"),
    angkatan: integer("angkatan"),
    kontak: text("kontak"),
    email: text("email"),
    jenjang: jenjangEnum("jenjang").notNull().default("tamu"),
    tglPelantikanTamu: date("tgl_pelantikan_tamu", { mode: "string" }),
    tglPelantikanCalon: date("tgl_pelantikan_calon", { mode: "string" }),
    tglPelantikanPandega: date("tgl_pelantikan_pandega", { mode: "string" }),
    bidangId: uuid("bidang_id").references((): AnyPgColumn => bidang.id, { onDelete: "set null" }),
    status: statusAnggotaEnum("status").notNull().default("pendaftar"),
    alasanBerakhir: text("alasan_berakhir"),
    motivasi: text("motivasi"),
    /** Periode terakhir saat Anggota mengisi daftar ulang (Req 3.5). */
    daftarUlangPeriodeId: uuid("daftar_ulang_periode_id").references((): AnyPgColumn => periode.id, { onDelete: "set null" }),
    /*
     * Data diri yang dilengkapi Anggota sendiri (atau Sekretaris). Semuanya data pribadi: hanya tampil ke pemiliknya dan
     * Peran yang boleh membuka detail Anggota. Golongan darah dan catatan kesehatan lebih sempit lagi (izin
     * `anggota.kesehatan`, lihat lib/services/anggota/privasi.ts).
     */
    tempatLahir: text("tempat_lahir"),
    tanggalLahir: date("tanggal_lahir", { mode: "string" }),
    agama: agamaEnum("agama"),
    alamatDomisili: text("alamat_domisili"),
    golonganDarah: golonganDarahEnum("golongan_darah"),
    kontakDaruratNama: text("kontak_darurat_nama"),
    kontakDaruratHubungan: text("kontak_darurat_hubungan"),
    kontakDaruratTelepon: text("kontak_darurat_telepon"),
    catatanKesehatan: text("catatan_kesehatan"),
    dataDiriDiperbaruiPada: tstz("data_diri_diperbarui_pada"),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("anggota_nim_uq").on(t.nim).where(sql`${t.nim} is not null`),
    uniqueIndex("anggota_user_uq").on(t.userId).where(sql`${t.userId} is not null`),
    index("anggota_bidang_idx").on(t.bidangId),
    check("anggota_angkatan_valid", sql`${t.angkatan} is null or ${t.angkatan} between 1960 and 2100`),
    check("anggota_alamat_domisili_panjang", sql`${t.alamatDomisili} is null or char_length(${t.alamatDomisili}) <= 300`),
    check("anggota_catatan_kesehatan_panjang", sql`${t.catatanKesehatan} is null or char_length(${t.catatanKesehatan}) <= 500`),
  ],
);

export const riwayatJenjang = pgTable(
  "riwayat_jenjang",
  {
    id: pk(),
    anggotaId: uuid("anggota_id")
      .notNull()
      .references(() => anggota.id, { onDelete: "cascade" }),
    jenjangLama: jenjangEnum("jenjang_lama"),
    jenjangBaru: jenjangEnum("jenjang_baru").notNull(),
    tanggal: date("tanggal", { mode: "string" }).notNull(),
    diubahOleh: uuid("diubah_oleh").references(() => appUser.id, { onDelete: "set null" }),
    createdAt: createdAt(),
  },
  (t) => [index("riwayat_jenjang_anggota_idx").on(t.anggotaId)],
);

export const progresSkuSkk = pgTable(
  "progres_sku_skk",
  {
    id: pk(),
    anggotaId: uuid("anggota_id")
      .notNull()
      .references(() => anggota.id, { onDelete: "cascade" }),
    jenis: jenisSkuSkkEnum("jenis").notNull(),
    butir: text("butir").notNull(),
    tanggalSah: date("tanggal_sah", { mode: "string" }),
    disahkanOleh: uuid("disahkan_oleh").references(() => appUser.id, { onDelete: "set null" }),
  },
  (t) => [uniqueIndex("progres_sku_skk_uq").on(t.anggotaId, t.jenis, t.butir)],
);

/** Bobot komponen Skor_Keaktifan (Req 12.2). Baris terbaru berlaku; total wajib 100. */
export const bobotKeaktifan = pgTable(
  "bobot_keaktifan",
  {
    id: pk(),
    presensi: integer("presensi").notNull(),
    tugas: integer("tugas").notNull(),
    rekaKerja: integer("reka_kerja").notNull(),
    iuran: integer("iuran").notNull(),
    berlakuMulai: tstz("berlaku_mulai").notNull().defaultNow(),
    diubahOleh: uuid("diubah_oleh").references(() => appUser.id, { onDelete: "set null" }),
  },
  (t) => [
    check("bobot_keaktifan_rentang", sql`least(${t.presensi}, ${t.tugas}, ${t.rekaKerja}, ${t.iuran}) >= 0`),
    check("bobot_keaktifan_total_100", sql`${t.presensi} + ${t.tugas} + ${t.rekaKerja} + ${t.iuran} = 100`),
  ],
);

export const skorKeaktifan = pgTable(
  "skor_keaktifan",
  {
    id: pk(),
    anggotaId: uuid("anggota_id")
      .notNull()
      .references(() => anggota.id, { onDelete: "cascade" }),
    /** Tanggal akhir Jendela_Penilaian yang dihitung. */
    periodeHitung: date("periode_hitung", { mode: "string" }).notNull(),
    skor: integer("skor").notNull(),
    komponen: jsonb("komponen").notNull(),
    dihitungPada: tstz("dihitung_pada").notNull().defaultNow(),
  },
  (t) => [
    check("skor_keaktifan_rentang", sql`${t.skor} between 0 and 100`),
    uniqueIndex("skor_keaktifan_anggota_periode_uq").on(t.anggotaId, t.periodeHitung),
  ],
);

export const penandaTidakAktif = pgTable(
  "penanda_tidak_aktif",
  {
    id: pk(),
    anggotaId: uuid("anggota_id")
      .notNull()
      .references(() => anggota.id, { onDelete: "cascade" }),
    aktif: boolean("aktif").notNull().default(true),
    alasan: alasanTidakAktifEnum("alasan").notNull(),
    ditandaiPada: tstz("ditandai_pada").notNull().defaultNow(),
    dipulihkanPada: tstz("dipulihkan_pada"),
  },
  (t) => [
    // Paling banyak satu tanda aktif per Anggota.
    uniqueIndex("penanda_tidak_aktif_satu_aktif_uq").on(t.anggotaId).where(sql`${t.aktif} = true`),
  ],
);

export const tindakLanjutPembinaan = pgTable(
  "tindak_lanjut_pembinaan",
  {
    id: pk(),
    anggotaId: uuid("anggota_id")
      .notNull()
      .references(() => anggota.id, { onDelete: "cascade" }),
    olehId: uuid("oleh_id")
      .notNull()
      .references(() => appUser.id, { onDelete: "restrict" }),
    tanggal: date("tanggal", { mode: "string" }).notNull(),
    bentuk: bentukPembinaanEnum("bentuk").notNull(),
    ringkasan: text("ringkasan").notNull(),
    hasil: hasilPembinaanEnum("hasil").notNull(),
    createdAt: createdAt(),
  },
  (t) => [index("tindak_lanjut_anggota_idx").on(t.anggotaId)],
);

export const suratPeringatan = pgTable(
  "surat_peringatan",
  {
    id: pk(),
    anggotaId: uuid("anggota_id")
      .notNull()
      .references(() => anggota.id, { onDelete: "cascade" }),
    nomorUrut: integer("nomor_urut").notNull(),
    olehId: uuid("oleh_id")
      .notNull()
      .references(() => appUser.id, { onDelete: "restrict" }),
    tanggal: date("tanggal", { mode: "string" }).notNull(),
    alasan: text("alasan"),
  },
  (t) => [
    uniqueIndex("surat_peringatan_urut_uq").on(t.anggotaId, t.nomorUrut),
    check("surat_peringatan_urut_positif", sql`${t.nomorUrut} >= 1`),
  ],
);

/** Pengajuan Dewan Racana yang diputuskan Pembina (Req 15.6). */
export const persetujuanPembina = pgTable(
  "persetujuan_pembina",
  {
    id: pk(),
    anggotaId: uuid("anggota_id")
      .notNull()
      .references(() => anggota.id, { onDelete: "cascade" }),
    jenis: jenisPersetujuanEnum("jenis").notNull(),
    alasanPengajuan: text("alasan_pengajuan").notNull(),
    diajukanOleh: uuid("diajukan_oleh")
      .notNull()
      .references(() => appUser.id, { onDelete: "restrict" }),
    status: statusPersetujuanEnum("status").notNull().default("Menunggu"),
    diputuskanOleh: uuid("diputuskan_oleh").references(() => appUser.id, { onDelete: "set null" }),
    catatanKeputusan: text("catatan_keputusan"),
    diputuskanPada: tstz("diputuskan_pada"),
    createdAt: createdAt(),
  },
  (t) => [index("persetujuan_pembina_status_idx").on(t.status)],
);
