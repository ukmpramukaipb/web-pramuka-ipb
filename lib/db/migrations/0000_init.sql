CREATE TYPE "public"."alasan_tidak_aktif" AS ENUM('skor', 'alpa3');--> statement-breakpoint
CREATE TYPE "public"."bentuk_pembinaan" AS ENUM('pesan', 'telepon', 'pertemuan');--> statement-breakpoint
CREATE TYPE "public"."hasil_pembinaan" AS ENUM('aktif_kembali', 'berkomitmen', 'tidak_merespons', 'mengundurkan_diri', 'lainnya');--> statement-breakpoint
CREATE TYPE "public"."jenis_dokumen" AS ENUM('LPJ_Kegiatan', 'LPJ_Delegasi', 'Surat_Masuk', 'Surat_Keluar', 'Surat_Tugas', 'Surat_Mandat', 'Risalah_Rapat', 'Adat_Racana', 'Laporan_Akhir_Bidang', 'Lainnya');--> statement-breakpoint
CREATE TYPE "public"."jenis_izin" AS ENUM('Izin', 'Sakit');--> statement-breakpoint
CREATE TYPE "public"."jenis_kelamin" AS ENUM('L', 'P');--> statement-breakpoint
CREATE TYPE "public"."jenis_konten" AS ENUM('berita', 'galeri');--> statement-breakpoint
CREATE TYPE "public"."jenis_materi" AS ENUM('poster', 'feed_instagram', 'story', 'banner', 'sertifikat', 'video_pendek', 'lainnya');--> statement-breakpoint
CREATE TYPE "public"."jenis_persetujuan" AS ENUM('pemberhentian', 'rehabilitasi', 'pelantikan_pandega', 'penghargaan');--> statement-breakpoint
CREATE TYPE "public"."jenis_rapat" AS ENUM('Musyawarah_Racana', 'Musyawarah_Racana_Istimewa', 'Rapat_Kerja', 'Rapat_BPH', 'Rapat_Pimpinan', 'Rapat_Bidang', 'Rapat_Koordinasi', 'Rapat_Adat', 'Rapat_Reka_Kerja', 'Rapat_Evaluasi_Reka_Kerja', 'Latihan');--> statement-breakpoint
CREATE TYPE "public"."jenis_sku_skk" AS ENUM('sku', 'skk');--> statement-breakpoint
CREATE TYPE "public"."jenis_transaksi" AS ENUM('Pemasukan', 'Pengeluaran');--> statement-breakpoint
CREATE TYPE "public"."jenjang" AS ENUM('tamu', 'calon_pandega', 'pandega');--> statement-breakpoint
CREATE TYPE "public"."kanal_outbox" AS ENUM('email', 'in_app');--> statement-breakpoint
CREATE TYPE "public"."kategori_notifikasi" AS ENUM('rapat', 'presensi', 'tugas', 'keaktifan', 'keuangan', 'request_desain', 'pesan', 'persetujuan', 'dokumen', 'inventaris', 'sistem');--> statement-breakpoint
CREATE TYPE "public"."kondisi_barang" AS ENUM('Baik', 'Rusak_Ringan', 'Rusak_Berat');--> statement-breakpoint
CREATE TYPE "public"."nama_buku_kas" AS ENUM('Kas Induk', 'Kas Dewan Racana', 'Kas Kegiatan', 'Sponsorship');--> statement-breakpoint
CREATE TYPE "public"."peran" AS ENUM('Pembina', 'Ketua_DR', 'Pemangku_Adat', 'Sekretaris', 'Bendahara', 'Kepala_Bidang', 'Staf_Huminfo', 'Ketua_Reka_Kerja', 'Anggota', 'Admin_Sistem');--> statement-breakpoint
CREATE TYPE "public"."racana" AS ENUM('stk', 'ipk');--> statement-breakpoint
CREATE TYPE "public"."status_akun" AS ENUM('aktif', 'nonaktif');--> statement-breakpoint
CREATE TYPE "public"."status_anggota" AS ENUM('pendaftar', 'aktif', 'nonaktif', 'alumni');--> statement-breakpoint
CREATE TYPE "public"."status_bukti" AS ENUM('lengkap', 'belum');--> statement-breakpoint
CREATE TYPE "public"."status_iuran" AS ENUM('Belum Lunas', 'Lunas', 'Menunggu Verifikasi');--> statement-breakpoint
CREATE TYPE "public"."status_izin" AS ENUM('Menunggu', 'Disetujui', 'Ditolak', 'Terlambat_diajukan');--> statement-breakpoint
CREATE TYPE "public"."status_kegiatan" AS ENUM('Direncanakan', 'Persiapan', 'Berlangsung', 'Selesai', 'Dibatalkan');--> statement-breakpoint
CREATE TYPE "public"."status_outbox" AS ENUM('menunggu', 'terkirim', 'gagal');--> statement-breakpoint
CREATE TYPE "public"."status_peminjaman" AS ENUM('Diajukan', 'Dipinjam', 'Dikembalikan', 'Terlambat', 'Ditolak');--> statement-breakpoint
CREATE TYPE "public"."status_pengajuan_dana" AS ENUM('Diajukan', 'Disetujui', 'Ditolak', 'Dicairkan');--> statement-breakpoint
CREATE TYPE "public"."status_persetujuan" AS ENUM('Menunggu', 'Disetujui', 'Ditolak');--> statement-breakpoint
CREATE TYPE "public"."status_presensi" AS ENUM('Hadir', 'Terlambat', 'Izin', 'Sakit', 'Alpa');--> statement-breakpoint
CREATE TYPE "public"."status_rapat" AS ENUM('terjadwal', 'dibatalkan', 'selesai');--> statement-breakpoint
CREATE TYPE "public"."status_request" AS ENUM('Diajukan', 'Ditolak', 'Dalam_Antrean', 'Dikerjakan', 'Menunggu_Review', 'Revisi', 'Disetujui', 'Selesai');--> statement-breakpoint
CREATE TYPE "public"."status_tugas" AS ENUM('Baru', 'Selesai_menunggu_verifikasi', 'Diverifikasi', 'Terlambat');--> statement-breakpoint
CREATE TYPE "public"."tingkat_akses" AS ENUM('Publik', 'Anggota', 'Pengurus', 'BPH_Pembina');--> statement-breakpoint
CREATE TABLE "app_user" (
	"id" uuid PRIMARY KEY NOT NULL,
	"email" text NOT NULL,
	"status" "status_akun" DEFAULT 'aktif' NOT NULL,
	"login_fail_count" integer DEFAULT 0 NOT NULL,
	"login_fail_window_start" timestamp with time zone,
	"locked_until" timestamp with time zone,
	"last_login_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "app_user_login_fail_count_nonneg" CHECK ("app_user"."login_fail_count" >= 0)
);
--> statement-breakpoint
CREATE TABLE "bidang" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"periode_id" uuid NOT NULL,
	"kode" text NOT NULL,
	"nama" text NOT NULL,
	"kepala_anggota_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pengaturan_sistem" (
	"kunci" text PRIMARY KEY NOT NULL,
	"nilai" jsonb NOT NULL,
	"diubah_oleh" uuid,
	"diubah_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "peran_assignment" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"role" "peran" NOT NULL,
	"bidang_id" uuid,
	"periode_id" uuid,
	"mulai" date DEFAULT current_date NOT NULL,
	"selesai" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "peran_assignment_rentang_valid" CHECK ("peran_assignment"."selesai" is null or "peran_assignment"."selesai" >= "peran_assignment"."mulai"),
	CONSTRAINT "peran_assignment_kabid_bidang" CHECK ("peran_assignment"."role" <> 'Kepala_Bidang' or "peran_assignment"."bidang_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "periode" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nama" text NOT NULL,
	"mulai" date NOT NULL,
	"selesai" date NOT NULL,
	"aktif" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "periode_rentang_valid" CHECK ("periode"."selesai" >= "periode"."mulai")
);
--> statement-breakpoint
CREATE TABLE "anggota" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"nama" text NOT NULL,
	"nim" text,
	"jenis_kelamin" "jenis_kelamin" NOT NULL,
	"racana" "racana" NOT NULL,
	"fakultas" text,
	"angkatan" integer,
	"kontak" text,
	"email" text,
	"jenjang" "jenjang" DEFAULT 'tamu' NOT NULL,
	"tgl_pelantikan_tamu" date,
	"tgl_pelantikan_calon" date,
	"tgl_pelantikan_pandega" date,
	"bidang_id" uuid,
	"status" "status_anggota" DEFAULT 'pendaftar' NOT NULL,
	"alasan_berakhir" text,
	"motivasi" text,
	"daftar_ulang_periode_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "anggota_angkatan_valid" CHECK ("anggota"."angkatan" is null or "anggota"."angkatan" between 1960 and 2100)
);
--> statement-breakpoint
CREATE TABLE "bobot_keaktifan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"presensi" integer NOT NULL,
	"tugas" integer NOT NULL,
	"reka_kerja" integer NOT NULL,
	"iuran" integer NOT NULL,
	"berlaku_mulai" timestamp with time zone DEFAULT now() NOT NULL,
	"diubah_oleh" uuid,
	CONSTRAINT "bobot_keaktifan_rentang" CHECK (least("bobot_keaktifan"."presensi", "bobot_keaktifan"."tugas", "bobot_keaktifan"."reka_kerja", "bobot_keaktifan"."iuran") >= 0),
	CONSTRAINT "bobot_keaktifan_total_100" CHECK ("bobot_keaktifan"."presensi" + "bobot_keaktifan"."tugas" + "bobot_keaktifan"."reka_kerja" + "bobot_keaktifan"."iuran" = 100)
);
--> statement-breakpoint
CREATE TABLE "penanda_tidak_aktif" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"anggota_id" uuid NOT NULL,
	"aktif" boolean DEFAULT true NOT NULL,
	"alasan" "alasan_tidak_aktif" NOT NULL,
	"ditandai_pada" timestamp with time zone DEFAULT now() NOT NULL,
	"dipulihkan_pada" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "persetujuan_pembina" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"anggota_id" uuid NOT NULL,
	"jenis" "jenis_persetujuan" NOT NULL,
	"alasan_pengajuan" text NOT NULL,
	"diajukan_oleh" uuid NOT NULL,
	"status" "status_persetujuan" DEFAULT 'Menunggu' NOT NULL,
	"diputuskan_oleh" uuid,
	"catatan_keputusan" text,
	"diputuskan_pada" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "progres_sku_skk" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"anggota_id" uuid NOT NULL,
	"jenis" "jenis_sku_skk" NOT NULL,
	"butir" text NOT NULL,
	"tanggal_sah" date,
	"disahkan_oleh" uuid
);
--> statement-breakpoint
CREATE TABLE "riwayat_jenjang" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"anggota_id" uuid NOT NULL,
	"jenjang_lama" "jenjang",
	"jenjang_baru" "jenjang" NOT NULL,
	"tanggal" date NOT NULL,
	"diubah_oleh" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "skor_keaktifan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"anggota_id" uuid NOT NULL,
	"periode_hitung" date NOT NULL,
	"skor" integer NOT NULL,
	"komponen" jsonb NOT NULL,
	"dihitung_pada" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "skor_keaktifan_rentang" CHECK ("skor_keaktifan"."skor" between 0 and 100)
);
--> statement-breakpoint
CREATE TABLE "surat_peringatan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"anggota_id" uuid NOT NULL,
	"nomor_urut" integer NOT NULL,
	"oleh_id" uuid NOT NULL,
	"tanggal" date NOT NULL,
	"alasan" text,
	CONSTRAINT "surat_peringatan_urut_positif" CHECK ("surat_peringatan"."nomor_urut" >= 1)
);
--> statement-breakpoint
CREATE TABLE "tindak_lanjut_pembinaan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"anggota_id" uuid NOT NULL,
	"oleh_id" uuid NOT NULL,
	"tanggal" date NOT NULL,
	"bentuk" "bentuk_pembinaan" NOT NULL,
	"ringkasan" text NOT NULL,
	"hasil" "hasil_pembinaan" NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "izin" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rapat_id" uuid NOT NULL,
	"anggota_id" uuid NOT NULL,
	"jenis" "jenis_izin" NOT NULL,
	"alasan" text NOT NULL,
	"bukti_path" text,
	"status" "status_izin" DEFAULT 'Menunggu' NOT NULL,
	"alasan_tolak" text,
	"diputuskan_oleh" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kode_presensi" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rapat_id" uuid NOT NULL,
	"token" text NOT NULL,
	"nonce" text NOT NULL,
	"berlaku_mulai" timestamp with time zone NOT NULL,
	"berlaku_sampai" timestamp with time zone NOT NULL,
	CONSTRAINT "kode_presensi_token_6" CHECK (char_length("kode_presensi"."token") = 6),
	CONSTRAINT "kode_presensi_rentang" CHECK ("kode_presensi"."berlaku_sampai" > "kode_presensi"."berlaku_mulai")
);
--> statement-breakpoint
CREATE TABLE "peserta_wajib" (
	"rapat_id" uuid NOT NULL,
	"anggota_id" uuid NOT NULL,
	CONSTRAINT "peserta_wajib_rapat_id_anggota_id_pk" PRIMARY KEY("rapat_id","anggota_id")
);
--> statement-breakpoint
CREATE TABLE "presensi" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rapat_id" uuid NOT NULL,
	"anggota_id" uuid NOT NULL,
	"status" "status_presensi" NOT NULL,
	"waktu_presensi" timestamp with time zone,
	"dikoreksi_oleh" uuid,
	"alasan_koreksi" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "rapat" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"jenis_rapat" "jenis_rapat" NOT NULL,
	"judul" text NOT NULL,
	"mulai" timestamp with time zone NOT NULL,
	"selesai" timestamp with time zone,
	"lokasi" text,
	"tautan" text,
	"agenda" text,
	"bidang_id" uuid,
	"kegiatan_id" uuid,
	"wajib_kuorum" boolean DEFAULT false NOT NULL,
	"dibuat_oleh" uuid NOT NULL,
	"status" "status_rapat" DEFAULT 'terjadwal' NOT NULL,
	"sesi_presensi_buka" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "rapat_rentang_valid" CHECK ("rapat"."selesai" is null or "rapat"."selesai" >= "rapat"."mulai")
);
--> statement-breakpoint
CREATE TABLE "risalah_rapat" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"rapat_id" uuid NOT NULL,
	"isi" text DEFAULT '' NOT NULL,
	"versi" integer DEFAULT 1 NOT NULL,
	"diterbitkan" boolean DEFAULT false NOT NULL,
	"diterbitkan_pada" timestamp with time zone,
	"diubah_oleh" uuid,
	"diubah_pada" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "risalah_rapat_rapat_id_unique" UNIQUE("rapat_id")
);
--> statement-breakpoint
CREATE TABLE "risalah_versi" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"risalah_id" uuid NOT NULL,
	"versi" integer NOT NULL,
	"isi" text NOT NULL,
	"dibuat_oleh" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "delegasi" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kegiatan_id" uuid,
	"nama_kegiatan_luar" text NOT NULL,
	"anggota_id" uuid NOT NULL,
	"surat_tugas_path" text,
	"tanggal_selesai" date NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "kegiatan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"program_kerja_id" uuid,
	"bidang_id" uuid,
	"nama" text NOT NULL,
	"mulai" date NOT NULL,
	"selesai" date NOT NULL,
	"lokasi" text,
	"ketua_reka_id" uuid,
	"status" "status_kegiatan" DEFAULT 'Direncanakan' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "kegiatan_rentang_valid" CHECK ("kegiatan"."selesai" >= "kegiatan"."mulai")
);
--> statement-breakpoint
CREATE TABLE "laporan_perkembangan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kegiatan_id" uuid NOT NULL,
	"teks" text NOT NULL,
	"foto_path" text,
	"oleh_id" uuid,
	"waktu" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "program_kerja" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"bidang_id" uuid NOT NULL,
	"nama" text NOT NULL,
	"tujuan" text,
	"sasaran" text,
	"perkiraan_waktu" text,
	"perkiraan_anggaran" bigint,
	"disahkan" boolean DEFAULT false NOT NULL,
	"tanggal_sah" date,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "reka_anggota" (
	"reka_kerja_id" uuid NOT NULL,
	"anggota_id" uuid NOT NULL,
	"jabatan" text,
	CONSTRAINT "reka_anggota_reka_kerja_id_anggota_id_pk" PRIMARY KEY("reka_kerja_id","anggota_id")
);
--> statement-breakpoint
CREATE TABLE "reka_kerja" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kegiatan_id" uuid NOT NULL,
	"nama" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reka_kerja_kegiatan_id_unique" UNIQUE("kegiatan_id")
);
--> statement-breakpoint
CREATE TABLE "tugas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"judul" text NOT NULL,
	"deskripsi" text,
	"penerima_id" uuid NOT NULL,
	"pemberi_id" uuid,
	"tenggat" timestamp with time zone NOT NULL,
	"kegiatan_id" uuid,
	"bidang_id" uuid,
	"status" "status_tugas" DEFAULT 'Baru' NOT NULL,
	"waktu_selesai" timestamp with time zone,
	"nilai_kualitas" integer,
	"catatan" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tugas_nilai_kualitas_rentang" CHECK ("tugas"."nilai_kualitas" is null or "tugas"."nilai_kualitas" between 1 and 5)
);
--> statement-breakpoint
CREATE TABLE "anggaran" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kegiatan_id" uuid,
	"bidang_id" uuid,
	"nominal" bigint NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "anggaran_nominal_nonneg" CHECK ("anggaran"."nominal" >= 0),
	CONSTRAINT "anggaran_target" CHECK ("anggaran"."kegiatan_id" is not null or "anggaran"."bidang_id" is not null)
);
--> statement-breakpoint
CREATE TABLE "buku_kas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nama" "nama_buku_kas" NOT NULL,
	"saldo_awal" bigint DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "buku_kas_nama_unique" UNIQUE("nama")
);
--> statement-breakpoint
CREATE TABLE "iuran" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"anggota_id" uuid NOT NULL,
	"bulan" date NOT NULL,
	"nominal" bigint NOT NULL,
	"status" "status_iuran" DEFAULT 'Belum Lunas' NOT NULL,
	"bukti_path" text,
	"transaksi_id" uuid,
	"diverifikasi_pada" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "iuran_nominal_minimal" CHECK ("iuran"."nominal" >= 1000),
	CONSTRAINT "iuran_bulan_tanggal_1" CHECK (extract(day from "iuran"."bulan") = 1)
);
--> statement-breakpoint
CREATE TABLE "pengajuan_dana" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kegiatan_id" uuid,
	"bidang_id" uuid,
	"diajukan_oleh" uuid NOT NULL,
	"pos_biaya" jsonb NOT NULL,
	"total" bigint NOT NULL,
	"tanggal_dibutuhkan" date NOT NULL,
	"status" "status_pengajuan_dana" DEFAULT 'Diajukan' NOT NULL,
	"disetujui_bendahara_oleh" uuid,
	"disetujui_ketua_oleh" uuid,
	"alasan_tolak" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "pengajuan_dana_total_positif" CHECK ("pengajuan_dana"."total" > 0)
);
--> statement-breakpoint
CREATE TABLE "transaksi" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"buku_kas_id" uuid NOT NULL,
	"tanggal" date NOT NULL,
	"jenis" "jenis_transaksi" NOT NULL,
	"nominal" bigint NOT NULL,
	"kategori" text NOT NULL,
	"keterangan" text,
	"kegiatan_id" uuid,
	"pengajuan_dana_id" uuid,
	"bukti_path" text,
	"bukti_status" "status_bukti" DEFAULT 'belum' NOT NULL,
	"dibatalkan" boolean DEFAULT false NOT NULL,
	"alasan_ubah" text,
	"dicatat_oleh" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "transaksi_nominal_positif" CHECK ("transaksi"."nominal" > 0)
);
--> statement-breakpoint
CREATE TABLE "konten_publik" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"jenis" "jenis_konten" NOT NULL,
	"judul" text NOT NULL,
	"slug" text NOT NULL,
	"isi" text,
	"media_paths" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"terbit" boolean DEFAULT false NOT NULL,
	"terbit_pada" timestamp with time zone,
	"penulis_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "konten_publik_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "request_desain" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nomor_tiket" text NOT NULL,
	"tahun" integer NOT NULL,
	"nomor_urut" integer NOT NULL,
	"jenis_materi" "jenis_materi" NOT NULL,
	"judul" text NOT NULL,
	"pemohon_id" uuid NOT NULL,
	"bidang_id" uuid,
	"kegiatan_id" uuid,
	"isi_teks" text NOT NULL,
	"ukuran_platform" text NOT NULL,
	"lampiran_paths" jsonb DEFAULT '[]'::jsonb NOT NULL,
	"tenggat" timestamp with time zone NOT NULL,
	"mendesak" boolean DEFAULT false NOT NULL,
	"alasan_mendesak" text,
	"status" "status_request" DEFAULT 'Diajukan' NOT NULL,
	"pengerja_id" uuid,
	"jumlah_revisi" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "request_desain_nomor_tiket_unique" UNIQUE("nomor_tiket"),
	CONSTRAINT "request_desain_pemohon_scope" CHECK ("request_desain"."bidang_id" is not null or "request_desain"."kegiatan_id" is not null),
	CONSTRAINT "request_desain_mendesak_alasan" CHECK (not "request_desain"."mendesak" or "request_desain"."alasan_mendesak" is not null),
	CONSTRAINT "request_desain_revisi_nonneg" CHECK ("request_desain"."jumlah_revisi" >= 0)
);
--> statement-breakpoint
CREATE TABLE "riwayat_request" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"dari_status" "status_request",
	"ke_status" "status_request" NOT NULL,
	"pelaku_id" uuid,
	"catatan" text,
	"waktu" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "versi_desain" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"request_id" uuid NOT NULL,
	"nomor_versi" integer NOT NULL,
	"berkas_path" text NOT NULL,
	"is_final" boolean DEFAULT false NOT NULL,
	"diunggah_oleh" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "notification_outbox" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid,
	"kanal" "kanal_outbox" NOT NULL,
	"kategori" "kategori_notifikasi" NOT NULL,
	"payload" jsonb NOT NULL,
	"dedupe_key" text,
	"status" "status_outbox" DEFAULT 'menunggu' NOT NULL,
	"retry_count" integer DEFAULT 0 NOT NULL,
	"next_attempt" timestamp with time zone DEFAULT now() NOT NULL,
	"error_terakhir" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "notification_outbox_dedupe_key_unique" UNIQUE("dedupe_key"),
	CONSTRAINT "notification_outbox_retry_max" CHECK ("notification_outbox"."retry_count" between 0 and 3)
);
--> statement-breakpoint
CREATE TABLE "notifikasi" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"kategori" "kategori_notifikasi" NOT NULL,
	"judul" text NOT NULL,
	"isi" text,
	"tautan" text,
	"dibaca" boolean DEFAULT false NOT NULL,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "percakapan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"judul" text,
	"dibuat_oleh" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "pesan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"percakapan_id" uuid NOT NULL,
	"pengirim_id" uuid NOT NULL,
	"isi" text NOT NULL,
	"dibaca" boolean DEFAULT false NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "peserta_percakapan" (
	"percakapan_id" uuid NOT NULL,
	"user_id" uuid NOT NULL,
	"terakhir_dibaca" timestamp with time zone,
	CONSTRAINT "peserta_percakapan_percakapan_id_user_id_pk" PRIMARY KEY("percakapan_id","user_id")
);
--> statement-breakpoint
CREATE TABLE "preferensi_notifikasi" (
	"user_id" uuid NOT NULL,
	"kategori" "kategori_notifikasi" NOT NULL,
	"email" boolean DEFAULT false NOT NULL,
	CONSTRAINT "preferensi_notifikasi_user_id_kategori_pk" PRIMARY KEY("user_id","kategori")
);
--> statement-breakpoint
CREATE TABLE "barang_inventaris" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kode" text NOT NULL,
	"nama" text NOT NULL,
	"kategori" text NOT NULL,
	"jumlah_total" integer NOT NULL,
	"kondisi" "kondisi_barang" DEFAULT 'Baik' NOT NULL,
	"lokasi" text,
	"foto_path" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "barang_inventaris_kode_unique" UNIQUE("kode"),
	CONSTRAINT "barang_inventaris_jumlah_nonneg" CHECK ("barang_inventaris"."jumlah_total" >= 0)
);
--> statement-breakpoint
CREATE TABLE "dokumen" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"judul" text NOT NULL,
	"jenis" "jenis_dokumen" NOT NULL,
	"periode_id" uuid NOT NULL,
	"bidang_id" uuid,
	"kegiatan_id" uuid,
	"tingkat_akses" "tingkat_akses" NOT NULL,
	"berkas_path" text NOT NULL,
	"nomor_surat" text,
	"diunggah_oleh" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "peminjaman" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"barang_id" uuid NOT NULL,
	"peminjam_id" uuid NOT NULL,
	"jumlah" integer NOT NULL,
	"tgl_pinjam" date NOT NULL,
	"tgl_kembali" date NOT NULL,
	"tgl_dikembalikan" date,
	"keperluan" text NOT NULL,
	"status" "status_peminjaman" DEFAULT 'Diajukan' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "peminjaman_jumlah_positif" CHECK ("peminjaman"."jumlah" > 0),
	CONSTRAINT "peminjaman_rentang_valid" CHECK ("peminjaman"."tgl_kembali" >= "peminjaman"."tgl_pinjam")
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"pelaku_id" uuid,
	"waktu" timestamp with time zone DEFAULT now() NOT NULL,
	"aksi" text NOT NULL,
	"entitas" text NOT NULL,
	"entitas_id" text,
	"nilai_sebelum" jsonb,
	"nilai_sesudah" jsonb
);
--> statement-breakpoint
ALTER TABLE "bidang" ADD CONSTRAINT "bidang_periode_id_periode_id_fk" FOREIGN KEY ("periode_id") REFERENCES "public"."periode"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bidang" ADD CONSTRAINT "bidang_kepala_anggota_id_anggota_id_fk" FOREIGN KEY ("kepala_anggota_id") REFERENCES "public"."anggota"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pengaturan_sistem" ADD CONSTRAINT "pengaturan_sistem_diubah_oleh_app_user_id_fk" FOREIGN KEY ("diubah_oleh") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peran_assignment" ADD CONSTRAINT "peran_assignment_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peran_assignment" ADD CONSTRAINT "peran_assignment_bidang_id_bidang_id_fk" FOREIGN KEY ("bidang_id") REFERENCES "public"."bidang"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peran_assignment" ADD CONSTRAINT "peran_assignment_periode_id_periode_id_fk" FOREIGN KEY ("periode_id") REFERENCES "public"."periode"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anggota" ADD CONSTRAINT "anggota_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anggota" ADD CONSTRAINT "anggota_bidang_id_bidang_id_fk" FOREIGN KEY ("bidang_id") REFERENCES "public"."bidang"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anggota" ADD CONSTRAINT "anggota_daftar_ulang_periode_id_periode_id_fk" FOREIGN KEY ("daftar_ulang_periode_id") REFERENCES "public"."periode"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bobot_keaktifan" ADD CONSTRAINT "bobot_keaktifan_diubah_oleh_app_user_id_fk" FOREIGN KEY ("diubah_oleh") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "penanda_tidak_aktif" ADD CONSTRAINT "penanda_tidak_aktif_anggota_id_anggota_id_fk" FOREIGN KEY ("anggota_id") REFERENCES "public"."anggota"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "persetujuan_pembina" ADD CONSTRAINT "persetujuan_pembina_anggota_id_anggota_id_fk" FOREIGN KEY ("anggota_id") REFERENCES "public"."anggota"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "persetujuan_pembina" ADD CONSTRAINT "persetujuan_pembina_diajukan_oleh_app_user_id_fk" FOREIGN KEY ("diajukan_oleh") REFERENCES "public"."app_user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "persetujuan_pembina" ADD CONSTRAINT "persetujuan_pembina_diputuskan_oleh_app_user_id_fk" FOREIGN KEY ("diputuskan_oleh") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "progres_sku_skk" ADD CONSTRAINT "progres_sku_skk_anggota_id_anggota_id_fk" FOREIGN KEY ("anggota_id") REFERENCES "public"."anggota"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "progres_sku_skk" ADD CONSTRAINT "progres_sku_skk_disahkan_oleh_app_user_id_fk" FOREIGN KEY ("disahkan_oleh") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "riwayat_jenjang" ADD CONSTRAINT "riwayat_jenjang_anggota_id_anggota_id_fk" FOREIGN KEY ("anggota_id") REFERENCES "public"."anggota"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "riwayat_jenjang" ADD CONSTRAINT "riwayat_jenjang_diubah_oleh_app_user_id_fk" FOREIGN KEY ("diubah_oleh") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "skor_keaktifan" ADD CONSTRAINT "skor_keaktifan_anggota_id_anggota_id_fk" FOREIGN KEY ("anggota_id") REFERENCES "public"."anggota"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "surat_peringatan" ADD CONSTRAINT "surat_peringatan_anggota_id_anggota_id_fk" FOREIGN KEY ("anggota_id") REFERENCES "public"."anggota"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "surat_peringatan" ADD CONSTRAINT "surat_peringatan_oleh_id_app_user_id_fk" FOREIGN KEY ("oleh_id") REFERENCES "public"."app_user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tindak_lanjut_pembinaan" ADD CONSTRAINT "tindak_lanjut_pembinaan_anggota_id_anggota_id_fk" FOREIGN KEY ("anggota_id") REFERENCES "public"."anggota"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tindak_lanjut_pembinaan" ADD CONSTRAINT "tindak_lanjut_pembinaan_oleh_id_app_user_id_fk" FOREIGN KEY ("oleh_id") REFERENCES "public"."app_user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "izin" ADD CONSTRAINT "izin_rapat_id_rapat_id_fk" FOREIGN KEY ("rapat_id") REFERENCES "public"."rapat"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "izin" ADD CONSTRAINT "izin_anggota_id_anggota_id_fk" FOREIGN KEY ("anggota_id") REFERENCES "public"."anggota"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "izin" ADD CONSTRAINT "izin_diputuskan_oleh_app_user_id_fk" FOREIGN KEY ("diputuskan_oleh") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kode_presensi" ADD CONSTRAINT "kode_presensi_rapat_id_rapat_id_fk" FOREIGN KEY ("rapat_id") REFERENCES "public"."rapat"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peserta_wajib" ADD CONSTRAINT "peserta_wajib_rapat_id_rapat_id_fk" FOREIGN KEY ("rapat_id") REFERENCES "public"."rapat"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peserta_wajib" ADD CONSTRAINT "peserta_wajib_anggota_id_anggota_id_fk" FOREIGN KEY ("anggota_id") REFERENCES "public"."anggota"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presensi" ADD CONSTRAINT "presensi_rapat_id_rapat_id_fk" FOREIGN KEY ("rapat_id") REFERENCES "public"."rapat"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presensi" ADD CONSTRAINT "presensi_anggota_id_anggota_id_fk" FOREIGN KEY ("anggota_id") REFERENCES "public"."anggota"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "presensi" ADD CONSTRAINT "presensi_dikoreksi_oleh_app_user_id_fk" FOREIGN KEY ("dikoreksi_oleh") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rapat" ADD CONSTRAINT "rapat_bidang_id_bidang_id_fk" FOREIGN KEY ("bidang_id") REFERENCES "public"."bidang"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rapat" ADD CONSTRAINT "rapat_kegiatan_id_kegiatan_id_fk" FOREIGN KEY ("kegiatan_id") REFERENCES "public"."kegiatan"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "rapat" ADD CONSTRAINT "rapat_dibuat_oleh_app_user_id_fk" FOREIGN KEY ("dibuat_oleh") REFERENCES "public"."app_user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risalah_rapat" ADD CONSTRAINT "risalah_rapat_rapat_id_rapat_id_fk" FOREIGN KEY ("rapat_id") REFERENCES "public"."rapat"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risalah_rapat" ADD CONSTRAINT "risalah_rapat_diubah_oleh_app_user_id_fk" FOREIGN KEY ("diubah_oleh") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risalah_versi" ADD CONSTRAINT "risalah_versi_risalah_id_risalah_rapat_id_fk" FOREIGN KEY ("risalah_id") REFERENCES "public"."risalah_rapat"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "risalah_versi" ADD CONSTRAINT "risalah_versi_dibuat_oleh_app_user_id_fk" FOREIGN KEY ("dibuat_oleh") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delegasi" ADD CONSTRAINT "delegasi_kegiatan_id_kegiatan_id_fk" FOREIGN KEY ("kegiatan_id") REFERENCES "public"."kegiatan"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "delegasi" ADD CONSTRAINT "delegasi_anggota_id_anggota_id_fk" FOREIGN KEY ("anggota_id") REFERENCES "public"."anggota"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kegiatan" ADD CONSTRAINT "kegiatan_program_kerja_id_program_kerja_id_fk" FOREIGN KEY ("program_kerja_id") REFERENCES "public"."program_kerja"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kegiatan" ADD CONSTRAINT "kegiatan_bidang_id_bidang_id_fk" FOREIGN KEY ("bidang_id") REFERENCES "public"."bidang"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "kegiatan" ADD CONSTRAINT "kegiatan_ketua_reka_id_anggota_id_fk" FOREIGN KEY ("ketua_reka_id") REFERENCES "public"."anggota"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "laporan_perkembangan" ADD CONSTRAINT "laporan_perkembangan_kegiatan_id_kegiatan_id_fk" FOREIGN KEY ("kegiatan_id") REFERENCES "public"."kegiatan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "laporan_perkembangan" ADD CONSTRAINT "laporan_perkembangan_oleh_id_app_user_id_fk" FOREIGN KEY ("oleh_id") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "program_kerja" ADD CONSTRAINT "program_kerja_bidang_id_bidang_id_fk" FOREIGN KEY ("bidang_id") REFERENCES "public"."bidang"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reka_anggota" ADD CONSTRAINT "reka_anggota_reka_kerja_id_reka_kerja_id_fk" FOREIGN KEY ("reka_kerja_id") REFERENCES "public"."reka_kerja"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reka_anggota" ADD CONSTRAINT "reka_anggota_anggota_id_anggota_id_fk" FOREIGN KEY ("anggota_id") REFERENCES "public"."anggota"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reka_kerja" ADD CONSTRAINT "reka_kerja_kegiatan_id_kegiatan_id_fk" FOREIGN KEY ("kegiatan_id") REFERENCES "public"."kegiatan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tugas" ADD CONSTRAINT "tugas_penerima_id_anggota_id_fk" FOREIGN KEY ("penerima_id") REFERENCES "public"."anggota"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tugas" ADD CONSTRAINT "tugas_pemberi_id_app_user_id_fk" FOREIGN KEY ("pemberi_id") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tugas" ADD CONSTRAINT "tugas_kegiatan_id_kegiatan_id_fk" FOREIGN KEY ("kegiatan_id") REFERENCES "public"."kegiatan"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tugas" ADD CONSTRAINT "tugas_bidang_id_bidang_id_fk" FOREIGN KEY ("bidang_id") REFERENCES "public"."bidang"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anggaran" ADD CONSTRAINT "anggaran_kegiatan_id_kegiatan_id_fk" FOREIGN KEY ("kegiatan_id") REFERENCES "public"."kegiatan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anggaran" ADD CONSTRAINT "anggaran_bidang_id_bidang_id_fk" FOREIGN KEY ("bidang_id") REFERENCES "public"."bidang"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "iuran" ADD CONSTRAINT "iuran_anggota_id_anggota_id_fk" FOREIGN KEY ("anggota_id") REFERENCES "public"."anggota"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "iuran" ADD CONSTRAINT "iuran_transaksi_id_transaksi_id_fk" FOREIGN KEY ("transaksi_id") REFERENCES "public"."transaksi"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pengajuan_dana" ADD CONSTRAINT "pengajuan_dana_kegiatan_id_kegiatan_id_fk" FOREIGN KEY ("kegiatan_id") REFERENCES "public"."kegiatan"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pengajuan_dana" ADD CONSTRAINT "pengajuan_dana_bidang_id_bidang_id_fk" FOREIGN KEY ("bidang_id") REFERENCES "public"."bidang"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pengajuan_dana" ADD CONSTRAINT "pengajuan_dana_diajukan_oleh_app_user_id_fk" FOREIGN KEY ("diajukan_oleh") REFERENCES "public"."app_user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pengajuan_dana" ADD CONSTRAINT "pengajuan_dana_disetujui_bendahara_oleh_app_user_id_fk" FOREIGN KEY ("disetujui_bendahara_oleh") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pengajuan_dana" ADD CONSTRAINT "pengajuan_dana_disetujui_ketua_oleh_app_user_id_fk" FOREIGN KEY ("disetujui_ketua_oleh") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaksi" ADD CONSTRAINT "transaksi_buku_kas_id_buku_kas_id_fk" FOREIGN KEY ("buku_kas_id") REFERENCES "public"."buku_kas"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaksi" ADD CONSTRAINT "transaksi_kegiatan_id_kegiatan_id_fk" FOREIGN KEY ("kegiatan_id") REFERENCES "public"."kegiatan"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaksi" ADD CONSTRAINT "transaksi_pengajuan_dana_id_pengajuan_dana_id_fk" FOREIGN KEY ("pengajuan_dana_id") REFERENCES "public"."pengajuan_dana"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "transaksi" ADD CONSTRAINT "transaksi_dicatat_oleh_app_user_id_fk" FOREIGN KEY ("dicatat_oleh") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "konten_publik" ADD CONSTRAINT "konten_publik_penulis_id_app_user_id_fk" FOREIGN KEY ("penulis_id") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_desain" ADD CONSTRAINT "request_desain_pemohon_id_app_user_id_fk" FOREIGN KEY ("pemohon_id") REFERENCES "public"."app_user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_desain" ADD CONSTRAINT "request_desain_bidang_id_bidang_id_fk" FOREIGN KEY ("bidang_id") REFERENCES "public"."bidang"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_desain" ADD CONSTRAINT "request_desain_kegiatan_id_kegiatan_id_fk" FOREIGN KEY ("kegiatan_id") REFERENCES "public"."kegiatan"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "request_desain" ADD CONSTRAINT "request_desain_pengerja_id_anggota_id_fk" FOREIGN KEY ("pengerja_id") REFERENCES "public"."anggota"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "riwayat_request" ADD CONSTRAINT "riwayat_request_request_id_request_desain_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."request_desain"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "riwayat_request" ADD CONSTRAINT "riwayat_request_pelaku_id_app_user_id_fk" FOREIGN KEY ("pelaku_id") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "versi_desain" ADD CONSTRAINT "versi_desain_request_id_request_desain_id_fk" FOREIGN KEY ("request_id") REFERENCES "public"."request_desain"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "versi_desain" ADD CONSTRAINT "versi_desain_diunggah_oleh_app_user_id_fk" FOREIGN KEY ("diunggah_oleh") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notification_outbox" ADD CONSTRAINT "notification_outbox_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "notifikasi" ADD CONSTRAINT "notifikasi_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "percakapan" ADD CONSTRAINT "percakapan_dibuat_oleh_app_user_id_fk" FOREIGN KEY ("dibuat_oleh") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pesan" ADD CONSTRAINT "pesan_percakapan_id_percakapan_id_fk" FOREIGN KEY ("percakapan_id") REFERENCES "public"."percakapan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pesan" ADD CONSTRAINT "pesan_pengirim_id_app_user_id_fk" FOREIGN KEY ("pengirim_id") REFERENCES "public"."app_user"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peserta_percakapan" ADD CONSTRAINT "peserta_percakapan_percakapan_id_percakapan_id_fk" FOREIGN KEY ("percakapan_id") REFERENCES "public"."percakapan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peserta_percakapan" ADD CONSTRAINT "peserta_percakapan_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "preferensi_notifikasi" ADD CONSTRAINT "preferensi_notifikasi_user_id_app_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."app_user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dokumen" ADD CONSTRAINT "dokumen_periode_id_periode_id_fk" FOREIGN KEY ("periode_id") REFERENCES "public"."periode"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dokumen" ADD CONSTRAINT "dokumen_bidang_id_bidang_id_fk" FOREIGN KEY ("bidang_id") REFERENCES "public"."bidang"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dokumen" ADD CONSTRAINT "dokumen_kegiatan_id_kegiatan_id_fk" FOREIGN KEY ("kegiatan_id") REFERENCES "public"."kegiatan"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "dokumen" ADD CONSTRAINT "dokumen_diunggah_oleh_app_user_id_fk" FOREIGN KEY ("diunggah_oleh") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peminjaman" ADD CONSTRAINT "peminjaman_barang_id_barang_inventaris_id_fk" FOREIGN KEY ("barang_id") REFERENCES "public"."barang_inventaris"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "peminjaman" ADD CONSTRAINT "peminjaman_peminjam_id_anggota_id_fk" FOREIGN KEY ("peminjam_id") REFERENCES "public"."anggota"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_pelaku_id_app_user_id_fk" FOREIGN KEY ("pelaku_id") REFERENCES "public"."app_user"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "app_user_email_lower_uq" ON "app_user" USING btree (lower("email"));--> statement-breakpoint
CREATE UNIQUE INDEX "bidang_periode_kode_uq" ON "bidang" USING btree ("periode_id","kode");--> statement-breakpoint
CREATE INDEX "peran_assignment_user_idx" ON "peran_assignment" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "periode_satu_aktif_uq" ON "periode" USING btree ("aktif") WHERE "periode"."aktif" = true;--> statement-breakpoint
CREATE UNIQUE INDEX "anggota_nim_uq" ON "anggota" USING btree ("nim") WHERE "anggota"."nim" is not null;--> statement-breakpoint
CREATE UNIQUE INDEX "anggota_user_uq" ON "anggota" USING btree ("user_id") WHERE "anggota"."user_id" is not null;--> statement-breakpoint
CREATE INDEX "anggota_bidang_idx" ON "anggota" USING btree ("bidang_id");--> statement-breakpoint
CREATE UNIQUE INDEX "penanda_tidak_aktif_satu_aktif_uq" ON "penanda_tidak_aktif" USING btree ("anggota_id") WHERE "penanda_tidak_aktif"."aktif" = true;--> statement-breakpoint
CREATE INDEX "persetujuan_pembina_status_idx" ON "persetujuan_pembina" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "progres_sku_skk_uq" ON "progres_sku_skk" USING btree ("anggota_id","jenis","butir");--> statement-breakpoint
CREATE INDEX "riwayat_jenjang_anggota_idx" ON "riwayat_jenjang" USING btree ("anggota_id");--> statement-breakpoint
CREATE UNIQUE INDEX "skor_keaktifan_anggota_periode_uq" ON "skor_keaktifan" USING btree ("anggota_id","periode_hitung");--> statement-breakpoint
CREATE UNIQUE INDEX "surat_peringatan_urut_uq" ON "surat_peringatan" USING btree ("anggota_id","nomor_urut");--> statement-breakpoint
CREATE INDEX "tindak_lanjut_anggota_idx" ON "tindak_lanjut_pembinaan" USING btree ("anggota_id");--> statement-breakpoint
CREATE UNIQUE INDEX "izin_rapat_anggota_uq" ON "izin" USING btree ("rapat_id","anggota_id");--> statement-breakpoint
CREATE INDEX "kode_presensi_rapat_idx" ON "kode_presensi" USING btree ("rapat_id");--> statement-breakpoint
CREATE UNIQUE INDEX "presensi_rapat_anggota_uq" ON "presensi" USING btree ("rapat_id","anggota_id");--> statement-breakpoint
CREATE INDEX "presensi_anggota_idx" ON "presensi" USING btree ("anggota_id");--> statement-breakpoint
CREATE INDEX "rapat_mulai_idx" ON "rapat" USING btree ("mulai");--> statement-breakpoint
CREATE UNIQUE INDEX "risalah_versi_uq" ON "risalah_versi" USING btree ("risalah_id","versi");--> statement-breakpoint
CREATE INDEX "kegiatan_ketua_reka_idx" ON "kegiatan" USING btree ("ketua_reka_id");--> statement-breakpoint
CREATE INDEX "tugas_penerima_idx" ON "tugas" USING btree ("penerima_id");--> statement-breakpoint
CREATE UNIQUE INDEX "iuran_anggota_bulan_uq" ON "iuran" USING btree ("anggota_id","bulan");--> statement-breakpoint
CREATE INDEX "transaksi_buku_tanggal_idx" ON "transaksi" USING btree ("buku_kas_id","tanggal");--> statement-breakpoint
CREATE UNIQUE INDEX "request_desain_tahun_urut_uq" ON "request_desain" USING btree ("tahun","nomor_urut");--> statement-breakpoint
CREATE INDEX "request_desain_status_idx" ON "request_desain" USING btree ("status");--> statement-breakpoint
CREATE INDEX "riwayat_request_request_idx" ON "riwayat_request" USING btree ("request_id");--> statement-breakpoint
CREATE UNIQUE INDEX "versi_desain_uq" ON "versi_desain" USING btree ("request_id","nomor_versi");--> statement-breakpoint
CREATE INDEX "notification_outbox_due_idx" ON "notification_outbox" USING btree ("status","next_attempt");--> statement-breakpoint
CREATE INDEX "notifikasi_user_dibaca_idx" ON "notifikasi" USING btree ("user_id","dibaca");--> statement-breakpoint
CREATE INDEX "pesan_percakapan_idx" ON "pesan" USING btree ("percakapan_id","created_at");--> statement-breakpoint
CREATE INDEX "peserta_percakapan_user_idx" ON "peserta_percakapan" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "dokumen_nomor_surat_uq" ON "dokumen" USING btree ("nomor_surat") WHERE "dokumen"."nomor_surat" is not null;--> statement-breakpoint
CREATE INDEX "dokumen_periode_idx" ON "dokumen" USING btree ("periode_id");--> statement-breakpoint
CREATE INDEX "peminjaman_barang_idx" ON "peminjaman" USING btree ("barang_id");--> statement-breakpoint
CREATE INDEX "audit_log_waktu_idx" ON "audit_log" USING btree ("waktu");--> statement-breakpoint
CREATE INDEX "audit_log_pelaku_idx" ON "audit_log" USING btree ("pelaku_id");--> statement-breakpoint
CREATE INDEX "audit_log_entitas_idx" ON "audit_log" USING btree ("entitas","entitas_id");