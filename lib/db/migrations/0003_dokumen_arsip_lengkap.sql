ALTER TABLE "dokumen" ALTER COLUMN "berkas_path" DROP NOT NULL;--> statement-breakpoint
ALTER TABLE "dokumen" ADD COLUMN "berkas_bucket" text DEFAULT 'dokumen' NOT NULL;--> statement-breakpoint
ALTER TABLE "dokumen" ADD COLUMN "berkas_nama" text;--> statement-breakpoint
ALTER TABLE "dokumen" ADD COLUMN "keterangan" text;--> statement-breakpoint
ALTER TABLE "dokumen" ADD COLUMN "sumber" text;--> statement-breakpoint
ALTER TABLE "dokumen" ADD COLUMN "tugas_id" uuid;--> statement-breakpoint
ALTER TABLE "dokumen" ADD COLUMN "nomor_urut" integer;--> statement-breakpoint
ALTER TABLE "dokumen" ADD COLUMN "tahun_surat" integer;--> statement-breakpoint
ALTER TABLE "dokumen" ADD CONSTRAINT "dokumen_tugas_id_tugas_id_fk" FOREIGN KEY ("tugas_id") REFERENCES "public"."tugas"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "dokumen_surat_urut_uq" ON "dokumen" USING btree ("tahun_surat","nomor_urut") WHERE "dokumen"."nomor_urut" is not null;