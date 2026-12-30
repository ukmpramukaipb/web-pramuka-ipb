import { pgEnum } from "drizzle-orm/pg-core";
// Impor relatif (bukan alias `@/`) agar drizzle-kit dan tsx dapat memuat skema tanpa resolver alias.
import { ROLES } from "../../authz/roles";

/* Enum Postgres untuk seluruh status (design: Data Models). Nilai = teks yang tampil di domain. */

export const peranEnum = pgEnum("peran", ROLES);
export const statusAkunEnum = pgEnum("status_akun", ["aktif", "nonaktif"]);

export const jenisKelaminEnum = pgEnum("jenis_kelamin", ["L", "P"]);
export const racanaEnum = pgEnum("racana", ["stk", "ipk"]);
export const jenjangEnum = pgEnum("jenjang", ["tamu", "calon_pandega", "pandega"]);
export const statusAnggotaEnum = pgEnum("status_anggota", ["pendaftar", "aktif", "nonaktif", "alumni"]);
export const jenisSkuSkkEnum = pgEnum("jenis_sku_skk", ["sku", "skk"]);
/** Data diri Anggota (lengkapi data diri). Nilai sama dengan `AGAMA`/`GOLONGAN_DARAH` di lib/validation/anggota-data-diri.ts. */
export const agamaEnum = pgEnum("agama", ["Islam", "Protestan", "Katolik", "Hindu", "Buddha", "Konghucu"]);
export const golonganDarahEnum = pgEnum("golongan_darah", ["A", "B", "AB", "O", "tidak_tahu"]);

export const jenisRapatEnum = pgEnum("jenis_rapat", [
  "Musyawarah_Racana",
  "Musyawarah_Racana_Istimewa",
  "Rapat_Kerja",
  "Rapat_BPH",
  "Rapat_Pimpinan",
  "Rapat_Bidang",
  "Rapat_Koordinasi",
  "Rapat_Adat",
  "Rapat_Reka_Kerja",
  "Rapat_Evaluasi_Reka_Kerja",
  "Latihan",
]);
export const statusRapatEnum = pgEnum("status_rapat", ["terjadwal", "dibatalkan", "selesai"]);
export const statusPresensiEnum = pgEnum("status_presensi", ["Hadir", "Terlambat", "Izin", "Sakit", "Alpa"]);
export const jenisIzinEnum = pgEnum("jenis_izin", ["Izin", "Sakit"]);
export const statusIzinEnum = pgEnum("status_izin", ["Menunggu", "Disetujui", "Ditolak", "Terlambat_diajukan"]);

export const statusKegiatanEnum = pgEnum("status_kegiatan", ["Direncanakan", "Persiapan", "Berlangsung", "Selesai", "Dibatalkan"]);
export const statusTugasEnum = pgEnum("status_tugas", ["Baru", "Selesai_menunggu_verifikasi", "Diverifikasi", "Terlambat"]);

export const alasanTidakAktifEnum = pgEnum("alasan_tidak_aktif", ["skor", "alpa3"]);
export const bentukPembinaanEnum = pgEnum("bentuk_pembinaan", ["pesan", "telepon", "pertemuan"]);
export const hasilPembinaanEnum = pgEnum("hasil_pembinaan", ["aktif_kembali", "berkomitmen", "tidak_merespons", "mengundurkan_diri", "lainnya"]);
export const jenisPersetujuanEnum = pgEnum("jenis_persetujuan", ["pemberhentian", "rehabilitasi", "pelantikan_pandega", "penghargaan"]);
export const statusPersetujuanEnum = pgEnum("status_persetujuan", ["Menunggu", "Disetujui", "Ditolak"]);

export const namaBukuKasEnum = pgEnum("nama_buku_kas", ["Kas Induk", "Kas Dewan Racana", "Kas Kegiatan", "Sponsorship"]);
export const jenisTransaksiEnum = pgEnum("jenis_transaksi", ["Pemasukan", "Pengeluaran"]);
export const statusBuktiEnum = pgEnum("status_bukti", ["lengkap", "belum"]);
export const statusPengajuanDanaEnum = pgEnum("status_pengajuan_dana", ["Diajukan", "Disetujui", "Ditolak", "Dicairkan"]);
export const statusIuranEnum = pgEnum("status_iuran", ["Belum Lunas", "Lunas", "Menunggu Verifikasi"]);
/** Status satu Anggota pada sebuah Tagihan (dibayar lewat QRIS statis, diverifikasi manual Bendahara). */
export const statusTagihanAnggotaEnum = pgEnum("status_tagihan_anggota", ["belum_bayar", "menunggu_verifikasi", "lunas", "dibebaskan"]);

export const statusRequestEnum = pgEnum("status_request", [
  "Diajukan",
  "Ditolak",
  "Dalam_Antrean",
  "Dikerjakan",
  "Menunggu_Review",
  "Revisi",
  "Disetujui",
  "Selesai",
]);
export const jenisMateriEnum = pgEnum("jenis_materi", ["poster", "feed_instagram", "story", "banner", "sertifikat", "video_pendek", "lainnya"]);

export const kategoriNotifikasiEnum = pgEnum("kategori_notifikasi", [
  "rapat",
  "presensi",
  "tugas",
  "keaktifan",
  "keuangan",
  "request_desain",
  "pesan",
  "persetujuan",
  "dokumen",
  "inventaris",
  "sistem",
]);
export const statusOutboxEnum = pgEnum("status_outbox", ["menunggu", "terkirim", "gagal"]);
export const kanalOutboxEnum = pgEnum("kanal_outbox", ["email", "in_app"]);

export const jenisDokumenEnum = pgEnum("jenis_dokumen", [
  "LPJ_Kegiatan",
  "LPJ_Delegasi",
  "Surat_Masuk",
  "Surat_Keluar",
  "Surat_Tugas",
  "Surat_Mandat",
  "Risalah_Rapat",
  "Adat_Racana",
  "Laporan_Akhir_Bidang",
  "Lainnya",
]);
export const tingkatAksesEnum = pgEnum("tingkat_akses", ["Publik", "Anggota", "Pengurus", "BPH_Pembina"]);

export const kondisiBarangEnum = pgEnum("kondisi_barang", ["Baik", "Rusak_Ringan", "Rusak_Berat"]);
export const statusPeminjamanEnum = pgEnum("status_peminjaman", ["Diajukan", "Dipinjam", "Dikembalikan", "Terlambat", "Ditolak"]);

export const jenisKontenEnum = pgEnum("jenis_konten", ["berita", "galeri"]);
