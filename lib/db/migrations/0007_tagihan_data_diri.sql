CREATE TYPE "public"."agama" AS ENUM('Islam', 'Protestan', 'Katolik', 'Hindu', 'Buddha', 'Konghucu');--> statement-breakpoint
CREATE TYPE "public"."golongan_darah" AS ENUM('A', 'B', 'AB', 'O', 'tidak_tahu');--> statement-breakpoint
CREATE TYPE "public"."status_tagihan_anggota" AS ENUM('belum_bayar', 'menunggu_verifikasi', 'lunas', 'dibebaskan');--> statement-breakpoint
CREATE TABLE "tagihan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"judul" text NOT NULL,
	"keterangan" text,
	"nominal" bigint NOT NULL,
	"tenggat" date NOT NULL,
	"buku_kas_id" uuid NOT NULL,
	"sasaran" text NOT NULL,
	"sasaran_jenjang" "jenjang",
	"ditutup" boolean DEFAULT false NOT NULL,
	"ditutup_pada" timestamp with time zone,
	"dibuat_oleh" uuid,
	"dibuat_pada" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "tagihan_nominal_minimal" CHECK ("tagihan"."nominal" >= 1000),
	CONSTRAINT "tagihan_sasaran_valid" CHECK ("tagihan"."sasaran" in ('semua', 'jenjang', 'pilihan')),
	CONSTRAINT "tagihan_sasaran_jenjang" CHECK ("tagihan"."sasaran" <> 'jenjang' or "tagihan"."sasaran_jenjang" is not null)
);
--> statement-breakpoint
CREATE TABLE "tagihan_anggota" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"tagihan_id" uuid NOT NULL,
	"anggota_id" uuid NOT NULL,
	"status" "status_tagihan_anggota" DEFAULT 'belum_bayar' NOT NULL,
	"klaim_pada" timestamp with time zone,
	"bukti_path" text,
	"catatan_anggota" text,
	"alasan_tolak" text,
	"catatan_bendahara" text,
	"diverifikasi_oleh" uuid,
	"diverifikasi_pada" timestamp with time zone,
	"transaksi_id" uuid,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "anggota" ADD COLUMN "tempat_lahir" text;--> statement-breakpoint
ALTER TABLE "anggota" ADD COLUMN "tanggal_lahir" date;--> statement-breakpoint
ALTER TABLE "anggota" ADD COLUMN "agama" "agama";--> statement-breakpoint
ALTER TABLE "anggota" ADD COLUMN "alamat_domisili" text;--> statement-breakpoint
ALTER TABLE "anggota" ADD COLUMN "golongan_darah" "golongan_darah";--> statement-breakpoint
ALTER TABLE "anggota" ADD COLUMN "kontak_darurat_nama" text;--> statement-breakpoint
ALTER TABLE "anggota" ADD COLUMN "kontak_darurat_hubungan" text;--> statement-breakpoint
ALTER TABLE "anggota" ADD COLUMN "kontak_darurat_telepon" text;--> statement-breakpoint
ALTER TABLE "anggota" ADD COLUMN "catatan_kesehatan" text;--> statement-breakpoint
ALTER TABLE "anggota" ADD COLUMN "data_diri_diperbarui_pada" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "tagihan" ADD CONSTRAINT "tagihan_buku_kas_id_buku_kas_id_fk" FOREIGN KEY ("buku_kas_id") REFERENCES "public"."buku_kas"("id") ON DELETE restrict ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tagihan" ADD CONSTRAINT "tagihan_dibuat_oleh_app_user_id_fk" FOREIGN KEY ("dibuat_oleh") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tagihan_anggota" ADD CONSTRAINT "tagihan_anggota_tagihan_id_tagihan_id_fk" FOREIGN KEY ("tagihan_id") REFERENCES "public"."tagihan"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tagihan_anggota" ADD CONSTRAINT "tagihan_anggota_anggota_id_anggota_id_fk" FOREIGN KEY ("anggota_id") REFERENCES "public"."anggota"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tagihan_anggota" ADD CONSTRAINT "tagihan_anggota_diverifikasi_oleh_app_user_id_fk" FOREIGN KEY ("diverifikasi_oleh") REFERENCES "public"."app_user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "tagihan_anggota" ADD CONSTRAINT "tagihan_anggota_transaksi_id_transaksi_id_fk" FOREIGN KEY ("transaksi_id") REFERENCES "public"."transaksi"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tagihan_dibuat_idx" ON "tagihan" USING btree ("dibuat_pada");--> statement-breakpoint
CREATE UNIQUE INDEX "tagihan_anggota_uq" ON "tagihan_anggota" USING btree ("tagihan_id","anggota_id");--> statement-breakpoint
CREATE INDEX "tagihan_anggota_anggota_idx" ON "tagihan_anggota" USING btree ("anggota_id");--> statement-breakpoint
CREATE INDEX "tagihan_anggota_status_idx" ON "tagihan_anggota" USING btree ("status");--> statement-breakpoint
CREATE UNIQUE INDEX "tagihan_anggota_transaksi_uq" ON "tagihan_anggota" USING btree ("transaksi_id") WHERE "tagihan_anggota"."transaksi_id" is not null;--> statement-breakpoint
ALTER TABLE "anggota" ADD CONSTRAINT "anggota_alamat_domisili_panjang" CHECK ("anggota"."alamat_domisili" is null or char_length("anggota"."alamat_domisili") <= 300);--> statement-breakpoint
ALTER TABLE "anggota" ADD CONSTRAINT "anggota_catatan_kesehatan_panjang" CHECK ("anggota"."catatan_kesehatan" is null or char_length("anggota"."catatan_kesehatan") <= 500);
--> statement-breakpoint
-- Tagihan hanya diakses lewat server (peran postgres). RLS tanpa kebijakan = tertutup untuk anon/authenticated.
ALTER TABLE "tagihan" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
ALTER TABLE "tagihan_anggota" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.tagihan, public.tagihan_anggota FROM anon, authenticated;
  END IF;
END $$;
--> statement-breakpoint
-- Buku induk kini memuat data pribadi (tanggal lahir, alamat, kontak darurat, golongan darah, catatan kesehatan).
-- Aplikasi membaca dan menulis tabel ini hanya lewat server (peran postgres) dengan aturan privasi di
-- lib/services/anggota/privasi.ts, jadi akses langsung lewat API Supabase (anon/authenticated) ditutup. Tanpa ini,
-- kebijakan RLS lama mengizinkan BPH membaca semua kolom dan Anggota mengubah kolom apa pun di barisnya sendiri.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.anggota FROM anon, authenticated;
  END IF;
END $$;
