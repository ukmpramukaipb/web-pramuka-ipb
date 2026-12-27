ALTER TABLE "konten_publik" ADD COLUMN "format_isi" text DEFAULT 'teks' NOT NULL;--> statement-breakpoint
ALTER TABLE "konten_publik" ADD COLUMN "pertama_terbit_pada" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "konten_publik" ADD COLUMN "slug_lama" text[] DEFAULT '{}'::text[] NOT NULL;--> statement-breakpoint
ALTER TABLE "konten_publik" ADD COLUMN "diperbarui_pada" timestamp with time zone DEFAULT now() NOT NULL;--> statement-breakpoint
CREATE INDEX "konten_publik_terbit_idx" ON "konten_publik" USING btree ("jenis","terbit","terbit_pada");--> statement-breakpoint
CREATE INDEX "konten_publik_slug_lama_idx" ON "konten_publik" USING gin ("slug_lama");--> statement-breakpoint
ALTER TABLE "konten_publik" ADD CONSTRAINT "konten_publik_format_isi" CHECK ("konten_publik"."format_isi" in ('teks', 'html'));--> statement-breakpoint
-- Konten lama yang sudah terbit dianggap pernah tampil publik (slug-nya terkunci).
UPDATE "konten_publik" SET "pertama_terbit_pada" = COALESCE("terbit_pada", "created_at") WHERE "terbit";--> statement-breakpoint
-- RLS (khusus Supabase): konten terjadwal belum boleh terbaca publik; Admin_Sistem ikut mengelola konten.
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'konten_publik' AND policyname = 'konten_public_read') THEN
    DROP POLICY konten_public_read ON public.konten_publik;
    CREATE POLICY konten_public_read ON public.konten_publik FOR SELECT TO anon, authenticated
      USING ((terbit AND (terbit_pada IS NULL OR terbit_pada <= now())) OR public.is_huminfo() OR public.has_any_role('{Admin_Sistem}'));
  END IF;
  IF EXISTS (SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'konten_publik' AND policyname = 'konten_huminfo_write') THEN
    DROP POLICY konten_huminfo_write ON public.konten_publik;
    CREATE POLICY konten_huminfo_write ON public.konten_publik FOR ALL TO authenticated
      USING (public.is_huminfo() OR public.has_any_role('{Admin_Sistem}'))
      WITH CHECK (public.is_huminfo() OR public.has_any_role('{Admin_Sistem}'));
  END IF;
END $$;
