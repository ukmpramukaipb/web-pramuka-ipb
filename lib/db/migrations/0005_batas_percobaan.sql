CREATE TABLE "batas_percobaan" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"kunci" text NOT NULL,
	"waktu" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE INDEX "batas_percobaan_kunci_waktu_idx" ON "batas_percobaan" USING btree ("kunci","waktu");
--> statement-breakpoint
-- Hanya server (peran postgres) yang memakai tabel ini: RLS tanpa kebijakan = tertutup untuk anon/authenticated.
ALTER TABLE "batas_percobaan" ENABLE ROW LEVEL SECURITY;--> statement-breakpoint
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON TABLE public.batas_percobaan FROM anon, authenticated;
  END IF;
END $$;
